// Selected x86-64 encoding forms from Intel SDM Volume 2.
/** @type {Array<[string, Array<[string, string, string]>]>} */
const instructionGroups = [
  ['数据传送与内存', [
    ['MOV', 'B0+rb ib · 8A /r', '写入 8 位立即数，或将一个字节传送到寄存器。'],
    ['PUSH', '50+rd', '将 64 位寄存器压入栈。'],
    ['POP', '58+rd', '将栈顶数据弹出到 64 位寄存器。'],
  ]],
  ['算术运算', [
    ['ADD', '04 ib', '将 8 位立即数加到 AL。'],
    ['SUB', '2C ib', '从 AL 减去 8 位立即数。'],
    ['MUL', 'F6 /4', '将 AL 与 8 位操作数相乘，无符号结果写入 AX。'],
    ['DIV', 'F6 /6', '将 AX 除以 8 位无符号操作数，商写入 AL，余数写入 AH。'],
    ['CMP', '3C ib', '比较 AL 与 8 位立即数，更新状态标志。'],
  ]],
  ['逻辑与位操作', [
    ['AND', '24 ib', 'AL 与立即数按位与。'],
    ['OR', '0C ib', 'AL 与立即数按位或。'],
    ['XOR', '34 ib', 'AL 与立即数按位异或。'],
    ['NOT', 'F6 /2', '将 8 位操作数按位取反。'],
    ['SHL', 'D0 /4', '将 8 位操作数左移一位。'],
    ['SHR', 'D0 /5', '将 8 位操作数逻辑右移一位。'],
  ]],
  ['程序控制', [
    ['JMP', 'EB cb', '无条件短跳转。'],
    ['JE', '74 cb', 'ZF 为 1 时短跳转。'],
    ['JNE', '75 cb', 'ZF 为 0 时短跳转。'],
    ['JB', '72 cb', 'CF 为 1 时短跳转，对应无符号比较中的小于。'],
    ['CALL', 'E8 cd', '保存返回地址并调用目标。'],
    ['RET', 'C3', '从栈中取出返回地址并跳转。'],
  ]],
];

export function renderInstructionReference(container) {
  container.innerHTML = instructionGroups.map(([category, rows]) => `
    <table class="meaning-reference-table">
      <caption>${category}</caption>
      <thead><tr><th scope="col">指令</th><th scope="col">十六进制</th><th scope="col">作用</th></tr></thead>
      <tbody>${rows.map(([instruction, bytes, description]) =>
        `<tr><td><code>${instruction}</code></td><td><code>${bytes}</code></td><td>${description}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
}
