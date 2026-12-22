// Usage: node _tools/og.cjs _site
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = fs.realpathSync(process.argv[2] || '_site');
const mime = { svg: 'svg+xml', jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif', avif: 'avif' };

function asset(relative) {
  const file = fs.realpathSync(path.join(root, relative));
  const type = mime[path.extname(file).slice(1).toLowerCase()];
  if (!type || !file.startsWith(root + path.sep)) throw new Error('Invalid image: ' + relative);
  return 'data:image/' + type + ';base64,' + fs.readFileSync(file).toString('base64');
}

// Parse posts as inert documents. Only text and local image data enter the card.
function readPost(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const og = key => doc.querySelector('meta[property="og:' + key + '"]')?.content;
  if (og('type') !== 'article' || !og('image') || doc.querySelector('meta[name="robots"][content*="noindex"]')) return;
  const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
  return {
    url: og('url'), output: og('image'), site: og('site_name'), lang: doc.documentElement.lang,
    title: doc.querySelector('article h1').textContent.trim(),
    topic: doc.querySelector('article .meta span')?.textContent.trim(),
    date: data.datePublished.slice(0, 10).replaceAll('-', '.'),
    illustration: doc.querySelector('meta[property="og:image"]').dataset.art,
    image: data.image,
  };
}

async function render({ post, logo, image, kind }) {
  document.documentElement.lang = post.lang;
  document.body.className = kind;
  document.querySelector('.logo').src = logo;
  document.querySelector('.art').src = image;
  document.querySelector('.brand').textContent = post.site;
  document.querySelector('.topic').textContent = post.topic || '';
  document.querySelector('time').textContent = post.date;
  const title = document.querySelector('h1');
  title.replaceChildren();
  const words = new Intl.Segmenter(post.lang, { granularity: 'word' });
  for (const { segment } of words.segment(post.title)) {
    title.append(segment);
    if (/^[をのとがにはでやへも、]$/.test(segment)) title.append(document.createElement('wbr'));
  }
  await Promise.all([...document.images].map(img => img.decode()));
  await document.fonts.ready;
  for (let size = 72; size >= 24; size -= 2) {
    title.style.fontSize = size + 'px';
    title.style.overflowWrap = size <= 52 ? 'anywhere' : 'normal';
    if (title.scrollHeight <= 344 && title.scrollWidth <= title.clientWidth) return;
  }
  throw new Error('Title does not fit the share card: ' + post.title);
}

async function generate(browser) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
  await page.route('**/*', route => route.abort());
  await page.setContent(fs.readFileSync(path.join(__dirname, 'og.html'), 'utf8'));
  const logo = asset('assets/mark.svg');
  let count = 0;
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.name !== 'index.html' || !entry.isFile()) continue;
    const html = fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8');
    const post = await page.evaluate(readPost, html);
    if (!post) continue;

    const output = path.join(entry.parentPath, 'share.png');
    const url = new URL(post.output);
    if (url.href !== new URL('share.png', post.url).href ||
        decodeURIComponent(url.pathname) !== '/' + path.relative(root, output).split(path.sep).join('/')) {
      throw new Error('Unexpected og:image URL: ' + post.output);
    }
    const source = new URL(post.illustration || post.image || '/assets/images/shortest-path.svg', post.url);
    if (source.origin !== url.origin) throw new Error('Expected a local image: ' + source.href);
    const image = asset(decodeURIComponent(source.pathname));
    const kind = post.illustration || !post.image ? 'illustration' : image.startsWith('data:image/svg') ? 'figure' : 'photo';
    await page.evaluate(render, { post, logo, image, kind });
    await page.screenshot({ path: output, animations: 'disabled' });
    console.log('Generated ' + url.pathname);
    count++;
  }
  console.log('OG images: ' + count + ' (1200 × 630)');
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  try {
    await generate(browser);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
