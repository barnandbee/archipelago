import { describe, expect, it } from 'vitest';
import {
  advanceExercise,
  currentStep,
  decodePack,
  encodePack,
  receivePack,
  SAMPLE_PACK,
  startExercise,
} from '../src/core/packs';
import { createWorld } from '../src/core/rules';

const T0 = new Date(2026, 11, 9, 10).getTime();

describe('exercise codes', () => {
  it('round-trips a pack, including non-English text', () => {
    const code = encodePack({
      title: 'Café des valeurs — ☕',
      author: 'Coach',
      intro: 'Bonjour',
      reward: 1.5,
      steps: [{ type: 'reflect', prompt: 'Qu’est-ce qui compte ?' }],
    });
    expect(code.startsWith('ARCH1.')).toBe(true);
    const pack = decodePack(code);
    expect(pack.title).toBe('Café des valeurs — ☕');
    expect(pack.steps[0].prompt).toBe('Qu’est-ce qui compte ?');
    expect(pack.reward).toBe(1.5);
  });

  it('reads a code out of a link and ignores line breaks', () => {
    const code = encodePack({ title: 'T', author: '', intro: '', reward: 1, steps: [{ type: 'raise', prompt: 'Raise one' }] });
    const wrapped = code.slice(0, 10) + '\n' + code.slice(10);
    expect(decodePack(`https://example.com/play/#pack=${code}`).title).toBe('T');
    expect(decodePack(wrapped).title).toBe('T');
  });

  it('caps the reward and drops invalid steps', () => {
    const code = encodePack({
      title: 'Greedy',
      author: '',
      intro: '',
      reward: 99,
      steps: [
        { type: 'reflect', prompt: 'ok' },
        { type: 'nonsense' as never, prompt: 'dropped' },
      ],
    });
    const pack = decodePack(code);
    expect(pack.reward).toBe(2);
    expect(pack.steps).toHaveLength(1);
  });

  it('gives a readable error for junk', () => {
    expect(() => decodePack('hello')).toThrow(/ARCH1/);
    expect(() => decodePack('ARCH1.!!!!')).toThrow();
  });
});

describe('playing an exercise', () => {
  it('advances only on the matching action and rewards once', () => {
    const s = createWorld('Ash', 'Play', T0);
    expect(receivePack(s, SAMPLE_PACK)).toBe('added');
    expect(receivePack(s, SAMPLE_PACK)).toBe('already-waiting');
    startExercise(s, SAMPLE_PACK.id, T0);
    expect(currentStep(s)?.type).toBe('reflect');
    expect(advanceExercise(s, 'build', 'x', T0).advanced).toBe(false);
    advanceExercise(s, 'reflect', 'a', T0);
    advanceExercise(s, 'build', 'b', T0);
    advanceExercise(s, 'allocate', 'c', T0);
    const done = advanceExercise(s, 'reflect', 'd', T0);
    expect(done.completed).toBe(true);
    expect(done.reward).toBe(SAMPLE_PACK.reward);
    expect(s.oraTotal).toBe(10 + SAMPLE_PACK.reward);
    expect(s.activeExercise).toBeNull();

    startExercise(s, SAMPLE_PACK.id, T0);
    for (const step of SAMPLE_PACK.steps) advanceExercise(s, step.type, 'again', T0);
    expect(s.oraTotal).toBe(10 + SAMPLE_PACK.reward);
  });
});
