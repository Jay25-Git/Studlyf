/** Snakes & Ladders scroll story: the moves, the board geometry and the hazards (ladders/snakes). */
import type { StoryTone } from './shredder';

/** One leg of a token's move: hop square by square, climb a ladder, or slide down a snake. */
export type Leg = { kind: 'walk'; to: number } | { kind: 'ladder'; i: number } | { kind: 'snake'; i: number };

export interface BoardMove {
  tag: string;
  tone: StoryTone;
  title: string;
  text: string;
  /** legs the green "Proof" token plays this move, in order */
  proof: Leg[];
  /** legs the orange "Claims" token plays this move, in order */
  claims: Leg[];
  /** the ladder/snake this move is about: it is highlighted and its callout shows */
  hazard?: { kind: 'ladder' | 'snake'; i: number };
  chips: { text: string; kind?: 'up' | 'down' }[];
  lock: string;
}

/** Every roll is a real 1–6 roll. Both tokens start on square 1. */
export const BOARD_MOVES: BoardMove[] = [
  { tag: 'Builders', tone: 'yellow', title: 'Square 1: Build your profile.', text: 'Add your skills, projects and links. It takes ten minutes. Both players start here.',
    proof: [], claims: [], chips: [{ text: 'Both start at 1' }], lock: 'Builder profile unlocks after sign-in' },
  { tag: 'Builders', tone: 'yellow', title: 'Find an opportunity.', text: 'Hackathons, challenges, workshops, internships and jobs, matched to you. Proof adds a real project.',
    proof: [{ kind: 'walk', to: 3 }], claims: [{ kind: 'walk', to: 5 }], chips: [{ text: 'Proof rolls 2' }, { text: 'Claims rolls 4' }], lock: 'Opportunities unlock after sign-in' },
  { tag: 'Proof', tone: 'green', title: 'Ladder: linked work.', text: 'A skill tied to a real repo and demo becomes evidence-backed. One step jumps you from square 3 to 15.',
    proof: [{ kind: 'ladder', i: 0 }], claims: [{ kind: 'walk', to: 9 }], hazard: { kind: 'ladder', i: 0 },
    chips: [{ text: 'Ladder! 3 → 15', kind: 'up' }, { text: 'Claims rolls 4' }], lock: 'Skills and evidence unlock after sign-in' },
  { tag: 'Builders', tone: 'yellow', title: 'Team up and build.', text: 'Register solo or form a team for a hackathon, then ship something real. Meanwhile, "Python expert, trust me" meets a snake.',
    proof: [{ kind: 'walk', to: 17 }], claims: [{ kind: 'walk', to: 13 }, { kind: 'snake', i: 0 }], hazard: { kind: 'snake', i: 0 },
    chips: [{ text: 'Proof rolls 2' }, { text: 'Snake! 13 → 4', kind: 'down' }], lock: 'Teams and registrations unlock after sign-in' },
  { tag: 'Organizers', tone: 'pink', title: 'Ladder: scored by judges.', text: 'Submit your work. Judges score it on clear, weighted criteria, and the result shoots you to square 26.',
    proof: [{ kind: 'ladder', i: 1 }], claims: [{ kind: 'walk', to: 10 }], hazard: { kind: 'ladder', i: 1 },
    chips: [{ text: 'Ladder! 17 → 26', kind: 'up' }, { text: 'Claims rolls 6' }], lock: 'Submissions and judging unlock after sign-in' },
  { tag: 'STUDLYF', tone: 'green', title: 'Earn verified proof.', text: 'Results land on your profile, signed by the organization that issued them. A copied project gets caught on the way down.',
    proof: [{ kind: 'walk', to: 28 }], claims: [{ kind: 'walk', to: 16 }, { kind: 'snake', i: 1 }], hazard: { kind: 'snake', i: 1 },
    chips: [{ text: 'Proof rolls 2' }, { text: 'Snake! 16 → 8', kind: 'down' }], lock: 'Verified results unlock after sign-in' },
  { tag: 'Hiring teams', tone: 'blue', title: 'Found by hiring teams.', text: 'Verified recruiters search by skills, role and evidence, and see exactly why you matched. Private profiles stay hidden.',
    proof: [{ kind: 'walk', to: 29 }], claims: [{ kind: 'walk', to: 12 }], hazard: { kind: 'snake', i: 2 },
    chips: [{ text: 'Proof rolls 1' }, { text: 'Claims rolls 4' }], lock: 'Talent search unlocks after sign-in' },
  { tag: 'Hired', tone: 'ink', title: 'Square 30: Hired.', text: 'Proof wins. Claims is still on square 12, rewriting the same resume. Your turn to roll.',
    proof: [{ kind: 'walk', to: 30 }], claims: [], chips: [{ text: 'Proof wins!', kind: 'up' }, { text: 'Claims stuck on 12', kind: 'down' }], lock: 'Your game starts after sign-in' },
];

/** Named squares and their colour. Every other square is a plain checker square. */
export const SPECIAL_SQUARES: Record<number, { label: string; tone: 'yellow' | 'green' | 'pink' | 'blue' | 'goal' }> = {
  1: { label: 'Start', tone: 'yellow' },
  3: { label: 'Add project', tone: 'green' },
  17: { label: 'Hackathon', tone: 'pink' },
  26: { label: 'Judged', tone: 'blue' },
  28: { label: 'Verified', tone: 'green' },
  29: { label: 'Found', tone: 'yellow' },
  30: { label: 'Hired!', tone: 'goal' },
};

type XY = [number, number];

export interface Ladder { from: number; to: number; label: string; callout: XY }
export interface Snake { from: number; to: number; label: string; callout: XY; /** waypoints, head first, in board units */ pts: XY[]; body: 'red' | 'coral' | 'plum' }

/** Callout positions are chosen to sit on empty squares while their move plays. */
export const LADDERS: Ladder[] = [
  { from: 3, to: 15, label: 'Repo + demo linked', callout: [118, 396] },
  { from: 17, to: 26, label: 'Scored by judges', callout: [470, 150] },
];

export const SNAKES: Snake[] = [
  // routed down the left column and under the foot of the 3→15 ladder
  { from: 13, to: 4, label: '"Python expert, trust me"', callout: [150, 300], body: 'red',
    pts: [[50, 250], [42, 318], [96, 392], [200, 470], [262, 486], [350, 452]] },
  { from: 16, to: 8, label: 'Copied project', callout: [452, 412], body: 'coral',
    pts: [[350, 250], [336, 300], [390, 318], [432, 300], [470, 322], [450, 350]] },
  { from: 27, to: 19, label: 'Unverified "finalist"', callout: [300, 160], body: 'plum',
    pts: [[250, 50], [292, 112], [380, 92], [452, 126], [512, 106], [550, 150]] },
];

/** Centre of square n (1–30) in the board's 600×500 space. Rows run boustrophedon from the bottom-left. */
export function squarePos(n: number) {
  const row = Math.floor((n - 1) / 6);
  const i = (n - 1) % 6;
  const col = row % 2 === 0 ? i : 5 - i;
  return { x: col * 100 + 50, y: (4 - row) * 100 + 50, col, row };
}
