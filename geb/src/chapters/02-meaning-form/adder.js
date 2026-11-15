export function halfAdder(a, b) {
  return { sum: a ^ b, carry: a & b };
}

export function fullAdder(a, b, carryIn) {
  const first = halfAdder(a, b);
  const second = halfAdder(first.sum, carryIn);
  return { sum: second.sum, carry: first.carry | second.carry };
}

export function rippleAdd(a, b) {
  const stages = [];
  let carryIn = 0;
  for (let bit = 0; bit < 8; bit++) {
    const inputA = (a >> bit) & 1;
    const inputB = (b >> bit) & 1;
    const { sum, carry } = fullAdder(inputA, inputB, carryIn);
    stages.push({ a: inputA, b: inputB, carryIn, sum, carry });
    carryIn = carry;
  }
  return stages;
}
