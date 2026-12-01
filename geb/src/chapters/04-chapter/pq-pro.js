// @ts-check
import { createHistoryView } from '../../../shared/symbol-workbench.js';
import { animateSymbolFusion } from '../../../shared/symbol-fusion.js';
import { ProDerivation, hyphenLabel, isTrueUnder, parsePositiveInteger, pqKey, proLabel, relation } from './pq-pro-rules.js';
/** @typedef {import('./pq-pro-rules.js').Interpretation} Interpretation */
/** @typedef {import('./pq-pro-rules.js').AxiomKind} AxiomKind */

/** @template {HTMLElement} T @param {string} id @returns {T} */
const get = id => /** @type {T} */ (document.getElementById(`pro-${id}`));
const root = get('workbench'), row = get('string');
const input = /** @type {HTMLInputElement} */ (get('x'));
const generate = /** @type {HTMLButtonElement} */ (get('generate'));
const reset = /** @type {HTMLButtonElement} */ (get('reset'));
const lensButtons = [...document.querySelectorAll('button[data-pro-lens]')];
const axiomButtons = [...document.querySelectorAll('button[data-pro-axiom]')];
const proof = new ProDerivation();
const storageKey = 'geb-pq-pro-session-v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** @type {Interpretation} */
let lens = 'symbols';
/** @type {AxiomKind} */
let axiom = 'new';
/** @type {{button: HTMLButtonElement, pointerId?: number, key?: string} | undefined} */
let held;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let mergeTimer;
let animationVersion = 0;

/** @param {string} text @param {string} kind @param {boolean} [inserted] */
function tile(text, kind, inserted = false) {
  const element = document.createElement('span');
  element.className = `miu-token${inserted ? ' pq-inserted' : ''}`;
  element.dataset.letter = kind;
  element.textContent = text;
  return element;
}
/** @param {HTMLElement} element @param {bigint[]} value @param {boolean} [expanded] */
function renderTokens(element, value, expanded = false) {
  const fragment = document.createDocumentFragment();
  value.forEach((count, index) => {
    const inserted = expanded && index !== 1;
    const amount = inserted ? count - 1n : count;
    const group = tile(lens === 'symbols' ? hyphenLabel(amount) : String(amount), 'hyphens');
    group.dataset.slot = `group-${index}`;
    fragment.append(group);
    if (inserted) fragment.append(tile('-', 'hyphens', true));
    if (index < 2) {
      const operator = tile(index === 0 ? relation(lens) : lens === 'symbols' ? 'p' : '+', index === 0 ? 'q' : 'p');
      operator.dataset.slot = `operator-${index}`;
      fragment.append(operator);
    }
  });
  element.replaceChildren(fragment);
  const falseEquality = lens === 'addition' && isTrueUnder(value, lens) === false;
  element.classList.toggle('is-false', falseEquality);
  element.setAttribute('aria-label', `${proLabel(value, lens)}${falseEquality ? '；在加法解释下为假' : ''}`);
}

const historyView = createHistoryView({
  list: get('history'), reset, tooltip: get('history-tooltip'),
  renderValue: (element, value) => renderTokens(element, value),
  onSelect: index => { proof.current = index; select('已选中历史状态', true); },
  onReset: () => {
    proof.reset(); axiom = 'new'; input.value = input.defaultValue;
    validateInput(); select('已清空推导历史并恢复两条初始字符串', true);
  },
});

function cancelAnimation() {
  clearTimeout(mergeTimer); animationVersion++;
  for (const animation of row.getAnimations({ subtree: true })) animation.cancel();
  row.classList.remove('pq-merging');
}
function resetLens() {
  const previous = held; held = undefined; lens = 'symbols';
  if (previous?.pointerId !== undefined && previous.button.hasPointerCapture(previous.pointerId)) previous.button.releasePointerCapture(previous.pointerId);
}
/** @param {HTMLButtonElement} [button] @param {number} [pointerId] @param {string} [key] */
function releaseLens(button, pointerId, key) {
  if (!held || (button && button !== held.button) || (pointerId !== undefined && pointerId !== held.pointerId)
    || (key !== undefined && key !== held.key)) return;
  resetLens(); render(false, true);
}
/** @param {boolean} [expanded] @param {boolean} [preserveScroll] */
function render(expanded = false, preserveScroll = false) {
  const value = proof.nodes[proof.current].value;
  renderTokens(row, value, expanded);
  row.dataset.counts = pqKey(value); root.dataset.lens = lens;
  get('length').textContent = `${value.reduce((sum, n) => sum + n, 2n)} 字符`;
  // Shared view handles selection, truncation, tooltip and scrolling unchanged.
  // Preserve its scroll position when only the interpretation changes.
  const list = get('history'), scroll = list.scrollTop;
  historyView.render(proof.nodes, proof.current);
  if (held || preserveScroll) list.scrollTop = scroll;
  proof.nodes.forEach((node, index) => {
    const button = list.children[index].firstElementChild;
    button.querySelector('.new-badge')?.remove();
    if (node.value[0] + 1n === node.value[1] + node.value[2]) {
      const badge = document.createElement('span'); badge.className = 'new-badge'; badge.textContent = 'NEW'; button.append(badge);
    }
  });
  reset.disabled = proof.nodes.length === 2 && proof.current === 1 && input.value === input.defaultValue && axiom === 'new';
  for (const element of lensButtons) element.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (element).dataset.proLens === lens));
  for (const element of axiomButtons) element.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (element).dataset.proAxiom === axiom));
  const q = relation(lens);
  get('original-formula').textContent = lens === 'symbols' ? 'x-qxp-' : `(x + 1) ${q} x + 1`;
  get('new-formula').textContent = lens === 'symbols' ? 'xqxp-' : `x ${q} x + 1`;
  get('rule-formula').textContent = lens === 'symbols' ? 'xqypz → x-qypz-' : `x ${q} y + z → (x + 1) ${q} y + (z + 1)`;
  get('truth').textContent = lens === 'symbols' ? '' : isTrueUnder(value, lens)
    ? '当前定理在这一解释下为真。' : '当前定理在加法解释下为假；形式推导仍然有效。';
  get('truth').classList.toggle('is-false', lens === 'addition' && !isTrueUnder(value, lens));
}
function save() { try { sessionStorage.setItem(storageKey, proof.serialize()); } catch { /* Storage is optional. */ } }
/** @param {string} announcement @param {boolean} [focus] @param {boolean} [expanded] */
function select(announcement, focus = false, expanded = false) {
  cancelAnimation(); resetLens(); render(expanded); save();
  get('status').textContent = `${announcement}。当前字符串 ${proLabel(proof.nodes[proof.current].value)}。`;
  if (focus) /** @type {HTMLElement} */ (get('history').children[proof.current].firstElementChild).focus({ preventScroll: true });
}
function validateInput() {
  const invalid = parsePositiveInteger(input.value) === null;
  input.setAttribute('aria-invalid', String(invalid)); generate.disabled = invalid;
  get('input-error').textContent = invalid ? '请输入大于或等于 1 的整数。' : '';
}
get('axiom').addEventListener('submit', event => {
  event.preventDefault();
  if (proof.generate(input.value, axiom) !== null) select('已由公理模式生成字符串');
});
for (const button of axiomButtons) button.addEventListener('click', () => {
  cancelAnimation(); resetLens(); axiom = /** @type {AxiomKind} */ (/** @type {HTMLElement} */ (button).dataset.proAxiom); render();
});
input.addEventListener('input', () => { cancelAnimation(); resetLens(); validateInput(); render(); });
get('apply').addEventListener('click', () => {
  if (proof.derive() === null) return;
  select('已应用规则', false, !reducedMotion.matches);
  if (reducedMotion.matches) return;
  const version = animationVersion;
  animateSymbolFusion({ row, renderResult: () => renderTokens(row, proof.nodes[proof.current].value),
    isCurrent: () => version === animationVersion,
    schedule: (callback, delay) => { mergeTimer = setTimeout(callback, delay); } });
});

for (const element of lensButtons) {
  const button = /** @type {HTMLButtonElement} */ (element);
  /** @param {{pointerId?: number, key?: string}} interaction */
  function begin(interaction) {
    cancelAnimation(); historyView.hideTooltip(); resetLens();
    held = { button, ...interaction }; lens = /** @type {Interpretation} */ (button.dataset.proLens);
    // The explanatory tabs are independent: activating a tab never holds a lens.
    document.getElementById(`${lens}-tab`).click();
    render();
  }
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault(); button.focus({ preventScroll: true }); begin({ pointerId: event.pointerId }); button.setPointerCapture(event.pointerId);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, (/** @type {PointerEvent} */ event) => releaseLens(button, event.pointerId));
  }
  button.addEventListener('keydown', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault(); if (!event.repeat) begin({ key: event.key });
  });
  button.addEventListener('keyup', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault(); releaseLens(button, undefined, event.key);
  });
  button.addEventListener('blur', () => releaseLens(button));
  button.addEventListener('click', () => document.getElementById(`${button.dataset.proLens}-tab`).click());
  button.addEventListener('contextmenu', event => event.preventDefault());
}
window.addEventListener('blur', () => releaseLens());
window.addEventListener('keyup', event => releaseLens(undefined, undefined, event.key));
window.addEventListener('pointerup', event => releaseLens(undefined, event.pointerId));
window.addEventListener('pagehide', () => { cancelAnimation(); resetLens(); render(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimation(); resetLens(); render(); } });
document.addEventListener('keydown', event => { if (event.key === 'Escape') { historyView.hideTooltip(); releaseLens(); } });
reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) { cancelAnimation(); render(); } });
try { proof.restore(sessionStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
validateInput(); render();
