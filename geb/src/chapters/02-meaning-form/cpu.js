import { decode, hex } from './x86.js';

export const executionLimit = 128;

export function createCpu(bytes, { al = 0, bl = 0 } = {}) {
  const memory = new Uint8Array(bytes);
  const initial = { ip: 0, al, bl, zf: 0, cf: 0 };
  const history = [];
  let state = initial;

  function checkTarget(target) {
    // This workbench uses a contiguous sequence and allows exactly one exit address.
    if (target === memory.length) return;
    if (target >= 0 && target < memory.length) {
      let address = 0;
      while (address < target) address = decode(memory, address).next;
      if (address === target) return;
    }
    throw new Error(`跳转目标 ${target < 0 ? target : hex(target)} 不是有效指令边界`);
  }

  function prepareStep() {
    if (state.ip === memory.length) return null;
    if (history.length >= executionLimit) throw new Error(`已达到 ${executionLimit} 步执行上限`);
    const instruction = decode(memory, state.ip);
    const { operation, register, immediate, target, next } = instruction;
    const after = { ...state, ip: next };
    const trace = { instruction, before: state, after };

    if (operation === 'mov') {
      after[register] = immediate;
    } else if (operation === 'add' || operation === 'cmp') {
      const a = state[register];
      const total = operation === 'add' ? a + immediate : a - immediate;
      const result = total & 255;
      after.zf = Number(result === 0);
      after.cf = Number(total < 0 || total > 255);
      trace.alu = { a, b: immediate, total, result };
      if (operation === 'add') {
        after[register] = result;
        trace.overflow = after.cf === 1;
      }
    } else {
      const flag = { jne: 'zf', jb: 'cf' }[operation];
      const taken = operation === 'jmp' || (operation === 'jne' ? state.zf === 0 : state.cf === 1);
      trace.branch = { flag, taken };
      if (taken) {
        checkTarget(target);
        after.ip = target;
      }
    }

    return trace;
  }

  return {
    history,
    get state() { return state; },
    get finished() { return state.ip === memory.length; },
    prepareStep,
    step() {
      const trace = prepareStep();
      if (trace) {
        history.push(trace);
        state = trace.after;
      }
      return trace;
    },
    undo() {
      const trace = history.pop();
      if (trace) state = trace.before;
    },
    reset() {
      history.length = 0;
      state = initial;
    },
  };
}
