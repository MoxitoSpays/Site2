let genType = 'default';
let genDuration = '7';
let lastGeneratedKey = '';

document.querySelectorAll('.gen-type-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.gen-type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    genType = btn.dataset.type;
  });
});

document.querySelectorAll('.gen-duration-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.gen-duration-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    genDuration = btn.dataset.duration;
  });
});

document.getElementById('btn-generate-key')?.addEventListener('click', async () => {
  const result = await window.api.keys.create({
    type: genType,
    durationDays: genDuration,
    count: 1
  });

  if (!result.success) {
    showToast(result.error);
    return;
  }

  const key = result.keys[0].key;
  lastGeneratedKey = key;

  const output = document.getElementById('generated-key-output');
  const block = document.getElementById('generated-key-block');
  output.value = key;
  block.style.display = 'block';
  showToast('Ключ сгенерирован — скопируй и вставь в Аккаунт');
});

document.getElementById('btn-copy-generated-key')?.addEventListener('click', () => {
  if (!lastGeneratedKey) return;
  navigator.clipboard.writeText(lastGeneratedKey);
  showToast('Ключ скопирован!');
});
