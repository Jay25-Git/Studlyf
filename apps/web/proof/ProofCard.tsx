import React, { forwardRef, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import './proof.css';

/* The proof card: a printed receipt of a builder's work. Fixed width so the PNG export is crisp.
   Claims are red, proof is green (docs/design/RECEIPT.md). */

export type Bucket = { key: string; label: string; points: number; max: number };
export type CardSnapshot = {
  name: string; college?: string | null; graduation_year?: string | null; headline?: string | null;
  total: number; max: number; judged: boolean; git_score: number; completeness?: number | null;
  summary: Bucket[];
  stacks: { name: string; level: number; sources: string[] }[];
  hackathons: { title: string; rank?: number | null; total?: number | null; award?: string | null; points?: number }[];
  github?: { handle?: string; commits?: number; prs_total?: number; prs_merged?: number; prs_merged_external?: number; stars?: number; original_repos?: number } | null;
  leetcode?: { handle?: string; solved_total?: number; contest_rating?: number } | null;
  codeforces?: { handle?: string; rating?: number; max_rating?: number; rank?: string } | null;
  verified?: Record<string, boolean> | null;
  linkedin?: string | null;
};

const SHORT: Record<string, string> = {
  hackathons: 'Hackathons, judged', github: 'GitHub', coding: 'LeetCode + Codeforces',
  projects: 'Projects', skills: 'Skills with evidence', community: 'Community',
};
const AWARD: Record<string, string> = {
  winner: 'Winner', runner_up: 'Runner-up', second_runner_up: '2nd runner-up', finalist: 'Finalist', top_performer: 'Top performer',
};

export function cardUrl(cardId: string) {
  return `${window.location.origin}${window.location.pathname}#/card/${encodeURIComponent(cardId)}`;
}

function fmtIssued(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const Line = ({ k, v, strong = false, claim = false }: { k: React.ReactNode; v: React.ReactNode; strong?: boolean; claim?: boolean }) => (
  <div className={`pc-line ${strong ? 'strong' : ''} ${claim ? 'claim' : ''}`}><span className="k">{k}</span><span className="dots" /><span className="v">{v}</span></div>
);

export const ProofCard = forwardRef<HTMLDivElement, { snap: CardSnapshot; cardId?: string; issuedAt?: string; preview?: boolean }>(
  function ProofCard({ snap, cardId, issuedAt, preview = false }, ref) {
    const [qr, setQr] = useState('');
    useEffect(() => {
      if (!cardId) return;
      QRCode.toDataURL(cardUrl(cardId), { margin: 0, width: 168, color: { dark: '#141414', light: '#FFFEFA' } })
        .then(setQr).catch(() => setQr(''));
    }, [cardId]);

    const v = snap.verified || {};
    const anyVerified = Object.values(v).some(Boolean);
    const stamp = snap.judged ? { text: 'Judged', claim: false } : anyVerified ? { text: 'Verified', claim: false } : { text: 'Self-reported', claim: true };
    const gh = snap.github;
    const year = snap.graduation_year ? ` ’${String(snap.graduation_year).slice(-2)}` : '';

    return (
      <div className="pc-wrap" ref={ref}>
        <article className="pc" aria-label={`Proof card for ${snap.name}`}>
          <div className="pc-edge top" aria-hidden="true" />
          <header className="pc-head">
            <div className="pc-logo">STUDLYF</div>
            <div className="pc-kicker">Proof of work · receipt</div>
            <div className="pc-meta">
              <span>No. {cardId || (preview ? 'PREVIEW' : '—')}</span>
              <span>{fmtIssued(issuedAt) || (preview ? 'not issued yet' : '')}</span>
            </div>
          </header>

          <hr className="pc-hr" />
          <Line k="Builder" v={snap.name} strong />
          {snap.college ? <Line k="College" v={`${snap.college}${year}`} /> : null}
          {snap.headline ? <div className="pc-headline">“{snap.headline}”</div> : null}

          <hr className="pc-hr" />
          <div className="pc-sec">Itemised</div>
          {snap.summary.map((b) => (
            <Line key={b.key} k={SHORT[b.key] || b.label} v={<>{b.points}<small>/{b.max}</small></>} claim={b.points === 0 && b.key !== 'community'} />
          ))}
          <hr className="pc-hr double" />
          <div className="pc-total">
            <span>Total</span>
            <span className={`pc-stamp ${stamp.claim ? 'claim' : ''}`} aria-hidden="true">{stamp.text}</span>
            <span>{snap.total}<small> / {snap.max}</small></span>
          </div>

          <div className="pc-git">
            <div className="pc-git-top"><span>Git score</span><b>{snap.git_score}<small>/100</small></b></div>
            <div className="pc-bar" aria-hidden="true"><i style={{ width: `${Math.max(2, Math.min(100, snap.git_score))}%` }} /></div>
            {gh?.handle ? (
              <div className="pc-small">
                @{gh.handle}{v.github ? ' ✓' : ' (unverified)'} · {gh.commits ?? 0} commits · {gh.prs_total ?? 0} PRs · {gh.prs_merged ?? 0} merged
                {gh.prs_merged_external ? ` (${gh.prs_merged_external} upstream)` : ''} · {gh.stars ?? 0}★
              </div>
            ) : <div className="pc-small claim">No GitHub linked</div>}
          </div>

          {(snap.leetcode?.handle || snap.codeforces?.handle) ? (
            <>
              <hr className="pc-hr" />
              <div className="pc-sec">Problem solving</div>
              {snap.leetcode?.handle ? (
                <Line k={<>LeetCode{v.leetcode ? ' ✓' : ''}</>} v={`${snap.leetcode.solved_total ?? 0} solved${snap.leetcode.contest_rating ? ` · ${snap.leetcode.contest_rating}` : ''}`} />
              ) : null}
              {snap.codeforces?.handle ? (
                <Line k={<>Codeforces{v.codeforces ? ' ✓' : ''}</>} v={`${snap.codeforces.max_rating || snap.codeforces.rating || 0} · ${snap.codeforces.rank || 'unrated'}`} />
              ) : null}
            </>
          ) : null}

          {snap.stacks?.length ? (
            <>
              <hr className="pc-hr" />
              <div className="pc-sec">Most-used stack</div>
              <div className="pc-stacks">
                {snap.stacks.slice(0, 6).map((s) => (
                  <div key={s.name} className="pc-stack">
                    <span>{s.name}</span>
                    <span className="pc-bar thin" aria-hidden="true"><i style={{ width: `${Math.max(4, s.level)}%` }} /></span>
                    <small>{s.sources.includes('judged') ? 'judged' : s.sources[0]}</small>
                  </div>
                ))}
              </div>
            </>
          ) : null}

          <hr className="pc-hr" />
          <div className="pc-sec">Hackathon results</div>
          {snap.hackathons?.length ? snap.hackathons.slice(0, 4).map((h, i) => (
            <Line key={i} k={h.title} v={h.award ? AWARD[h.award] || h.award : h.rank ? `#${h.rank}${h.total ? `/${h.total}` : ''}` : 'Submitted'} />
          )) : <div className="pc-small claim">No judged results yet</div>}

          <hr className="pc-hr" />
          <footer className="pc-foot">
            <div>
              <div className="pc-barcode" aria-hidden="true" />
              <div className="pc-small">{cardId ? 'Scan or open to verify' : 'Issue the card to get a verify link'}</div>
              {cardId ? <div className="pc-url">studlyf · /card/{cardId}</div> : null}
            </div>
            {qr ? <img className="pc-qr" src={qr} alt="QR code to verify this card" /> : <div className="pc-qr empty" aria-hidden="true" />}
          </footer>
          <div className="pc-thanks">Receipts, not resumes.</div>
          <div className="pc-edge bottom" aria-hidden="true" />
        </article>
      </div>
    );
  },
);
