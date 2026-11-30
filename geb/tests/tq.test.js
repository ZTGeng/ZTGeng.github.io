import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TQ, TQ_TARGETS, tqAxiom, applyTqRule, compositeRule,
  isTqState, tqKey, tqLabel } from '../src/chapters/03-figure-ground/tq-rules.js';

test('tq axiom and multiplication rule use the requested symbol order', () => {
  assert.deepEqual(tqAxiom('2'), INITIAL_TQ);
  assert.equal(tqLabel(INITIAL_TQ), '-- q -- t -');
  assert.equal(tqLabel(applyTqRule(INITIAL_TQ)), '-4- q -- t --');
  assert.equal(tqLabel(applyTqRule(INITIAL_TQ), true), '4 = 2 × 2');
});

test('C rule requires both factors to exceed one and cannot apply to C states', () => {
  assert.equal(compositeRule(INITIAL_TQ), null);
  assert.equal(compositeRule(applyTqRule(tqAxiom('1'))), null);
  const composite = compositeRule(applyTqRule(INITIAL_TQ));
  assert.ok(isTqState(composite));
  assert.equal(tqLabel(composite), 'C -4-');
  assert.equal(tqLabel(composite, true), '合数：4');
  assert.equal(applyTqRule(composite), null);
  assert.equal(compositeRule(composite), null);
});

test('the requested challenges can all be proved from axioms', () => {
  for (const [index, factor] of [2n, 4n, 7n].entries()) {
    const value = applyTqRule(applyTqRule(tqAxiom(String(factor))));
    const theorem = compositeRule(value);
    assert.equal(theorem.counts[0], TQ_TARGETS[index]);
    assert.equal(tqKey(theorem), `C:${TQ_TARGETS[index]}`);
  }
});

test('bounded derivations generate precisely the composites, excluding one and primes', () => {
  const generated = new Set();
  for (let factor = 1n; factor <= 60n; factor++) {
    let value = tqAxiom(String(factor));
    for (let multiplier = 1n; multiplier <= 60n; multiplier++) {
      assert.ok(isTqState(value));
      const composite = compositeRule(value);
      if (composite) generated.add(composite.counts[0]);
      value = applyTqRule(value);
    }
  }
  for (let n = 1; n <= 60; n++) {
    const composite = Array.from({ length: n - 2 > 0 ? n - 2 : 0 }, (_, i) => i + 2).some(d => n % d === 0);
    assert.equal(generated.has(BigInt(n)), composite, `integer ${n}`);
  }
});

test('C histories deduplicate by theorem even with distinct factor witnesses', () => {
  const a = { kind: 'C', counts: [12n, 3n, 4n] };
  const b = { kind: 'C', counts: [12n, 2n, 6n] };
  assert.ok(isTqState(a) && isTqState(b));
  assert.equal(tqKey(a), tqKey(b));
});

test('invalid states and invalid input never produce formal theorems', () => {
  for (const input of ['', '0', '-1', '1.5', '1e3', '<script>']) assert.equal(tqAxiom(input), null);
  for (const value of [null, {}, { kind: 'C', counts: [7n, 1n, 7n] },
    { kind: 'tq', counts: [3n, 2n, 2n] }, { kind: 'P', counts: [4n, 2n, 2n] },
    { kind: 'tq', counts: [0n, 0n, 1n] }, { kind: 'tq', counts: [4, 2, 2] }]) {
    assert.equal(isTqState(value), false);
    assert.equal(applyTqRule(value), null);
    assert.equal(compositeRule(value), null);
  }
});

test('tq counts stay exact above Number precision without expanding hyphens', () => {
  const x = '1234567890123456789012345678901234567890';
  const result = applyTqRule(tqAxiom(x));
  assert.equal(result.counts[0], BigInt(x) * 2n);
  assert.equal(tqLabel(result, true), `${BigInt(x) * 2n} = ${x} × 2`);
});
