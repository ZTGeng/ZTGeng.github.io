import { binary, hex } from './x86.js';

const descriptions = {
  add: '执行 8 位加法',
  cmp: '比较两个 8 位数并更新标志',
  jne: 'ZF 为 0 时跳转',
  jb: 'CF 为 1 时跳转',
  jmp: '无条件跳转',
};

export function assemblyText(line) {
  if (line.label) return `${line.label}:`;
  const operand = line.register ? `${line.register}, ${line.immediate}` : line.target;
  return `${line.operation} ${operand}`;
}

function fieldButton(field, value, description, linkedField) {
  return `<button type="button" class="meaning-field" data-field="${field}" ${linkedField ? `data-linked-field="${linkedField}"` : ''} aria-pressed="false" title="${description}">${value}</button>`;
}

export function fieldDescription(instruction, field) {
  const { operation, register, modrm, displacement } = instruction;
  if (field === 'register') {
    return modrm === undefined
      ? `寄存器 ${register.toUpperCase()} 由操作码 ${hex(instruction.opcode)} 直接指定。`
      : `ModR/M 的 r/m 字段指定寄存器 ${register.toUpperCase()}。`;
  }
  if (field === 'immediate') return `指令中直接写入的数据 ${instruction.immediate}。`;
  if (field === 'displacement') return `相对位移 ${displacement} 是从指令结束地址到跳转目标的有符号字节数。`;
  if (modrm !== undefined) return `操作码 ${hex(instruction.opcode)} 选择带 8 位立即数的一组指令，具体运算由 ModR/M 指定。`;
  if (operation === 'mov') return `MOV ${register.toUpperCase()}，把立即数写入寄存器 ${register.toUpperCase()}。`;
  if (instruction.opcode === 0x3C) return 'CMP AL，比较两个 8 位数并更新 ZF 标志。';
  return `${operation.toUpperCase()}${register ? ' ' + register.toUpperCase() : ''}，${descriptions[operation]}。`;
}

function instructionFields(instruction) {
  const { opcode, modrm, immediate, bytes, register } = instruction;
  const fields = [{ kind: 'opcode', value: opcode, label: '操作码' }];
  if (modrm !== undefined) fields.push({ kind: 'register', value: modrm, label: 'ModR/M' });
  if (register) fields.push({ kind: 'immediate', value: immediate, label: '立即数' });
  else fields.push({ kind: 'displacement', value: bytes.at(-1), label: '相对位移' });
  return fields;
}

export function renderInspector(container, line, instruction) {
  if (!instruction) {
    container.innerHTML = '<p class="meaning-empty">编译后可查看指令的字节和字段。</p>';
    return;
  }
  const { operation, register, immediate, modrm, address, next, target, displacement, bytes } = instruction;
  const token = (field, value, linkedField) => fieldButton(field, value, fieldDescription(instruction, field), linkedField);
  const bytesRow = (format) => fields.map(({ kind, value }) => {
    const link = kind === 'opcode' && register && modrm === undefined ? 'register'
      : kind === 'register' ? 'opcode' : '';
    return token(kind, format(value), link);
  }).join('');
  const fields = instructionFields(instruction);
  const operands = register
    ? `${token('register', register)}, ${token('immediate', immediate)}`
    : token('displacement', line.target);
  container.innerHTML = `
    <div class="meaning-inspector-bytes">
      <div class="meaning-asm"><code>${token('opcode', operation)} ${operands}</code></div>
      <div class="meaning-byte-label">十六进制</div>
      <div class="meaning-byte-row">${bytesRow(hex)}</div>
      <div class="meaning-byte-label">二进制</div>
      <div class="meaning-byte-row">${bytesRow(binary)}</div>
    </div>`;

  let operandsRule;
  if (register) {
    operandsRule = modrm === undefined ? `<p>${fieldDescription(instruction, 'register')}</p>` : `
      <dl class="meaning-modrm">
        <div><dt>mod</dt><dd><code>${(modrm >> 6).toString(2).padStart(2, '0')}</code> 寄存器操作数</dd></div>
        <div><dt>reg/opcode</dt><dd><code>${((modrm >> 3) & 7).toString(2).padStart(3, '0')}</code> 选择 ${operation.toUpperCase()}</dd></div>
        <div><dt>r/m</dt><dd><code>${(modrm & 7).toString(2).padStart(3, '0')}</code> 选择 ${register.toUpperCase()}</dd></div>
      </dl>`;
  } else {
    operandsRule = `
      <p>地址 <code>${hex(address)}</code>，长度 ${next - address} 字节，下一地址 <code>${hex(next)}</code>。</p>
      <p>目标地址 − 下一地址<br><code>${hex(target)}h − ${hex(next)}h = ${displacement}</code></p>
      <p>8 位补码 <code>${hex(bytes.at(-1))}</code></p>`;
  }
  container.insertAdjacentHTML('beforeend', `<div class="meaning-field-rules chapter-explanation">
    <h4>字段说明</h4>
    <dl>${fields.map(({ kind, value, label }) => `<div data-rule-field="${kind}">
      <dt><code>${hex(value)}</code> · ${label}</dt><dd>${fieldDescription(instruction, kind)}</dd>
    </div>`).join('')}</dl>
    ${operandsRule}
  </div>`);
}

