import type { Island } from './types';

const ISLAND_PROMPTS = [
  'What does {island} give you that nothing else does?',
  'When did {island} last feel easy?',
  'If {island} had twice the Ora, what would change first?',
  'What are you putting up with on {island} that you could let go of?',
  'Who else lives on {island} with you?',
  'What would a small next step on {island} look like this week?',
  'What has been draining Ora from {island} lately?',
  'What are you proud of on {island}?',
  'What would you miss most if {island} sank?',
  'Is {island} getting the Ora it needs, or the Ora left over?',
];

const HOME_PROMPTS = [
  'How full does your Ora feel today, honestly?',
  'If you could only keep one island, which would you protect?',
  'What is asking for more of you than it gives back?',
  'What did you enjoy this week that you did not plan?',
  'Where are you spending Ora out of habit rather than choice?',
  'What would rest look like this week?',
  'What do you want more of in the next year?',
];

export function promptsFor(island: Island): string[] {
  if (island.home) return HOME_PROMPTS;
  return ISLAND_PROMPTS.map((p) => p.replace(/\{island\}/g, island.name));
}

export function randomPrompt(island: Island, exclude?: string): string {
  const list = promptsFor(island).filter((p) => p !== exclude);
  return list[Math.floor(Math.random() * list.length)];
}
