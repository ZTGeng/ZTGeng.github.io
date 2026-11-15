const op = (operation, register, immediate) => ({ operation, register, immediate });
const label = (name) => ({ label: name });
const jump = (operation, target) => ({ operation, target });

export const programs = {
  addition: {
    parameters: [
      { label: '第一个加数', value: 3, max: 255 },
      { label: '第二个加数', value: 5, max: 255 },
    ],
    source: ([a, b]) => `a = ${a} + ${b};`,
    compile: ([a, b]) => [op('mov', 'al', a), op('add', 'al', b)],
  },
  condition: {
    parameters: [
      { label: 'a 的初始值', value: 5, max: 255 },
      { label: '比较值', value: 5, max: 255 },
    ],
    source: ([, value]) => `if (a == ${value}) {\n    b = 1;\n} else {\n    b = 2;\n}`,
    compile: ([, value]) => [
      op('cmp', 'al', value), jump('jne', 'else_branch'), op('mov', 'bl', 1),
      jump('jmp', 'end'), label('else_branch'), op('mov', 'bl', 2), label('end'),
    ],
    initial: ([a]) => ({ al: a }),
  },
  loop: {
    parameters: [
      { label: '循环次数', value: 3, max: 20 },
      { label: '每次增加', value: 2, max: 255 },
    ],
    source: ([count, amount]) => `a = 0;\nfor (i = 0; i < ${count}; i++) {\n    a += ${amount};\n}`,
    compile: ([count, amount]) => [
      op('mov', 'al', 0), op('mov', 'bl', 0),
      ...(count === 0 ? [jump('jmp', 'end')] : []),
      label('loop_start'), op('add', 'al', amount), op('add', 'bl', 1),
      op('cmp', 'bl', count), jump('jb', 'loop_start'), label('end'),
    ],
  },
};

export function parameterError(value, max) {
  const number = Number(value);
  if (value === '' || !Number.isInteger(number)) return '请输入整数。';
  if (number < 0 || number > 255) return '超出 8 位整数范围（0–255）';
  if (number > max) return `超出允许范围（0–${max}）`;
  return '';
}
