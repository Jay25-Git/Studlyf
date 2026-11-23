/** Claim Shredder scroll story: one entry per step (copy is verbatim from the landing prototype). */
export type StoryTone = 'claim' | 'ink' | 'yellow' | 'pink' | 'green' | 'blue';

export interface ShredStep {
  tag: string;
  tone: StoryTone;
  title: string;
  text: string;
  lock: string;
}

export const SHRED_STEPS: ShredStep[] = [
  { tag: 'The old way', tone: 'claim', title: 'This is a resume.', text: 'One page of claims. "Python expert." "Team player." "Hackathon finalist." Nobody checked any of it.', lock: 'Your real profile is built after sign-in' },
  { tag: 'The old way', tone: 'claim', title: 'Feed it in.', text: "STUDLYF doesn't care what a resume says. It cares what you built, entered and got scored on.", lock: 'Your real profile is built after sign-in' },
  { tag: 'Shredded', tone: 'ink', title: 'Nothing survives.', text: "Claims without proof turn to confetti. Now let's build something that holds up.", lock: 'Your real profile is built after sign-in' },
  { tag: 'Builders', tone: 'yellow', title: 'Start with a profile.', text: 'Name, college, skills and links. Every skill starts as self-reported, and STUDLYF labels it that way.', lock: 'Builder profile unlocks after sign-in' },
  { tag: 'Builders', tone: 'yellow', title: 'Add real projects.', text: 'The problem, your solution, your role, the repo and a live demo. Now your skills have evidence.', lock: 'Projects unlock after sign-in' },
  { tag: 'Organizers', tone: 'pink', title: 'Scored by real judges.', text: 'Enter hackathons and challenges. Organizers set weighted criteria and assigned judges score your submission.', lock: 'Judging unlocks after sign-in' },
  { tag: 'STUDLYF', tone: 'green', title: 'Stamped. Verified.', text: 'The result lands on your profile, signed by the organization that issued it. Python moves from self-reported to evaluated.', lock: 'Verified results unlock after sign-in' },
  { tag: 'Hiring teams', tone: 'blue', title: 'Found by hiring teams.', text: 'Verified recruiters search by skills and evidence, see exactly why you matched, and invite you to talk.', lock: 'Talent search unlocks after sign-in' },
];

/** The claims that get shredded, one paper strip each. */
export const SHRED_STRIPS: { label: string; tone: 'yellow' | 'pink' | 'blue' | 'green' | 'orange' | 'claim' }[] = [
  { label: 'Python expert', tone: 'yellow' },
  { label: 'Team player', tone: 'pink' },
  { label: 'MS Office', tone: 'blue' },
  { label: 'Quick learner', tone: 'green' },
  { label: 'Leadership', tone: 'orange' },
  { label: 'Passionate', tone: 'claim' },
  { label: 'Finalist?', tone: 'yellow' },
  { label: 'Detail oriented', tone: 'blue' },
];
