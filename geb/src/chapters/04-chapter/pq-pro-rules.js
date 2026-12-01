// @ts-check
import { applyPqRule, isPqTheorem, pqAxiom, pqKey, hyphenLabel, parsePositiveInteger } from '../02-meaning-form/pq-rules.js';
export { pqKey, hyphenLabel, parsePositiveInteger };

/** @typedef {'original' | 'new'} AxiomKind */
/** @typedef {'symbols' | 'addition' | 'inequality' | 'either'} Interpretation */
/** @typedef {{value: bigint[], source: AxiomKind | 'rule', parent?: number}} ProofNode */

/** @param {unknown} value @returns {value is bigint[]} */
export function isProTheorem(value) {
  return Array.isArray(value) && value.length === 3
    && value.every(count => typeof count === 'bigint' && count > 0n)
    && (value[0] === value[1] + value[2] || value[0] + 1n === value[1] + value[2]);
}

/** @param {string} input @param {AxiomKind} kind */
export function proAxiom(input, kind) {
  const original = pqAxiom(input);
  if (!original || (kind !== 'original' && kind !== 'new')) return null;
  return kind === 'original' ? original : [original[0] - 1n, original[1], original[2]];
}

/** This is one syntactic rule application, never an inferred proof shortcut.
 * @param {bigint[]} value */
export function applyProRule(value) {
  if (!isProTheorem(value)) return null;
  return isPqTheorem(value) ? applyPqRule(value) : [value[0] + 1n, value[1], value[2] + 1n];
}

/** Truth applies to every well-formed triple, including non-theorems.
 * @param {bigint[]} value @param {Interpretation} interpretation */
export function isTrueUnder(value, interpretation) {
  const [a, b, c] = value;
  if (interpretation === 'addition') return a === b + c;
  if (interpretation === 'inequality') return a <= b + c;
  if (interpretation === 'either') return a === b + c || a + 1n === b + c;
  return null;
}

/** @param {Interpretation} interpretation */
export function relation(interpretation) {
  return { symbols: 'q', addition: '=', inequality: '≤', either: '= 或 +1 =' }[interpretation];
}

/** @param {bigint[]} value @param {Interpretation} [interpretation] */
export function proLabel(value, interpretation = 'symbols') {
  const [a, b, c] = value;
  return interpretation === 'symbols' ? `${hyphenLabel(a)} q ${hyphenLabel(b)} p ${hyphenLabel(c)}`
    : `${a} ${relation(interpretation)} ${b} + ${c}`;
}

/** Derivations record their actual generating axiom or earlier parent. */
export class ProDerivation {
  constructor() { this.reset(); }
  reset() {
    /** @type {ProofNode[]} */
    this.nodes = [{ value: [2n, 1n, 1n], source: 'original' }, { value: [1n, 1n, 1n], source: 'new' }];
    this.current = 1;
  }
  /** @param {ProofNode} node */
  remember(node) {
    let index = this.nodes.findIndex(other => pqKey(other.value) === pqKey(node.value));
    if (index === -1) { index = this.nodes.length; this.nodes.push(node); }
    this.current = index;
    return index;
  }
  /** @param {string} input @param {AxiomKind} kind */
  generate(input, kind) {
    const value = proAxiom(input, kind);
    return value ? this.remember({ value, source: kind }) : null;
  }
  derive() {
    const value = applyProRule(this.nodes[this.current].value);
    return value ? this.remember({ value, source: 'rule', parent: this.current }) : null;
  }
  serialize() {
    return JSON.stringify({ nodes: this.nodes.map(node => ({ ...node, value: node.value.map(String) })), current: this.current });
  }
  /** Restore only histories whose recorded proofs can actually be replayed.
   * @param {string | null} text */
  restore(text) {
    try {
      const saved = JSON.parse(text || 'null');
      if (!Array.isArray(saved?.nodes) || saved.nodes.length < 2 || !Number.isInteger(saved.current)
        || saved.current < 0 || saved.current >= saved.nodes.length) return false;
      /** @type {ProofNode[]} */
      const verified = [];
      const keys = new Set();
      for (const [index, node] of saved.nodes.entries()) {
        if (!Array.isArray(node?.value) || node.value.length !== 3 || !node.value.every(count => typeof count === 'string')) return false;
        const parsed = node.value.map(parsePositiveInteger);
        if (!isProTheorem(parsed)) return false;
        let expected;
        if (node.source === 'original' || node.source === 'new') expected = proAxiom(String(parsed[1]), node.source);
        else if (node.source === 'rule' && Number.isInteger(node.parent) && node.parent >= 0 && node.parent < index) {
          expected = applyProRule(verified[node.parent].value);
        } else return false;
        const key = pqKey(parsed);
        if (!expected || pqKey(expected) !== key || keys.has(key)) return false;
        if (index < 2 && (key !== (index === 0 ? '2,1,1' : '1,1,1') || node.source !== (index === 0 ? 'original' : 'new'))) return false;
        verified.push({ value: parsed, source: node.source, ...(node.source === 'rule' ? { parent: node.parent } : {}) });
        keys.add(key);
      }
      this.nodes = verified;
      this.current = saved.current;
      return true;
    } catch { return false; }
  }
}
