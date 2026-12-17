(() => {
  const script = document.currentScript;
  if (!script || !script.dataset.visitPath || window.top !== window.self) return;
  if (!['https://www.frankfcc.com', 'https://frankfcc.com'].includes(location.origin)) return;
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
  if (!window.crypto?.randomUUID || !window.fetch) return;

  const canonical = new URL(script.dataset.visitPath, location.origin);
  const normalize = (path) => path.replace(/\/index\.html$/, '/').replace(/\/$/, '');
  if (canonical.origin !== location.origin || normalize(canonical.pathname) !== normalize(location.pathname)) return;

  // A restored page is a fresh visit even though its deferred scripts do not run again.
  const recordVisit = () => {
    fetch('https://frankfcc-visit-collector.frankfu322.chatgpt.site/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ path: canonical.pathname, event: crypto.randomUUID() }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => {});
  };
  recordVisit();
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) recordVisit();
  });
})();
