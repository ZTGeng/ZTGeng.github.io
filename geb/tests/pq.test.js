import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_PQ, PQ_TARGETS, applyPqRule, hyphenLabel, isPqTheorem,
  parsePositiveInteger, pqAxiom, pqLabel } from '../src/chapters/02-meaning-form/pq-rules.js';

test('the chapter starts at --q-p- and x=3 generates ----q---p-', () => {
  assert.deepEqual(INITIAL_PQ, [2n, 1n, 1n]);
  assert.deepEqual(pqAxiom('3'), [4n, 3n, 1n]);
  assert.deepEqual(applyPqRule(pqAxiom('3')), [5n, 3n, 2n]);
  assert.equal(pqLabel(INITIAL_PQ), '-- q - p -');
  assert.equal(hyphenLabel(3n), '---');
  assert.equal(hyphenLabel(4n), '-4-');
});

test('axiom input accepts arbitrary positive integers without floating point rounding', () => {
  const enormous = '12345678901234567890123456789012345678901234567890';
  const value = BigInt(enormous);
  assert.deepEqual(pqAxiom(enormous), [value + 1n, value, 1n]);
  assert.deepEqual(applyPqRule(pqAxiom(enormous)), [value + 2n, value, 2n]);
  assert.equal(hyphenLabel(value), `-${enormous}-`);
  assert.equal(parsePositiveInteger(' 0003 '), 3n);
  for (const invalid of ['', '0', '-1', '1.5', '1e3', 'Infinity', '<script>']) {
    assert.equal(pqAxiom(invalid), null);
  }
});

test('the decision criterion matches precisely all finite derivations in a bounded domain', () => {
  const reached = new Set();
  for (let x = 1n; x <= 10n; x++) {
    let value = pqAxiom(String(x));
    for (let steps = 0; steps < 10; steps++) {
      reached.add(value.join(','));
      value = applyPqRule(value);
    }
  }
  for (let a = 1n; a <= 20n; a++) {
    for (let b = 1n; b <= 10n; b++) {
      for (let c = 1n; c <= 10n; c++) {
        assert.equal(isPqTheorem([a, b, c]), reached.has([a, b, c].join(',')));
      }
    }
  }
  for (const invalid of [[1n, 1n, 1n], [1n, 0n, 1n], [2, 1, 1], null, [2n, 1n]]) {
    assert.equal(isPqTheorem(invalid), false);
    assert.equal(applyPqRule(invalid), null);
  }
});

test('both temporary lenses preserve the same numbers and the requested operator positions', () => {
  assert.equal(pqLabel([10n, 5n, 5n], 'addition'), '10 = 5 + 5');
  assert.equal(pqLabel([10n, 5n, 5n], 'subtraction'), '10 − 5 = 5');
  assert.equal(pqLabel([10n, 5n, 5n]), '-10- q -5- p -5-');
});

test('every target is reachable from its own axiom in fewer than twenty increments', () => {
  for (const target of PQ_TARGETS) {
    assert.ok(target[2] <= 20n);
    let value = pqAxiom(String(target[1]));
    for (let step = 1n; step < target[2]; step++) value = applyPqRule(value);
    assert.deepEqual(value, target);
  }
});
