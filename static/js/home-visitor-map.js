(() => {
  const slot = document.currentScript;
  const origins = ['https://www.frankfcc.com', 'https://frankfcc.com'];
  if (!slot || !origins.includes(location.origin) || window.top !== window.self
      || !['/', '/index.html'].includes(location.pathname) || location.search || location.hash
      || navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1') return;

  // The public widget reads the complete URL and referrer. Only a direct visit
  // or reload of this same clean homepage should reach it.
  if (document.referrer && document.referrer !== location.href) return;
  if (window._wau?.length) return;

  window._wau = [['map', slot.dataset.widgetId, slot.dataset.mapSlot, '720', '360', 'night', 'cross-blue']];
  const fallback = slot.previousElementSibling;
  const observer = new MutationObserver(() => {
    if (slot.nextElementSibling) {
      fallback.remove();
      observer.disconnect();
    }
  });
  observer.observe(slot.parentElement, { childList: true });
  const sdk = document.createElement('script');
  sdk.src = 'https://waust.at/m.js';
  sdk.async = true;
  sdk.referrerPolicy = 'no-referrer';
  sdk.onerror = () => observer.disconnect();
  document.head.appendChild(sdk);
})();
