// A release build may also be served locally. Never collect preview traffic.
(() => {
  const { id, origin } = document.currentScript.dataset;
  if (location.origin !== origin || !/^G-[A-Z0-9]+$/.test(id)) return;

  // Keep the original key so a refusal from the old banner still applies.
  const key = 'analytics-consent-v1';
  const settings = document.querySelector('.analytics-setting');
  const toggle = settings?.querySelector('input');
  const error = settings?.querySelector('[role="alert"]');
  let started = false;

  if (settings) {
    settings.hidden = false;
    toggle.addEventListener('change', () => {
      try {
        localStorage.setItem(key, toggle.checked ? 'yes' : 'no');
      } catch {
        // Display the actual stored choice if the new one could not be saved.
        sync();
        error.hidden = false;
        return;
      }
      sync();
    });
  }

  sync();
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) sync();
  });

  function sync() {
    let choice;
    try { choice = localStorage.getItem(key); } catch { /* Unreadable preferences disable analytics. */ }
    const enabled = choice === null || choice === 'yes';
    if (settings) {
      toggle.checked = enabled;
      toggle.disabled = choice === undefined;
      error.hidden = !toggle.disabled;
    }
    if (!enabled) {
      if (started) window['ga-disable-' + id] = true;
      if (choice === 'no') {
        for (const cookie of ['_ga', '_ga_' + id.slice(2)]) {
          document.cookie = cookie + '=; Max-Age=0; Path=/; Secure';
        }
      }
      if (started) location.reload();
      return;
    }
    // Readers can visit the privacy page and change preferences without loading GA.
    if (settings || started) return;
    started = true;
    start();
  }

  function start() {
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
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
