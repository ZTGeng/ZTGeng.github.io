import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, decode, hexBytes } from '../src/chapters/02-meaning-form/x86.js';
import { createCpu, executionLimit } from '../src/chapters/02-meaning-form/cpu.js';
import { programs, parameterError } from '../src/chapters/02-meaning-form/programs.js';
import { fullAdder, rippleAdd } from '../src/chapters/02-meaning-form/adder.js';

function compile(program, values) {
  return assemble(programs[program].compile(values));
}

function run(program, values) {
  const { memory } = compile(program, values);
  const cpu = createCpu(memory, programs[program].initial?.(values));
  while (!cpu.finished) cpu.step();
  return cpu;
}

test('the three default programs assemble to the documented x86 bytes and addresses', () => {
  assert.equal(hexBytes(compile('addition', [3, 5]).memory), 'B0 03 04 05');
  const condition = compile('condition', [5, 5]);
  assert.equal(hexBytes(condition.memory), '3C 05 75 04 B3 01 EB 02 B3 02');
  assert.deepEqual(condition.instructions.map(({ address }) => address), [0, 2, 4, 6, 8]);
  const loop = compile('loop', [3, 2]);
  assert.equal(hexBytes(loop.memory), 'B0 00 B3 00 04 02 80 C3 01 80 FB 03 72 F6');
  assert.deepEqual(loop.instructions.map(({ address }) => address), [0, 2, 4, 6, 9, 12]);
});

test('the decoder reads immediate and ModR/M fields directly from bytes', () => {
  const memory = Uint8Array.of(0xB0, 0, 0x04, 255, 0x80, 0xC3, 1, 0x80, 0xFB, 3);
  assert.deepEqual([0, 2, 4, 7].map((address) => {
    const { operation, register, immediate, next } = decode(memory, address);
    return [operation, register, immediate, next];
  }), [['mov', 'al', 0, 2], ['add', 'al', 255, 4], ['add', 'bl', 1, 7], ['cmp', 'bl', 3, 10]]);
  assert.equal(decode(Uint8Array.of(0x80, 0xC0, 9), 0).register, 'al');
  assert.throws(() => decode(Uint8Array.of(0x80, 0x03, 1), 0), /未实现/);
  assert.throws(() => decode(Uint8Array.of(0x80), 0), /缺少 ModR\/M/);
  assert.throws(() => decode(Uint8Array.of(0xB0), 0), /不完整/);
  assert.throws(() => decode(Uint8Array.of(0xF4), 0), /未实现/);
});

test('rel8 encodes the limits relative to the end of the instruction', () => {
  const mov = { operation: 'mov', register: 'al', immediate: 255 };
  const label = { label: 'target' };
  const jump = { operation: 'jmp', target: 'target' };
  const filler = Array(63).fill(mov);
  const forward = assemble([jump, ...filler, label]);
  const backward = assemble([label, ...filler, jump]);
  assert.equal(decode(forward.memory, 0).target, 128);
  assert.equal(decode(backward.memory, 126).displacement, -128);
  assert.equal(decode(Uint8Array.of(0xEB, 0x7F), 0).displacement, 127);
  assert.throws(() => assemble([jump, mov, ...filler, label]), /rel8/);
  assert.throws(() => assemble([label, mov, ...filler, jump]), /rel8/);
  assert.throws(() => assemble([jump]), /未知标签/);
  assert.throws(() => assemble([{ ...mov, immediate: 256 }]), /超出 8 位/);
});

test('CPU uses only machine code and MOV leaves the arithmetic flags intact', () => {
  const cpu = createCpu([0xB0, 3, 4, 5]);
  cpu.step();
  cpu.step();
  assert.deepEqual(cpu.state, { ip: 4, al: 8, bl: 0, cf: 0, zf: 0 });
  assert.equal(cpu.step(), null);
  const flagCheck = createCpu([0xB0, 255, 4, 1, 0xB3, 10]);
  while (!flagCheck.finished) flagCheck.step();
  assert.equal(flagCheck.state.cf, 1);
  assert.equal(flagCheck.state.zf, 1);
});

test('unsigned ADD wraps, records the full result, and can be undone and replayed', () => {
  const cpu = run('addition', [250, 10]);
  const last = cpu.history.at(-1);
  assert.deepEqual(last.alu, { a: 250, b: 10, total: 260, result: 4 });
  assert.equal(last.overflow, true);
  assert.deepEqual(cpu.state, { ip: 4, al: 4, bl: 0, cf: 1, zf: 0 });
  cpu.undo();
  assert.deepEqual(cpu.state, last.before);
  assert.equal(cpu.history.length, 1);
  assert.deepEqual(cpu.step(), last);
  cpu.reset();
  assert.deepEqual(cpu.state, { ip: 0, al: 0, bl: 0, cf: 0, zf: 0 });
  assert.equal(cpu.history.length, 0);
});

test('CMP and JNE direct execution down exactly one branch', () => {
  const equal = run('condition', [5, 5]);
  const unequal = run('condition', [4, 5]);
  assert.deepEqual(equal.history.map(({ before }) => before.ip), [0, 2, 4, 6]);
  assert.deepEqual(unequal.history.map(({ before }) => before.ip), [0, 2, 8]);
  assert.deepEqual(equal.state, { ip: 10, al: 5, bl: 1, cf: 0, zf: 1 });
  assert.deepEqual(unequal.state, { ip: 10, al: 4, bl: 2, cf: 1, zf: 0 });
  assert.equal(run('condition', [255, 0]).state.cf, 0);
  unequal.reset();
  assert.equal(unequal.state.al, 4);
});

test('JB repeats the same byte addresses and the zero-count path uses JMP', () => {
  const loop = run('loop', [3, 2]);
  const additions = loop.history.filter(({ instruction }) => instruction.operation === 'add' && instruction.register === 'al');
  assert.deepEqual(additions.map(({ before, after }) => [before.ip, after.al]), [[4, 2], [4, 4], [4, 6]]);
  assert.equal(loop.state.bl, 3);
  const zero = run('loop', [0, 255]);
  assert.deepEqual(zero.history.map(({ instruction }) => instruction.operation), ['mov', 'mov', 'jmp']);
  assert.equal(zero.state.al, 0);
  assert.equal(zero.state.bl, 0);
  const max = run('loop', [20, 255]);
  assert.equal(max.state.al, 236);
  assert.equal(max.state.bl, 20);
  assert.equal(max.history.filter(({ overflow }) => overflow).length, 19);
});

test('invalid jumps and unsupported instructions do not mutate state', () => {
  for (const [bytes, error] of [[[0xEB, 0xFF], /边界/], [[0xEB, 1], /边界/], [[0xFF], /未实现/]]) {
    const cpu = createCpu(bytes);
    assert.throws(() => cpu.step(), error);
    assert.equal(cpu.state.ip, 0);
    assert.equal(cpu.history.length, 0);
  }
  const runaway = createCpu([0xEB, 0xFE]);
  for (let index = 0; index < executionLimit; index++) runaway.step();
  assert.throws(() => runaway.step(), /执行上限/);
});

test('input bounds reject decimals and enforce the separate loop-count limit', () => {
  assert.equal(parameterError('0', 255), '');
  assert.equal(parameterError('255', 255), '');
  assert.match(parameterError('256', 255), /8 位/);
  assert.match(parameterError('-1', 255), /8 位/);
  assert.match(parameterError('1.5', 255), /请输入整数/);
  assert.match(parameterError('', 255), /请输入整数/);
  assert.match(parameterError('21', 20), /0–20/);
});

test('two half adders form a full adder and ripple stages carry the actual sum', () => {
  for (let a = 0; a < 2; a++) {
    for (let b = 0; b < 2; b++) {
      for (let carryIn = 0; carryIn < 2; carryIn++) {
        const { sum, carry } = fullAdder(a, b, carryIn);
        assert.equal(sum + 2 * carry, a + b + carryIn);
      }
    }
  }
  const stages = rippleAdd(250, 10);
  assert.equal(stages.reduce((sum, stage, bit) => sum + (stage.sum << bit), 0), 4);
  assert.equal(stages.at(-1).carry, 1);
});

test('preparing an ADD for animation leaves IP, registers, flags and history unchanged until writeback', () => {
  const cpu = createCpu([0xB0, 250, 4, 10]);
  cpu.step();
  const before = cpu.state;
  const pending = cpu.prepareStep();
  assert.strictEqual(cpu.state, before);
  assert.equal(cpu.history.length, 1);
  const stages = rippleAdd(pending.alu.a, pending.alu.b);
  assert.equal(stages[0].carryIn, 0);
  assert.equal(stages[7].carry, pending.after.cf);
  for (let bit = 0; bit < stages.length; bit++) {
    const { a, b, carryIn, sum, carry } = stages[bit];
    assert.equal(sum + 2 * carry, a + b + carryIn);
    assert.equal(sum, (pending.after.al >> bit) & 1);
    if (bit > 0) assert.equal(carryIn, stages[bit - 1].carry);
  }
  assert.deepEqual(cpu.step(), pending);
  assert.equal(cpu.prepareStep(), null);
  cpu.undo();
  assert.strictEqual(cpu.state, before);
  assert.deepEqual(cpu.prepareStep(), pending);
});
