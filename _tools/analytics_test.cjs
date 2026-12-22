const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, '../assets/analytics.js'), 'utf8');
const production = 'https://hal0taso.github.io';
const id = 'G-TEST12345';
const key = 'analytics-consent-v1';

function storageError() { throw new Error('Storage unavailable'); }

// 外部スクリプトは取得せず、ページごとに挿入と Cookie の削除を記録する。
function page({ choice, origin = production, policy = false, blocked = false } = {}) {
  const scripts = [], cookies = [];
  const toggle = new EventTarget();
  const error = { hidden: true };
  const settings = {
    hidden: true,
    querySelector: selector => selector === 'input' ? toggle : error,
  };
  const document = {
    currentScript: { dataset: { origin: production, id } },
    querySelector: selector => policy && selector === '.analytics-setting' ? settings : null,
    referrer: 'https://example.org/private?token=private',
    createElement: () => ({}),
    head: { append: tag => scripts.push(tag.src) },
    set cookie(value) { cookies.push(value); },
  };
  const location = {
    origin, pathname: policy ? '/privacy/' : '/posts/bark/', search: '?q=private', hash: '#private',
    reloaded: false,
    reload() { this.reloaded = true; },
  };
  const values = new Map(choice ? [[key, choice]] : []);
  const localStorage = {
    getItem: blocked ? storageError : name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
  };
  const window = new EventTarget();
  function otherTab(name, value) {
    if (name === null) values.clear();
    else if (value === null) values.delete(name);
    else localStorage.setItem(name, value);
    window.dispatchEvent(Object.assign(new Event('storage'), {
      key: name, storageArea: localStorage, newValue: value,
    }));
  }
  function change(checked) {
    toggle.checked = checked;
    toggle.dispatchEvent(new Event('change'));
  }
  function restore() {
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  }
  runInNewContext(script, { window, document, location, localStorage, URL });
  return { scripts, cookies, settings, toggle, error, location, window, localStorage, otherTab, change, restore };
}

test('初回は選択を保存せずに計測し、広告を無効にし、URLと参照元を絞る', () => {
  const p = page();
  p.restore();
  assert.deepEqual(p.scripts, ['https://www.googletagmanager.com/gtag/js?id=' + id]);
  assert.equal(p.localStorage.getItem(key), null);
  const [consent, , config] = p.window.dataLayer;
  assert.equal(consent[0], 'consent');
  assert.equal(consent[2].analytics_storage, undefined);
  for (const option of ['ad_storage', 'ad_user_data', 'ad_personalization']) {
    assert.equal(consent[2][option], 'denied');
  }
  assert.equal(config[0], 'config');
  assert.equal(config[1], id);
  assert.equal(config[2].allow_google_signals, false);
  assert.equal(config[2].allow_ad_personalization_signals, false);
  assert.equal(config[2].page_location, production + '/posts/bark/');
  assert.equal(config[2].page_referrer, 'https://example.org');
});

test('旧バナーでの選択を引き継ぎ、不明な値では計測しない', () => {
  assert.equal(page({ choice: 'yes' }).scripts.length, 1);
  assert.equal(page({ choice: 'no' }).scripts.length, 0);
  assert.equal(page({ choice: 'other' }).scripts.length, 0);
  assert.equal(page({ policy: true, choice: 'no' }).toggle.checked, false);
});

test('ポリシーのページでは計測せず、停止時は Cookie を削除し、再開も保存する', () => {
  const p = page({ policy: true });
  assert.equal(p.settings.hidden, false);
  assert.equal(p.toggle.checked, true);
  p.change(false);
  assert.equal(p.localStorage.getItem(key), 'no');
  assert.equal(p.toggle.checked, false);
  for (const cookie of ['_ga', '_ga_TEST12345']) {
    assert.ok(p.cookies.some(value => value.startsWith(cookie + '=; Max-Age=0')));
  }
  p.change(true);
  assert.equal(p.localStorage.getItem(key), 'yes');
  assert.equal(p.toggle.checked, true);
  assert.equal(p.scripts.length, 0);
  assert.equal(p.location.reloaded, false);
});

test('ローカルプレビューでは設定を表示せず、計測しない', () => {
  const origin = 'http://127.0.0.1:8000';
  assert.equal(page({ origin, choice: 'yes' }).scripts.length, 0);
  assert.equal(page({ origin, policy: true }).settings.hidden, true);
});

test('保存状態を読み取れないときは計測せず、設定画面でエラーを表示する', () => {
  assert.equal(page({ blocked: true }).scripts.length, 0);
  const p = page({ policy: true, blocked: true });
  assert.equal(p.toggle.disabled, true);
  assert.equal(p.error.hidden, false);
});

test('書き込み失敗時は保存済みの状態を表示し、設定を削除しない', () => {
  for (const choice of ['yes', 'no']) {
    const p = page({ policy: true, choice });
    p.localStorage.setItem = storageError;
    p.change(choice !== 'yes');
    assert.equal(p.localStorage.getItem(key), choice);
    assert.equal(p.toggle.checked, choice === 'yes');
    assert.equal(p.error.hidden, false);
    assert.equal(p.scripts.length, 0);
  }
});

test('一度停止しても、設定を戻したときだけ計測を再開する', () => {
  const p = page({ choice: 'no' });
  p.otherTab('unrelated', 'yes');
  assert.equal(p.scripts.length, 0);
  p.otherTab(key, 'yes');
  p.restore();
  assert.equal(p.scripts.length, 1);
  const policy = page({ policy: true, choice: 'no' });
  policy.otherTab(null, null);
  assert.equal(policy.toggle.checked, true);
  assert.equal(policy.scripts.length, 0);
});

for (const [label, revoke] of [
  ['別タブ', p => p.otherTab(key, 'no')],
  ['履歴キャッシュから復元したページ', p => {
    p.localStorage.setItem(key, 'no');
    p.restore();
  }],
]) {
  test('停止の設定を' + label + 'にも反映する', () => {
    const p = page();
    assert.equal(p.scripts.length, 1);
    revoke(p);
    assert.equal(p.window['ga-disable-' + id], true);
    assert.equal(p.location.reloaded, true);
    assert.equal(p.scripts.length, 1);
  });
}
