// Events for the local pilot and optional analytics listeners. No network or browser storage.
(() => {
  const finder = document.currentScript.dataset.kind === 'finder';
  const emit = (step) => document.dispatchEvent(new CustomEvent('appgardn:demand', { detail: { step } }));
  document.addEventListener('appgardn:finder', ({ detail: { step } }) => {
    if (step === 'match' || step === 'no_match' || step === 'matched_click') emit('engaged');
    if (step === 'no_match') emit('empty');
    if (step === 'matched_click') emit('converted');
  });
  if (!finder) {
    const click = (e) => {
      if (e.type === 'auxclick' && e.button !== 1) return;
      if (e.target.closest('.card,.filters button')) emit('engaged');
      if (e.target.closest('a.cta')) {
        emit('engaged');
        emit('converted');
      }
    };
    document.addEventListener('click', click);
    document.addEventListener('auxclick', click);
    document.addEventListener('input', (e) => {
      if (e.target.matches('input[type=search]') && e.target.value.trim()) emit('engaged');
    });
  }
  emit('visit');
})();
