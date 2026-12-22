const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, '../assets/analytics.js'), 'utf8');
const production = 'https://hal0taso.github.io';
const id = 'G-TEST12345';
const key = 'analytics-consent-v1';

// ページごとに同意状態を分離し、外部スクリプトは取得せず挿入だけを記録する。
function page(choice, origin = production) {
  const scripts = [], cookies = [];
  const element = () => Object.assign(new EventTarget(), {
    hidden: true,
    click() { this.dispatchEvent(new Event('click')); },
    focus() {},
  });
  const yes = Object.assign(element(), { dataset: { choice: 'yes' } });
  const no = Object.assign(element(), { dataset: { choice: 'no' } });
  const settings = element();
  const panel = Object.assign(element(), {
    querySelector: () => no,
    querySelectorAll: () => [no, yes],
  });
  const document = {
    currentScript: { dataset: { origin: production, id } },
    querySelector: selector => ({ '.privacy-settings': settings, '.analytics-choice': panel })[selector],
    referrer: 'https://example.org/private?token=private',
    createElement: () => ({}),
    head: { append: tag => scripts.push(tag.src) },
    set cookie(value) { cookies.push(value); },
  };
  const location = {
    origin, pathname: '/posts/bark/', search: '?q=private', hash: '#private',
    reloaded: false,
    reload() { this.reloaded = true; },
  };
  const values = new Map(choice ? [[key, choice]] : []);
  const localStorage = {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
    removeItem: name => values.delete(name),
  };
  const window = new EventTarget();
  function otherTab(name, value) {
    const oldValue = localStorage.getItem(name);
    if (name === null) values.clear();
    else if (value === null) values.delete(name);
    else localStorage.setItem(name, value);
    window.dispatchEvent(Object.assign(new Event('storage'), {
      key: name, storageArea: localStorage, oldValue, newValue: value,
    }));
  }
  runInNewContext(script, { window, document, location, localStorage, URL });
  return { scripts, cookies, settings, panel, yes, no, location, window, localStorage, otherTab };
}

test('未選択と拒否では計測を始めない', () => {
  const p = page();
  assert.equal(p.panel.hidden, false);
  assert.equal(p.scripts.length, 0);
  p.no.click();
  assert.equal(p.localStorage.getItem(key), 'no');
  assert.equal(p.panel.hidden, true);
  assert.equal(p.scripts.length, 0);
  const returning = page('no');
  assert.equal(returning.panel.hidden, true);
  assert.equal(returning.scripts.length, 0);
});

test('許可後に一度だけ読み込み、広告を無効にしてURLのクエリや参照元パスを除く', () => {
  const p = page('no');
  p.settings.click();
  p.yes.click();
  p.settings.click();
  p.yes.click();
  assert.equal(p.localStorage.getItem(key), 'yes');
  assert.deepEqual(p.scripts, ['https://www.googletagmanager.com/gtag/js?id=' + id]);
  const [consent, , config] = p.window.dataLayer;
  assert.equal(consent[0], 'consent');
  assert.equal(consent[2].analytics_storage, 'granted');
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

test('ローカルプレビューでは許可済みでも計測しない', () => {
  const p = page('yes', 'http://127.0.0.1:8000');
  assert.equal(p.settings.hidden, true);
  assert.equal(p.panel.hidden, true);
  assert.equal(p.scripts.length, 0);
});

test('別タブで許可すると、未選択のページでも計測を一度だけ開始する', () => {
  const p = page();
  p.otherTab(key, 'yes');
  assert.equal(p.panel.hidden, true);
  p.window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  assert.equal(p.scripts.length, 1);
});

function storageError() { throw new Error('Storage unavailable'); }

test('許可を保存できない場合は計測しない', () => {
  const p = page();
  p.localStorage.setItem = storageError;
  p.yes.click();
  assert.equal(p.scripts.length, 0);
});

test('拒否の保存も以前の許可の削除もできない場合は計測を止めて再読込しない', () => {
  const p = page('yes');
  p.localStorage.setItem = p.localStorage.removeItem = storageError;
  p.settings.click();
  p.no.click();
  assert.equal(p.window['ga-disable-' + id], true);
  assert.equal(p.location.reloaded, false);
});

function restoreAfterRevoke(p) {
  p.localStorage.setItem(key, 'no');
  p.window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
}

for (const [label, revoke, expected] of [
  ['同じタブで拒否', p => { p.settings.click(); p.no.click(); }, 'no'],
  ['保存容量が足りない状態で拒否', p => { p.localStorage.setItem = storageError; p.no.click(); }, null],
  ['別タブで拒否', p => p.otherTab(key, 'no'), 'no'],
  ['別タブでストレージをクリア', p => p.otherTab(null, null), null],
  ['拒否後に履歴キャッシュから復元', restoreAfterRevoke, 'no'],
]) {
  test(label + 'すると、許可済みのページでも計測を停止する', () => {
    const p = page('yes');
    assert.equal(p.scripts.length, 1);
    p.otherTab('unrelated', 'no');
    assert.equal(p.location.reloaded, false);
    revoke(p);
    assert.equal(p.localStorage.getItem(key), expected);
    assert.equal(p.window['ga-disable-' + id], true);
    assert.equal(p.location.reloaded, true);
    assert.ok(p.cookies.some(cookie => cookie.startsWith('_ga=; Max-Age=0')));
    assert.ok(p.cookies.some(cookie => cookie.startsWith('_ga_TEST12345=; Max-Age=0')));
  });
}
