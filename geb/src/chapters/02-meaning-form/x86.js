// Intel SDM Volume 2: accumulator/register forms, Group 1 (80 /0 or /7), and short jumps.
const formats = [
  { opcode: 0xB0, operation: 'mov', register: 'al' },
  { opcode: 0xB3, operation: 'mov', register: 'bl' },
  { opcode: 0x04, operation: 'add', register: 'al' },
  { opcode: 0x3C, operation: 'cmp', register: 'al' },
  { opcode: 0x80, operation: 'add', register: 'bl', extension: 0 },
  { opcode: 0x80, operation: 'cmp', register: 'bl', extension: 7 },
  { opcode: 0x75, operation: 'jne' },
  { opcode: 0x72, operation: 'jb' },
  { opcode: 0xEB, operation: 'jmp' },
];
const registerCodes = { al: 0, bl: 3 };
const registers = new Map(Object.entries(registerCodes).map(([name, code]) => [code, name]));
const byte = (value) => Number.isInteger(value) && value >= 0 && value <= 255;
const lengthOf = (format) => format.extension === undefined ? 2 : 3;
export const hex = (value) => value.toString(16).toUpperCase().padStart(2, '0');
export const binary = (value) => value.toString(2).padStart(8, '0');
export const hexBytes = (bytes) => Array.from(bytes, hex).join(' ');

export function assemble(assembly) {
  const labels = new Map();
  const lines = [];
  let end = 0;
  for (const line of assembly) {
    if (line.label !== undefined) {
      if (labels.has(line.label)) throw new Error(`重复标签 ${line.label}`);
      labels.set(line.label, end);
      lines.push({ ...line, address: end });
      continue;
    }
    const format = formats.find(({ operation, register }) => operation === line.operation && register === line.register);
    if (!format) throw new Error(`未实现的汇编指令 ${line.operation}`);
    lines.push({ ...line, address: end, format });
    end += lengthOf(format);
  }

  const memory = new Uint8Array(end);
  for (const line of lines) {
    if (!line.format) continue;
    const { address, format } = line;
    const bytes = [format.opcode];
    if (format.extension !== undefined) {
      bytes.push(0b11000000 | (format.extension << 3) | registerCodes[format.register]);
    }
    if (format.register) {
      if (!byte(line.immediate)) throw new Error('超出 8 位整数范围（0–255）');
      bytes.push(line.immediate);
    } else {
      if (!labels.has(line.target)) throw new Error(`未知标签 ${line.target}`);
      const displacement = labels.get(line.target) - (address + lengthOf(format));
      if (displacement < -128 || displacement > 127) throw new Error('跳转位移超出 rel8 范围（−128–127）');
      bytes.push(displacement & 255);
    }
    memory.set(bytes, address);
  }
  return { memory, lines, instructions: lines.filter((line) => line.format) };
}

/**
 * @param {Uint8Array} memory
 * @param {number} address
 * @returns {{address: number, next: number, opcode: number, operation: string, bytes: Uint8Array,
 *   register?: string, immediate?: number, modrm?: number, displacement?: number, target?: number}}
 */
export function decode(memory, address) {
  const opcode = memory[address];
  if (!Number.isInteger(address) || address < 0 || !byte(opcode)) throw new Error('取指地址超出指令存储区');
  const modrm = opcode === 0x80 ? memory[address + 1] : undefined;
  if (opcode === 0x80 && !byte(modrm)) throw new Error(`地址 ${hex(address)} 的指令缺少 ModR/M`);
  const extension = (modrm >> 3) & 7;
  const format = formats.find((candidate) => candidate.opcode === opcode &&
    (opcode !== 0x80 || candidate.extension === extension));
  const register = opcode === 0x80 ? registers.get(modrm & 7) : format?.register;
  if (!format || (opcode === 0x80 && ((modrm >> 6) !== 3 || !register))) {
    throw new Error(`地址 ${hex(address)} 的指令未实现（${hex(opcode)}）`);
  }
  const next = address + lengthOf(format);
  const operand = memory[next - 1];
  if (!byte(operand)) throw new Error(`地址 ${hex(address)} 的指令不完整`);
  const instruction = { address, next, opcode, operation: format.operation, bytes: memory.slice(address, next) };
  if (register) {
    return { ...instruction, register, immediate: operand, ...(modrm === undefined ? {} : { modrm }) };
  }
  const displacement = operand < 128 ? operand : operand - 256;
  return { ...instruction, displacement, target: next + displacement };
}
