import { binary, decode, hex, hexBytes } from './x86.js';

const empty = (text) => `<p class="meaning-empty">${text}</p>`;

function changeText(trace) {
  const { instruction: { operation, register, target }, before, after, branch } = trace;
  if (branch) {
    const condition = branch.flag ? `${branch.flag.toUpperCase()}=${before[branch.flag]}，` : '无条件，';
    return `${condition}${branch.taken ? `跳转至 ${hex(target)}` : '跳转条件不成立'}`;
  }
  if (operation === 'cmp') return `ZF=${after.zf}，CF=${after.cf}`;
  return `${register.toUpperCase()} · ${before[register]} → ${after[register]}`;
}

export function loadMemory(container, bytes) {
  if (!bytes) {
    container.innerHTML = empty('编译后加载机器码。');
    return;
  }
  const rows = [];
  for (let address = 0; address < bytes.length;) {
    const instruction = decode(bytes, address);
    for (const [offset, byte] of instruction.bytes.entries()) {
      rows.push(`<button type="button" class="meaning-memory-byte" data-address="${address + offset}"
        data-instruction-address="${address}" ${offset === 0 ? 'data-instruction-start' : ''}>
        <span class="meaning-memory-markers">${offset === 0 ? `
          <span class="meaning-next" hidden><b aria-hidden="true">▼</b><span class="meaning-sr">下一条执行</span></span>
          <span class="meaning-executed" hidden><b aria-hidden="true">●</b><span class="meaning-sr">最近执行</span></span>` : ''}
        </span>
        <span class="meaning-memory-value"><small>${hex(address + offset)}</small><code>${hex(byte)}</code></span>
      </button>`);
    }
    address = instruction.next;
  }
  container.innerHTML = rows.join('');
}

function renderMemoryState(elements, cpu) {
  elements.ip.textContent = cpu ? hex(cpu.state.ip) : '—';
  const recent = cpu?.history.at(-1)?.instruction.address;
  for (const row of elements.memory.querySelectorAll('[data-instruction-start]')) {
    const address = Number(row.dataset.address);
    row.querySelector('.meaning-next').hidden = cpu.finished || address !== cpu.state.ip;
    row.querySelector('.meaning-executed').hidden = address !== recent;
  }
}

export function renderAlu(container, trace, animation) {
  const { alu, instruction } = trace ?? {};
  if (!alu) {
    container.innerHTML = empty(trace ? '当前无需运算。' : '执行 ADD 或 CMP 后显示运算。');
    return;
  }
  if (instruction.operation === 'cmp') {
    const relation = trace.after.zf ? '相等' : trace.after.cf ? '无符号小于' : '无符号大于';
    container.innerHTML = `<div class="meaning-alu">
      <strong>CMP</strong>
      <p><code>${instruction.register.toUpperCase()} = ${alu.a}</code> · 比较值 <code>${alu.b}</code></p>
      <p>结果 · ${relation}</p>
      <p><code>ZF = ${trace.after.zf} · CF = ${trace.after.cf}</code></p>
    </div>`;
    return;
  }

  const { bit = 7, stages } = animation ?? {};
  const stage = stages?.[bit];
  const complete = !animation || bit === 7;
  const digits = (value, result = false) => [...binary(value)].map((digit, index) => {
    const position = 7 - index;
    const text = result && stages ? (position > bit ? '·' : stages[position].sum) : digit;
    return stage && position === bit ? `<mark>${text}</mark>` : `<span>${text}</span>`;
  }).join('');
  container.innerHTML = `<div class="meaning-alu" ${stage ? `data-bit="${bit}"` : ''}>
    <strong>ADD</strong>
    <div class="meaning-alu-bits">
      <span>A · ${instruction.register.toUpperCase()}</span><code>${digits(alu.a)}</code>
      <span>B · 立即数</span><code>${digits(alu.b)}</code>
      <span>S · 低 8 位</span><code>${digits(alu.result, true)}</code>
    </div>
    <p class="meaning-alu-carry"><code>${stage
      ? `第 ${bit} 位 · Cin=${stage.carryIn} · S=${stage.sum} · Cout=${stage.carry}`
      : `最高位进位 · CF=${trace.after.cf}`}</code></p>
    ${stage && complete ? `<p class="meaning-caption">最高位进位 <code>${stage.carry}</code>，即将写回。</p>` : ''}
  </div>`;
}

export function renderCpu(elements, cpu, trace, animation) {
  const state = (animation ? trace.before : trace?.after) ?? cpu?.state ?? { al: 0, bl: 0, zf: 0, cf: 0 };
  const { registers, flags, overflow, alu: aluPanel } = elements;
  renderMemoryState(elements, cpu);
  if (!animation) renderAlu(aluPanel, trace);
  registers.innerHTML = ['al', 'bl'].map((register) => `
    <div class="meaning-register" data-register="${register}" ${!animation && trace?.instruction.register === register &&
      ['mov', 'add'].includes(trace.instruction.operation) ? 'data-written' : ''}>
      <strong>${register.toUpperCase()}</strong><code>${binary(state[register])}</code><span>${state[register]}</span>
    </div>`).join('');
  flags.innerHTML = ['zf', 'cf'].map((flag) =>
    `<span class="${trace?.branch?.flag === flag ? 'meaning-read-flag' : ''}">${flag.toUpperCase()} <code>${state[flag]}</code>${trace?.branch?.flag === flag ? ' <small>读取</small>' : ''}</span>`).join('');
  overflow.hidden = Boolean(animation) || !trace?.overflow;
  if (!overflow.hidden) {
    overflow.innerHTML = `<strong>发生溢出！8 位寄存器只能保留结果的低 8 位。</strong>
      <div>数学结果 <code>${trace.alu.total}</code>　寄存器结果 <code>${trace.alu.result}</code>　进位标志 CF <code>${trace.after.cf}</code></div>`;
  }
}

export function renderPipeline(elements, trace, animation, unavailable) {
  const { decode, execute, writeback } = elements;
  if (!trace) {
    decode.innerHTML = empty(unavailable);
    execute.innerHTML = empty('—');
    writeback.innerHTML = empty('—');
    return;
  }

  const { instruction, before, after, alu, branch } = trace;
  const { operation, register, immediate, displacement, target, address, opcode, modrm, bytes } = instruction;
  const registerName = register?.toUpperCase();
  decode.innerHTML = `<p><code>${hex(address)} · ${hexBytes(bytes)}</code></p>
    <p><strong>${operation.toUpperCase()}</strong> · 操作码 <code>${hex(opcode)}</code>
      ${modrm === undefined ? '' : `· ModR/M <code>${hex(modrm)}</code>`}</p>
    <p>${register ? `寄存器 ${registerName}，立即数 ${immediate}` : `位移 ${displacement}，目标地址 ${hex(target)}`}</p>`;
  if (alu) {
    execute.innerHTML = `<p>${operation === 'cmp'
      ? `ALU 比较 ${registerName} 与 ${immediate}。`
      : `ALU 将 ${immediate} 加到 ${registerName}。`}</p>`;
  } else {
    const message = branch
      ? (branch.flag
        ? `${branch.flag.toUpperCase()} = ${before[branch.flag]}，${branch.taken ? '跳转成立。' : '继续执行下一条指令。'}`
        : '无条件跳转。')
      : `将立即数 ${immediate} 送往 ${registerName}。`;
    execute.innerHTML = `<p>${message}</p>`;
  }

  if (animation) {
    writeback.innerHTML = empty('等待 ALU 结果。');
    return;
  }
  const updates = [];
  if (operation === 'mov' || operation === 'add') updates.push(changeText(trace));
  if (alu) updates.push(`ZF · ${before.zf} → ${after.zf}　CF · ${before.cf} → ${after.cf}`);
  updates.push(`IP · ${hex(before.ip)} → ${hex(after.ip)}${branch?.taken ? (after.ip < before.ip ? ' ↶ 向后跳转' : ' ↗ 跳转') : ''}`);
  writeback.innerHTML = updates.map((update, index) =>
    `<p ${branch?.taken && index === updates.length - 1 ? 'class="meaning-ip-change"' : ''}><code>${update}</code></p>`).join('');
}

export function historyItem(trace, index) {
  const { instruction, after } = trace;
  const operand = instruction.register
    ? `${instruction.register.toUpperCase()}, ${instruction.immediate}` : hex(instruction.target);
  return `<button type="button" data-history="${index}" aria-pressed="false">
    <code>${hex(instruction.address)}　${instruction.operation.toUpperCase()} ${operand}</code>
    <span>${changeText(trace)} · IP ${hex(after.ip)}</span>
  </button>`;
}
