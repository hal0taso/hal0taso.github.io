// The release build can also be served locally. Never collect preview traffic.
(() => {
  const { id, origin } = document.currentScript.dataset;
  if (location.origin !== origin || !/^G-[A-Z0-9]+$/.test(id)) return;

  const key = 'analytics-consent-v1';
  const settings = document.querySelector('.privacy-settings');
  const panel = document.querySelector('.analytics-choice');
  let consent;
  try { applyConsent(localStorage.getItem(key)); } catch { return; }
  settings.hidden = false;
  settings.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) panel.querySelector('button').focus({ preventScroll: true });
  });
  for (const button of panel.querySelectorAll('button')) {
    button.addEventListener('click', () => {
      const choice = button.dataset.choice;
      try { localStorage.setItem(key, choice); } catch {
        if (choice === 'yes') return;
        // A full store can reject writes. Remove the old grant if possible.
        try { localStorage.removeItem(key); } catch {
          // Never reload into a stale grant if even removal is blocked.
          panel.hidden = true;
          if (consent === 'yes') stop();
          return;
        }
      }
      if (choice === 'yes' && window['ga-disable-' + id]) return location.reload();
      applyConsent(choice);
    });
  }

  // Keep other tabs and pages restored from the back/forward cache in sync.
  window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) {
      applyConsent(localStorage.getItem(key));
    }
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) applyConsent(localStorage.getItem(key));
  });

  function applyConsent(choice) {
    panel.hidden = choice === 'yes' || choice === 'no';
    const wasEnabled = consent === 'yes';
    consent = choice;
    if (wasEnabled === (choice === 'yes')) return;
    if (choice === 'yes') return start();
    stop();
    location.reload();
  }

  function stop() {
    window['ga-disable-' + id] = true;
    for (const cookie of ['_ga', '_ga_' + id.slice(2)]) {
      document.cookie = cookie + '=; Max-Age=0; Path=/; Secure';
    }
  }

  function start() {
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    gtag('js', new Date());
    gtag('config', id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: 'none',
      page_location: location.origin + location.pathname,
      page_referrer: document.referrer ? new URL(document.referrer).origin : ''
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }
})();
