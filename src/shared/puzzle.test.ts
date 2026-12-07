import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, clueText, generatePuzzle, isSolved } from './puzzle.ts';

test('same date gives the same puzzle', () => {
  const a = generatePuzzle('2026-12-08');
  const b = generatePuzzle('2026-12-08');
  assert.deepEqual(a, b);
});

test('different dates give different puzzles', () => {
  const a = generatePuzzle('2026-12-08');
  const b = generatePuzzle('2026-12-09');
  assert.notDeepEqual(a.solution, b.solution);
});

test('60 days: solution satisfies clues, clue count sane, wrong seatings fail', () => {
  let date = '2026-12-07';
  const counts: number[] = [];
  for (let i = 0; i < 60; i++) {
    const p = generatePuzzle(date);
    assert.ok(isSolved(p, p.solution), `${date} solution invalid`);
    const swapped = [...p.solution];
    [swapped[1], swapped[2]] = [swapped[2]!, swapped[1]!];
    assert.ok(!isSolved(p, swapped), `${date} swap also solves -> not unique`);
    assert.ok(p.clues.length >= 2 && p.clues.length <= 12, `${date} has ${p.clues.length} clues`);
    p.clues.forEach((c) => assert.ok(clueText(p, c).length > 5));
    counts.push(p.clues.length);
    date = addDays(date, 1);
  }
  console.log('clue counts', counts.join(','));
});
