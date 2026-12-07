import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, generateNight, positionAt, loopPoints } from './night.ts';

test('same date, same night', () => {
  assert.deepEqual(generateNight('2026-12-08'), generateNight('2026-12-08'));
});

test('different dates differ', () => {
  assert.notDeepEqual(generateNight('2026-12-08').spawns, generateNight('2026-12-09').spawns);
});

test('nights are sane for 60 days', () => {
  let d = '2026-12-07';
  const sizes: number[] = [];
  for (let i = 0; i < 60; i++) {
    const n = generateNight(d);
    sizes.push(n.spawns.length);
    assert.ok(n.spawns.length > 50 && n.spawns.length < 300, `${d}: ${n.spawns.length} spawns`);
    for (const s of n.spawns) {
      assert.ok(s.t >= 0 && s.t < 60 && s.life > 2);
      const [x, y] = positionAt(s, s.life / 2);
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
    }
    d = addDays(d, 1);
  }
  console.log('spawn counts', Math.min(...sizes), '-', Math.max(...sizes));
});

test('kindred loops beat mixed loops', () => {
  assert.ok(loopPoints([1, 1, 1], 0, 1).points > loopPoints([1, 2, 3], 0, 1).points);
  assert.equal(loopPoints([0, 0], 0, 2).kindred, true);
});
