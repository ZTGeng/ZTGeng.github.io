import test from 'node:test';
import assert from 'node:assert/strict';
import { pqAxiom, applyPqRule } from '../src/chapters/02-meaning-form/pq-rules.js';
import { ProDerivation, proAxiom, applyProRule, isProTheorem, isTrueUnder,
  proLabel, relation, pqKey } from '../src/chapters/04-chapter/pq-pro-rules.js';

test('both axioms and the original forward rule preserve their distinct families', () => {
  for (let x = 1n; x <= 30n; x++) {
    let original = proAxiom(String(x), 'original'), added = proAxiom(String(x), 'new');
    assert.deepEqual(original, pqAxiom(String(x)));
    assert.deepEqual(added, [x, x, 1n]);
    for (let step = 0; step < 30; step++) {
      assert.ok(isProTheorem(original) && isProTheorem(added));
      assert.equal(original[0], original[1] + original[2]);
      assert.equal(added[0] + 1n, added[1] + added[2]);
      assert.deepEqual(applyProRule(original), applyPqRule(original));
      original = applyProRule(original); added = applyProRule(added);
    }
  }
});

test('actual finite derivations generate exactly the two specified relations', () => {
  const generated = new Set();
  for (let b = 1n; b <= 12n; b++) {
    for (const family of ['original', 'new']) {
      let value = proAxiom(String(b), family);
      for (let c = 1; c <= 12; c++) { generated.add(pqKey(value)); value = applyProRule(value); }
    }
  }
  for (let a = 1n; a <= 24n; a++) for (let b = 1n; b <= 12n; b++) for (let c = 1n; c <= 12n; c++) {
    const value = [a, b, c], reached = generated.has(pqKey(value));
    assert.equal(isProTheorem(value), reached);
    assert.equal(isTrueUnder(value, 'either'), reached);
    if (a === b + c) assert.ok(reached, 'all old true equations remain derivable');
    if (reached) {
      assert.equal(isTrueUnder(value, 'addition'), a === b + c);
      assert.equal(isTrueUnder(value, 'inequality'), true);
    }
  }
  assert.equal(isTrueUnder([1n, 2n, 3n], 'inequality'), true);
  assert.equal(isProTheorem([1n, 2n, 3n]), false);
});

test('proof history starts with both axioms, derives by a real parent and resets both', () => {
  const proof = new ProDerivation();
  assert.deepEqual(proof.nodes.map(node => node.value), [[2n, 1n, 1n], [1n, 1n, 1n]]);
  assert.equal(proof.current, 1);
  proof.derive();
  assert.deepEqual(proof.nodes[2], { value: [2n, 1n, 2n], source: 'rule', parent: 1 });
  proof.current = 0; proof.derive();
  assert.deepEqual(proof.nodes[3], { value: [3n, 1n, 2n], source: 'rule', parent: 0 });
  assert.equal(proof.generate('1', 'new'), 1);
  assert.equal(proof.nodes.length, 4);
  proof.reset(); assert.equal(proof.nodes.length, 2); assert.equal(proof.current, 1);
});

test('interpretations change labels and truth without mutating any proof or history', () => {
  const proof = new ProDerivation(); proof.derive(); proof.generate('5', 'original'); proof.derive();
  const before = proof.serialize();
  for (const lens of ['addition', 'inequality', 'either', 'symbols']) {
    for (const node of proof.nodes) { proLabel(node.value, lens); isTrueUnder(node.value, lens); }
    assert.equal(proof.serialize(), before);
  }
  assert.equal(isTrueUnder([1n, 1n, 1n], 'addition'), false);
  assert.equal(proLabel([1n, 1n, 1n], 'either'), '1 = 或 +1 = 1 + 1');
  assert.equal(relation('inequality'), '≤');
});

test('session restore replays proofs and rejects invariant-valid but invented proof steps', () => {
  const proof = new ProDerivation(); proof.derive(); proof.generate('5', 'original'); proof.derive();
  const restored = new ProDerivation();
  assert.ok(restored.restore(proof.serialize())); assert.equal(restored.serialize(), proof.serialize());
  const valid = proof.serialize();
  const cases = [
    saved => { saved.nodes[2].parent = 2; },
    saved => { saved.nodes[2].parent = 0; },
    saved => { saved.nodes[2].value = ['8', '1', '8']; },
    saved => { saved.nodes[2].source = 'new'; },
    saved => { saved.nodes[0].source = 'new'; },
    saved => { saved.current = 100; },
  ];
  for (const modify of cases) {
    const saved = JSON.parse(valid); modify(saved);
    assert.equal(restored.restore(JSON.stringify(saved)), false);
    assert.equal(restored.serialize(), valid, 'failed restore must not partly modify history');
  }
  assert.equal(restored.restore('invalid'), false);
});

test('arbitrary positive BigInt inputs stay exact and invalid triples never derive', () => {
  const x = 10n ** 100n;
  assert.deepEqual(applyProRule(proAxiom(String(x), 'new')), [x + 1n, x, 2n]);
  for (const input of ['', '0', '-1', '1.5', '1e9', '<script>']) assert.equal(proAxiom(input, 'new'), null);
  for (const value of [null, [], [1n, 0n, 1n], [3n, 1n, 1n], [1, 1, 1], [1n, 1n]]) {
    assert.equal(isProTheorem(value), false); assert.equal(applyProRule(value), null);
  }
});
