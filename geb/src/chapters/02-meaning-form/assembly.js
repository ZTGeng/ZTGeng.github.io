import { programs, parameterError } from './programs.js';
import { assemble, binary, decode, hex, hexBytes } from './x86.js';
import { createCpu } from './cpu.js';
import { assemblyText, renderInspector } from './instructions.js';
import { historyItem, loadMemory, renderAlu, renderCpu, renderPipeline } from './cpu-view.js';
import { rippleAdd } from './adder.js';
import { renderInstructionReference } from './x86-reference.js';

const byId = (id) => document.getElementById(id);
const buttonById = (id) => /** @type {HTMLButtonElement} */ (byId(id));
const form = byId('compile-form');
const parameters = byId('program-parameters');
const compileButton = buttonById('compile-button');
const compileStatus = byId('compile-status');
const compiled = byId('compiled-code');
const instructionList = byId('instruction-list');
const inspector = byId('instruction-inspector');
const stepButton = buttonById('step-cpu');
const runButton = buttonById('run-cpu');
const undoButton = buttonById('undo-cpu');
const resetButton = buttonById('reset-cpu');
const historyList = byId('cpu-history');
const cpuView = Object.fromEntries(['registers', 'flags', 'ip', 'memory', 'end', 'decode', 'execute',
  'writeback', 'overflow', 'alu'].map((name) => [name, byId(`cpu-${name}`)]));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
renderInstructionReference(byId('x86-reference'));
for (const dialog of document.querySelectorAll('dialog.meaning-dialog')) {
  if (!(dialog instanceof HTMLDialogElement)) continue;
  const opener = document.querySelector(`[data-open-dialog="${dialog.id}"]`);
  opener.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
}

let program;
let values;
let result;
let cpu;
let historyIndex;
let activeField;
let hoveredField;
let timer;
let running = false;
let pending;
let failure = '';

function renderParameters() {
  parameters.innerHTML = program.parameters.map(({ label, value, max }, index) => `
    <label>${label}<input type="number" inputmode="numeric" min="0" max="${max}" step="1" value="${value}"
      aria-describedby="parameter-${index}-error">
      <span class="meaning-error meaning-sr" id="parameter-${index}-error"></span>
    </label>`).join('');
}

function readParameters(status) {
  const inputs = [...parameters.querySelectorAll('input')];
  const errors = inputs.map((input, index) => {
    const error = parameterError(input.value, program.parameters[index].max);
    input.setAttribute('aria-invalid', String(Boolean(error)));
    byId(`parameter-${index}-error`).textContent = error;
    return error;
  });
  const error = errors.find(Boolean);
  values = inputs.map((input) => input.value === '' ? '?' : input.valueAsNumber);
  byId('source-code').textContent = program.source(values);
  compileButton.disabled = Boolean(error);
  compileStatus.classList.toggle('meaning-error', Boolean(error));
  compileStatus.textContent = error || status;
}

function renderProgramOutput(animate = false) {
  compiled.innerHTML = result ? result.lines.map((line, index) =>
    `<code class="${line.label ? 'meaning-label' : ''}" style="--line: ${index}">${assemblyText(line)}</code>`).join('')
    : '<span class="meaning-empty">等待编译</span>';
  compiled.classList.toggle('reveal-lines', animate);
  instructionList.innerHTML = result ? result.lines.map((line) => line.label
    ? `<div class="meaning-asm-label"><code>${hex(line.address)}</code><code>${line.label}:</code></div>`
    : `<button class="meaning-instruction" type="button" data-address="${line.address}" aria-pressed="false">
      <code>${hex(line.address)}</code><code>${assemblyText(line)}</code></button>`).join('')
    : '<p class="meaning-empty">编译后显示指令地址与汇编。</p>';
  const bytes = result?.memory;
  byId('program-hex').textContent = bytes ? hexBytes(bytes) : '—';
  byId('program-binary').textContent = bytes ? Array.from(bytes, binary).join(' ') : '—';
  cpuView.end.textContent = bytes ? `末尾地址 ${hex(bytes.length)}` : '';
  loadMemory(cpuView.memory, bytes);
}

function inspect(address) {
  const selected = address === undefined ? undefined : decode(result.memory, address);
  activeField = undefined;
  hoveredField = undefined;
  const line = result?.instructions.find((line) => line.address === address);
  renderInspector(inspector, line, selected);
  for (const row of instructionList.querySelectorAll('[data-address]')) {
    row.setAttribute('aria-pressed', String(address === Number(row.getAttribute('data-address'))));
  }
}

function highlightField() {
  const field = hoveredField || activeField;
  const linkedBytes = new Set();
  for (const button of inspector.querySelectorAll('[data-field]')) {
    const kind = button.getAttribute('data-field');
    const linked = Boolean(field) && (kind === field || button.getAttribute('data-linked-field') === field);
    button.classList.toggle('is-linked', linked);
    button.setAttribute('aria-pressed', String(kind === activeField));
    if (linked && button.closest('.meaning-byte-row')) linkedBytes.add(kind);
  }
  for (const rule of inspector.querySelectorAll('[data-rule-field]')) {
    rule.classList.toggle('is-linked', linkedBytes.has(rule.getAttribute('data-rule-field')));
  }
}

function renderExecution({ historyChanged = false } = {}) {
  const trace = pending ?? (historyIndex === undefined ? cpu?.history.at(-1) : cpu.history[historyIndex]);
  renderCpu(cpuView, cpu, trace, Boolean(pending));
  let next = pending ?? (historyIndex === undefined ? undefined : cpu.history[historyIndex + 1]);
  let unavailable = cpu?.finished ? '程序已结束。' : '编译后从 IP 读取指令字节。';
  if (cpu && !next) {
    try {
      next = cpu.prepareStep();
    } catch {
      unavailable = '无法预览下一条指令。';
    }
  }
  renderPipeline(cpuView, next, Boolean(pending), unavailable);
  if (historyChanged) {
    historyList.innerHTML = cpu?.history.length ? cpu.history.map(historyItem).join('')
      : '<p class="meaning-empty">执行后显示实际走过的指令。</p>';
  }
  for (const button of historyList.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.history) === historyIndex));
    button.disabled = running || Boolean(pending);
  }
  byId('history-count').textContent = `${cpu?.history.length ?? 0} 步`;
  const status = byId('cpu-status');
  status.classList.toggle('meaning-error', Boolean(failure));
  const message = historyIndex !== undefined ? `查看第 ${historyIndex + 1} 步的快照`
    : failure || (running ? '运行中' : pending ? '执行 ADD' : !cpu ? '等待编译' : cpu.finished ? '程序执行完成' : cpu.history.length ? '已暂停' : '等待执行');
  if (status.textContent !== message) status.textContent = message;
  stepButton.disabled = !cpu || running || Boolean(pending) || cpu.finished || Boolean(failure);
  runButton.disabled = !cpu || (!running && Boolean(pending)) || cpu.finished || Boolean(failure);
  runButton.textContent = running ? '暂停' : '连续运行';
  undoButton.disabled = !cpu?.history.length || running;
  resetButton.disabled = !cpu;
}

function pause() {
  clearTimeout(timer);
  running = false;
  pending = undefined;
}

function clearExecution() {
  pause();
  result = undefined;
  cpu = undefined;
  failure = '';
  historyIndex = undefined;
  renderProgramOutput();
  inspect();
  renderExecution({ historyChanged: true });
}

function switchProgram(name) {
  program = programs[name];
  renderParameters();
  clearExecution();
  readParameters('');
}

function commitStep() {
  cpu.step();
  pending = undefined;
  if (cpu.finished) pause();
  renderExecution({ historyChanged: true });
  if (running) timer = setTimeout(advance, 340);
}

function advance() {
  historyIndex = undefined;
  let trace;
  try {
    trace = cpu.prepareStep();
  } catch (error) {
    failure = error.message;
    pause();
    renderExecution();
    return;
  }
  if (trace.instruction.operation !== 'add' || reducedMotion.matches) {
    commitStep();
    return;
  }
  pending = trace;
  const stages = rippleAdd(trace.alu.a, trace.alu.b);
  renderExecution();
  function showBit(bit) {
    renderAlu(cpuView.alu, trace, { bit, stages });
    timer = setTimeout(bit === 7 ? commitStep : () => showBit(bit + 1), running ? 55 : 105);
  }
  showBit(0);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (compileButton.disabled) return;
  pause();
  result = assemble(program.compile(values));
  cpu = createCpu(result.memory, program.initial?.(values));
  failure = '';
  historyIndex = undefined;
  renderProgramOutput(true);
  inspect(0);
  renderExecution({ historyChanged: true });
  compileStatus.dataset.dirty = 'false';
  compileStatus.textContent = `编译完成，生成 ${result.instructions.length} 条指令。`;
});

parameters.addEventListener('input', () => {
  const requiresCompile = Boolean(result) || compileStatus.dataset.dirty === 'true';
  compileStatus.dataset.dirty = String(requiresCompile);
  if (result) clearExecution();
  readParameters(requiresCompile ? '参数已更改，请重新编译。' : '');
});
document.querySelector('.meaning-programs').addEventListener('change', (event) => {
  if (!(event.target instanceof HTMLInputElement)) return;
  compileStatus.dataset.dirty = 'false';
  switchProgram(event.target.value);
});

for (const list of [instructionList, cpuView.memory]) {
  list.addEventListener('click', (event) => {
    const row = event.target instanceof Element && event.target.closest('[data-address]');
    if (row) inspect(Number(row.getAttribute('data-instruction-address') ?? row.getAttribute('data-address')));
  });
}

inspector.addEventListener('click', (event) => {
  const field = event.target instanceof Element && event.target.closest('[data-field]')?.getAttribute('data-field');
  if (!field) return;
  activeField = activeField === field ? undefined : field;
  hoveredField = undefined;
  highlightField();
});
inspector.addEventListener('pointerover', (event) => {
  hoveredField = event.target instanceof Element && event.target.closest('[data-field]')?.getAttribute('data-field');
  highlightField();
});
inspector.addEventListener('pointerleave', () => {
  hoveredField = undefined;
  highlightField();
});

stepButton.addEventListener('click', advance);
runButton.addEventListener('click', () => {
  if (running) {
    pause();
    renderExecution();
    return;
  }
  historyIndex = undefined;
  running = true;
  advance();
});
undoButton.addEventListener('click', () => {
  pause();
  cpu.undo();
  failure = '';
  historyIndex = undefined;
  renderExecution({ historyChanged: true });
});
resetButton.addEventListener('click', () => {
  pause();
  cpu.reset();
  failure = '';
  historyIndex = undefined;
  renderExecution({ historyChanged: true });
});
historyList.addEventListener('click', (event) => {
  const button = event.target instanceof Element && event.target.closest('[data-history]');
  if (!button) return;
  const index = Number(button.getAttribute('data-history'));
  historyIndex = historyIndex === index ? undefined : index;
  renderExecution();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (running || pending)) {
    pause();
    renderExecution();
  }
});

switchProgram(document.querySelector('input[name="preset"]:checked').getAttribute('value'));

byId('assembly-extension').addEventListener('toggle', event => {
  if (!event.currentTarget.open && (running || pending)) {
    pause();
    renderExecution();
  }
});
