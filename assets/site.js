const toc = document.querySelector('.toc');
if (toc) {
  const headings = [...document.querySelectorAll('article .prose > :is(h2,h3)[id]')];
  if (headings.length > 1) setupContents(toc, headings);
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

  const wide = window.matchMedia('(min-width: 640px)');
  function updateLayout() {
    toc.closest('article').classList.toggle('with-sidebar', wide.matches);
    toc.open = wide.matches;
  }
  toc.hidden = false;
  updateLayout();
  wide.addEventListener('change', updateLayout);
  nav.addEventListener('click', event => {
    if (!wide.matches && event.target.closest('a')) toc.open = false;
  });

  let current;
  function updateSection() {
    if (!toc.open) return;
    const index = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= 72);
    const link = links[index];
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
const dialog = document.querySelector('dialog');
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
