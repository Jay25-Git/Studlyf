/** Snakes & Ladders scroll story (copy and moves are verbatim from the landing prototype). */
import type { StoryTone } from './shredder';

export interface BoardMove {
  tag: string;
  tone: StoryTone;
  title: string;
  text: string;
  /** squares the green "Proof" token visits on this move (last = where it ends) */
  proof: number[];
  /** squares the orange "Claims" token visits on this move */
  claims: number[];
  /** proof token climbs a ladder on this move: [foot, top] */
  ladder?: [number, number];
  chips: { text: string; kind?: 'up' | 'down' }[];
  lock: string;
}

export const BOARD_MOVES: BoardMove[] = [
  { tag: 'Builders', tone: 'yellow', title: 'Square 1: Build your profile.', text: 'Add your skills, projects and links. It takes ten minutes. Both players start here.',
    proof: [1], claims: [1], chips: [{ text: 'Both start at 1' }], lock: 'Builder profile unlocks after sign-in' },
  { tag: 'Builders', tone: 'yellow', title: 'Find an opportunity.', text: 'Hackathons, challenges, workshops, internships and jobs, matched to you. Proof adds a real project.',
    proof: [3], claims: [5], chips: [{ text: 'Proof rolls 2' }, { text: 'Claims rolls 4' }], lock: 'Opportunities unlock after sign-in' },
  { tag: 'Proof', tone: 'green', title: 'Ladder: linked work.', text: 'A skill tied to a real repo and demo becomes evidence-backed. One step jumps you from square 3 to 15.',
    proof: [15], claims: [9], ladder: [3, 15], chips: [{ text: 'Ladder! 3 → 15', kind: 'up' }, { text: 'Claims rolls 4' }], lock: 'Skills and evidence unlock after sign-in' },
  { tag: 'Builders', tone: 'yellow', title: 'Team up and build.', text: 'Register solo or form a team for a hackathon, then ship something real. Meanwhile, "Python expert, trust me" meets a snake.',
    proof: [17], claims: [13, 2], chips: [{ text: 'Proof rolls 2' }, { text: 'Snake! 13 → 2', kind: 'down' }], lock: 'Teams and registrations unlock after sign-in' },
  { tag: 'Organizers', tone: 'pink', title: 'Ladder: scored by judges.', text: 'Submit your work. Judges score it on clear, weighted criteria, and the result shoots you to square 26.',
    proof: [26], claims: [6], ladder: [17, 26], chips: [{ text: 'Ladder! 17 → 26', kind: 'up' }, { text: 'Claims rolls 4' }], lock: 'Submissions and judging unlock after sign-in' },
  { tag: 'STUDLYF', tone: 'green', title: 'Earn verified proof.', text: 'Results land on your profile, signed by the organization that issued them. A copied project gets caught on the way down.',
    proof: [28], claims: [10, 16, 8], chips: [{ text: 'Proof rolls 2' }, { text: 'Snake! 16 → 8', kind: 'down' }], lock: 'Verified results unlock after sign-in' },
  { tag: 'Hiring teams', tone: 'blue', title: 'Found by hiring teams.', text: 'Verified recruiters search by skills, role and evidence, and see exactly why you matched. Private profiles stay hidden.',
    proof: [29], claims: [12], chips: [{ text: 'Proof rolls 1' }, { text: 'Claims rolls 4' }], lock: 'Talent search unlocks after sign-in' },
  { tag: 'Hired', tone: 'ink', title: 'Square 30: Hired.', text: 'Proof wins. Claims is still on square 12, rewriting the same resume. Your turn to roll.',
    proof: [30], claims: [12], chips: [{ text: 'Proof wins!', kind: 'up' }, { text: 'Claims stuck on 12', kind: 'down' }], lock: 'Your game starts after sign-in' },
];

export const SQUARE_LABELS: Record<number, string> = { 1: 'Start: profile', 3: 'Add project', 17: 'Hackathon', 26: 'Judged', 28: 'Verified', 29: 'Found', 30: 'Hired!' };

/** [from, to, label, where along the ladder the label sits (0–1)] */
export const LADDERS: [number, number, string, number][] = [
  [3, 15, '↑ Repo + demo linked', 0.62],
  [17, 26, '↑ Scored by judges', 0.5],
];
export const SNAKES: [number, number, string, number][] = [
  [13, 2, '↓ "Python expert, trust me"', 0.12],
  [16, 8, '↓ Copied project', 0.55],
  [27, 19, '↓ Unverified "finalist"', 0.72],
];

/** Centre of square n (1–30) in the board's 600×500 SVG space. Rows run boustrophedon from the bottom-left. */
export function squarePos(n: number) {
  const row = Math.floor((n - 1) / 6);
  const i = (n - 1) % 6;
  const col = row % 2 === 0 ? i : 5 - i;
  return { x: col * 100 + 50, y: (4 - row) * 100 + 50, col, row };
}
