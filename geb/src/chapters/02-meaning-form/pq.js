const example = document.getElementById('pq-example');
const controls = [...example.querySelectorAll('select')];
const total = example.querySelector('output');
const symbolTotal = document.getElementById('pq-symbol-sum');
const addends = [2, 3];

function render() {
  for (const control of controls) {
    const value = addends[Number(control.dataset.pqAddend)];
    control.value = String(value);
    if (control.hasAttribute('data-pq-symbols')) control.style.setProperty('--digits', String(value));
  }
  const sum = addends[0] + addends[1];
  total.value = String(sum);
  symbolTotal.textContent = '-'.repeat(sum);
}

for (const control of controls) {
  const symbols = control.hasAttribute('data-pq-symbols');
  for (let value = 1; value <= 9; value++) {
    control.add(new Option(symbols ? '-'.repeat(value) : String(value), String(value)));
  }
  control.addEventListener('change', () => {
    addends[Number(control.dataset.pqAddend)] = Number(control.value);
    render();
  });
}
render();
