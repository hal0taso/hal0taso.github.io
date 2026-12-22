const toc = document.querySelector('.toc');
if (toc) {
  const headings = [...document.querySelectorAll('article .prose > :is(h2,h3)[id]')];
  if (headings.length > 1) setupContents(toc, headings);
  setupCopyButtons();
}

function setupContents(toc, headings) {
  const nav = toc.querySelector('nav');
  const links = headings.map(heading => {
    const link = document.createElement('a');
    link.href = '#' + encodeURIComponent(heading.id);
    link.textContent = heading.textContent;
    if (heading.matches('h3')) link.className = 'subsection';
    nav.append(link);
    return link;
  });

  const jump = document.querySelector('.toc-jump');
  const sheet = document.querySelector('.toc-sheet');
  const actions = document.querySelector('.post-actions');
  const sheetNav = nav.cloneNode(true);
  sheet.append(sheetNav);
  const sectionIndex = () => headings.findLastIndex(heading => heading.getBoundingClientRect().top <= 72);
  jump.addEventListener('click', () => {
    const active = sheetNav.children[sectionIndex()];
    sheetNav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    active?.setAttribute('aria-current', 'location');
    sheet.showModal();
    active?.focus();
  });
  sheet.addEventListener('click', event => {
    if (event.target === sheet || event.target.closest('a,button')) sheet.close();
  });

  let current;
  const wide = window.matchMedia('(min-width: 640px)');
  function updateLayout() {
    if (sheet.open) sheet.close();
    toc.closest('article').classList.toggle('with-sidebar', wide.matches);
    toc.open = wide.matches;
    updateSection();
  }
  toc.hidden = false;
  updateLayout();
  wide.addEventListener('change', updateLayout);
  nav.addEventListener('click', event => {
    if (!wide.matches && event.target.closest('a')) toc.open = false;
  });

  function updateSection() {
    jump.hidden = wide.matches || !sheet.showModal ||
      toc.getBoundingClientRect().bottom > 0 || actions.getBoundingClientRect().top <= window.innerHeight;
    if (!toc.open) return;
    const link = links[sectionIndex()];
    if (current === link) return;
    current?.removeAttribute('aria-current');
    current = link;
    if (!link) return;
    link.setAttribute('aria-current', 'location');
    const item = link.getBoundingClientRect();
    const panel = nav.getBoundingClientRect();
    if (item.top < panel.top) nav.scrollTop += item.top - panel.top;
    if (item.bottom > panel.bottom) nav.scrollTop += item.bottom - panel.bottom;
  }
  toc.addEventListener('toggle', updateSection);
  window.addEventListener('scroll', updateSection, { passive: true });
  window.addEventListener('resize', updateSection);
}

async function copyText(value, button) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);

  // A local HTTP preview may not offer the Clipboard API.
  const field = document.createElement('textarea');
  field.value = value;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(field);
  try {
    field.select();
    if (!document.execCommand('copy')) throw new Error('Copy failed');
  } finally {
    field.remove();
    button.focus({ preventScroll: true });
  }
}

function setupCopyButtons() {
  const english = document.documentElement.lang === 'en';
  const notice = document.querySelector('.copy-notice');
  let timeout;

  function copyButton(icon, label, value) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg aria-hidden="true"><use href="#${icon}-icon"/></svg>`;
    button.addEventListener('click', async () => {
      try {
        await copyText(value, button);
        notice.textContent = english ? 'Copied' : 'コピーしました';
      } catch {
        notice.textContent = english ? 'Could not copy' : 'コピーできませんでした';
      }
      clearTimeout(timeout);
      timeout = setTimeout(() => { notice.textContent = ''; }, 1800);
    });
    return button;
  }

  const url = new URL(window.location.href);
  url.search = '';
  for (const heading of document.querySelectorAll('article .prose :is(h2,h3,h4,h5,h6)[id]')) {
    url.hash = encodeURIComponent(heading.id);
    heading.tabIndex = -1;
    heading.classList.add('linked-heading');
    heading.append(copyButton('link', english ? 'Copy link to section' : '見出しへのリンクをコピー', url.href));
  }
  for (const code of document.querySelectorAll('article .prose pre > code')) {
    const pre = code.parentElement;
    const box = document.createElement('div');
    box.className = 'code-box';
    pre.before(box);
    box.append(pre, copyButton('copy', english ? 'Copy code' : 'コードをコピー', code.textContent));
  }
}

if (window.renderMathInElement) {
  renderMathInElement(document.querySelector('.prose'), { throwOnError: false });
}

const topics = document.querySelector('.topics');
if (topics) {
  topics.hidden = false;
  const filters = topics.querySelectorAll('button');
  const articles = document.querySelectorAll('.cards article');
  for (const filter of filters) {
    filter.addEventListener('click', () => {
      const topic = filter.dataset.topic;
      for (const button of filters) button.setAttribute('aria-pressed', button === filter);
      for (const article of articles) article.hidden = topic && article.dataset.topic !== topic;
    });
  }
}

const searchButton = document.querySelector('.search-button');
const dialog = document.querySelector('.query').closest('dialog');
const input = dialog.querySelector('input');
const results = dialog.querySelectorAll('.results a');
const empty = dialog.querySelector('[role=status]');
const normalize = text => text.normalize('NFKC').toLowerCase();

if (dialog.showModal && results.length) {
  searchButton.hidden = false;
  searchButton.addEventListener('click', () => {
    dialog.showModal();
    input.select();
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  input.addEventListener('input', () => {
    const terms = normalize(input.value).trim().split(/\s+/);
    let found = false;
    for (const result of results) {
      const text = normalize(result.textContent + ' ' + result.dataset.summary);
      result.hidden = !terms.every(term => text.includes(term));
      if (!result.hidden) found = true;
    }
    empty.hidden = found;
  });
}
