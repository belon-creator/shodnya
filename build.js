// Генератор статичних сторінок: node build.js  ->  папка dist/
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('data.js', 'utf8') + ';this.SITE=SITE;this.RUBRICS=RUBRICS;this.ARTICLES=ARTICLES;', ctx);
const { SITE, RUBRICS, ARTICLES } = ctx;
const BASE = (SITE.url || '').replace(/\/$/, '');

const TR = {а:'a',б:'b',в:'v',г:'h',ґ:'g',д:'d',е:'e',є:'ie',ж:'zh',з:'z',и:'y',і:'i',ї:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ь:'',ю:'iu',я:'ia'};
const slugify = t => { let s = [...t.toLowerCase()].map(c => TR[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (s.length > 60) { s = s.slice(0, 60); s = s.slice(0, Math.max(s.lastIndexOf('-'), 20)); } return s; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const L = { timeZone: 'UTC' };
const dFull = d => new Date(d).toLocaleDateString('uk-UA', { ...L, day: 'numeric', month: 'long', year: 'numeric' });
const dMon = d => new Date(d + '-01').toLocaleDateString('uk-UA', { ...L, month: 'long', year: 'numeric' });
const dShort = d => new Date(d).toLocaleDateString('uk-UA', { ...L, day: 'numeric', month: 'short' });

// ===== Додаткові статті з папки articles/ (.md, .txt, .html, .js): потрапляють в архів, sitemap, пошук і рубрики =====
function loadExtra(dir) {
  if (!fs.existsSync(dir)) return [];
  const have = new Set(ARTICLES.map(a => String(a.title).toLowerCase().trim()));
  const out = []; let nextId = Math.max(0, ...ARTICLES.map(a => a.id)) + 1;
  const firstRubric = Object.keys(RUBRICS)[0];
  const iso = d => { d = String(d || '').trim(); let m = d.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = d.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  const text = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const add = (rubric, date, title, lead, body, src) => {
    title = String(title || '').trim();
    if (!title) return console.warn(`УВАГА: ${src}: немає заголовка, файл пропущено`);
    if (have.has(title.toLowerCase())) return console.log(`  ${src}: «${title}» уже є, пропущено`);
    rubric = String(rubric || '').trim().toLowerCase();
    if (!RUBRICS[rubric]) { console.warn(`УВАГА: ${src}: рубрика «${rubric}» невідома, використано «${firstRubric}»`); rubric = firstRubric; }
    have.add(title.toLowerCase());
    out.push({ id: nextId++, rubric, date: iso(date) || fs.statSync(src).mtime.toISOString().slice(0, 10), title, lead: lead || text(typeof body === 'string' ? body : '').slice(0, 200) || title, body, views: 1 });
  };
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f), ext = path.extname(f).toLowerCase();
    if (!['.js', '.md', '.txt', '.html', '.htm'].includes(ext)) continue;
    const t = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
    try {
      if (ext === '.js') {
        let code = t.replace(/^\s*\/\/.*$/gm, '').trim().replace(/,\s*$/, '');
        let arr = vm.runInNewContext('[' + code + ']');
        while (arr.length === 1 && Array.isArray(arr[0]) && Array.isArray(arr[0][0])) arr = arr[0];
        if (Array.isArray(arr[0]) && Array.isArray(arr[0][0])) arr = arr.flat();
        arr.forEach(a => add(a[0], a[1], a[2], a[3], a[4], p));
      } else if (ext === '.html' || ext === '.htm') {
        const meta = n => (t.match(new RegExp(`<meta[^>]+(?:name|property)=["']${n}["'][^>]*content=["']([^"']*)["']`, 'i')) || [])[1];
        const c = (t.match(/<!--([\s\S]*?)-->/) || [])[1] || '';
        const ck = k => (c.match(new RegExp(k + '\\s*:\\s*([^;\\n]+)', 'i')) || [])[1];
        const h1 = (t.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1];
        const ti = (t.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
        let body = (t.match(/<article[^>]*>([\s\S]*?)<\/article>/i) || t.match(/<body[^>]*>([\s\S]*?)<\/body>/i) || [null, t])[1];
        body = body.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, '').replace(/<h1[^>]*>[\s\S]*?<\/h1>/i, '').trim();
        const lead = meta('description') || text((body.match(/<p[^>]*>([\s\S]*?)<\/p>/i) || [])[1] || '').slice(0, 200);
        const rub = meta('rubric') || ck('rubric') || (f.match(/^([a-z]+)[-_]/i) || [])[1];
        const date = meta('article:published_time') || meta('date') || ck('date') || (t.match(/<time[^>]*datetime=["']([^"']+)/i) || [])[1];
        add(rub, date, text(h1 || ti || ''), lead, body, p);
      } else {
        const lines = t.replace(/\r/g, '').split('\n'); const fm = {}; let i = 0;
        const kv = l => l.match(/^(rubric|date|title|lead)\s*:\s*(.*)$/i);
        if (lines[0].trim() === '---') { i = 1; while (i < lines.length && lines[i].trim() !== '---') { const m = kv(lines[i]); if (m) fm[m[1].toLowerCase()] = m[2].trim(); i++; } i++; }
        else while (i < lines.length && kv(lines[i])) { const m = kv(lines[i]); fm[m[1].toLowerCase()] = m[2].trim(); i++; }
        const body = lines.slice(i);
        const hi = body.findIndex(l => /^#\s+/.test(l));
        if (!fm.title && hi >= 0) fm.title = body.splice(hi, 1)[0].replace(/^#\s+/, '').trim();
        const inl = s => esc(s).replace(/\[([^\]|]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
        let html = '', open = '';
        const close = () => { if (open) { html += `</${open}>\n`; open = ''; } };
        for (const raw of body) {
          const l = raw.trim(); let m;
          if (!l) { close(); continue; }
          if ((m = l.match(/^(#{2,3})\s+(.*)$/))) { close(); html += `<h${m[1].length}>${inl(m[2])}</h${m[1].length}>\n`; }
          else if ((m = l.match(/^[-*]\s+(.*)$/))) { if (open !== 'ul') { close(); html += '<ul>\n'; open = 'ul'; } html += `<li>${inl(m[1])}</li>\n`; }
          else if ((m = l.match(/^\d+[.)]\s+(.*)$/))) { if (open !== 'ol') { close(); html += '<ol>\n'; open = 'ol'; } html += `<li>${inl(m[1])}</li>\n`; }
          else { close(); html += `<p>${inl(l)}</p>\n`; }
        }
        close();
        add(fm.rubric || (f.match(/^([a-z]+)[-_]/i) || [])[1], fm.date, fm.title || path.basename(f, ext), fm.lead, html, p);
      }
    } catch (e) { console.warn(`УВАГА: ${p} не вдалося прочитати: ${e.message}`); }
  }
  if (out.length) console.log(`Додаткових статей із папки ${dir}/: ${out.length}`);
  return out;
}
const TODAY = new Date().toISOString().slice(0, 10);
const ALL_RAW = [...ARTICLES, ...loadExtra('articles')];
const ALL = ALL_RAW.filter(a => a.date <= TODAY);
if (ALL.length < ALL_RAW.length) console.log(`Відкладено до дати публікації: ${ALL_RAW.length - ALL.length}`);

const used = new Set();
const list = ALL.map(a => { let s = slugify(a.title) || 'article-' + a.id; if (used.has(s)) s += '-' + a.id; used.add(s); return { ...a, url: `${a.rubric}/${s}.html` }; })
  .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
const months = [...new Set(list.map(a => a.date.slice(0, 7)))];

const out = (file, html) => { const f = path.join('dist', file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
const item = (a, r) => `<div class="item ${a.rubric}"><div><div class="meta"><a href="${r}${a.rubric}/">${RUBRICS[a.rubric]}</a> · <time datetime="${a.date}">${dFull(a.date)}</time></div>
<h2><a href="${r}${a.url}">${esc(a.title)}</a></h2><p>${esc(a.lead)}</p></div></div>`;
const stream = (rows, r) => { let last = '', h = ''; rows.forEach(a => { if (a.date !== last) { h += `<div class="day">${dFull(a.date)}</div>`; last = a.date; } h += item(a, r); }); return h; };

const sidebar = r => `<aside><section><h3>Популярне</h3><ol>${[...list].sort((a, b) => b.views - a.views).slice(0, 5).map(a => `<li><a href="${r}${a.url}">${esc(a.title)}</a></li>`).join('')}</ol></section>
<section><h3>Архів за місяцями</h3><ul>${months.map(m => `<li><a href="${r}archive.html#${m}">${dMon(m)}</a> <span class="n">(${list.filter(a => a.date.startsWith(m)).length})</span></li>`).join('')}</ul></section></aside>`;

const STRIP = `<div class="strip"><div class="wrap"><button class="chip" id="wx" type="button" title="Натисніть, щоб визначити ваше місто">Погода…</button><span class="chip" id="usd"></span><span class="chip" id="eur"></span></div></div>`;

const GTM = (SITE.gtm || '').trim(); // ID контейнера задається лише в data.js: SITE.gtm = 'GTM-XXXX'; порожньо — тег не додається
const gtmHead = GTM ? `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM}');</script>` : '';
const gtmBody = GTM ? `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${GTM}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>` : '';
// Google Analytics 4 напряму (без GTM): SITE.ga = 'G-XXXXXXXXXX'
const GA = (SITE.ga || '').trim();
const gaHead = GA ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA}');</script>` : '';
if (GA && GTM) console.warn('УВАГА: задано і SITE.ga, і SITE.gtm. Якщо GA4 також підключено всередині GTM, перегляди рахуватимуться двічі: залиште щось одне.');

const EMAIL = SITE.email || 'admin@shodnya.in.ua';
const AUTHOR = SITE.author || `Редакція «${SITE.name}»`;
const footer = r => `<footer class="site-footer"><div class="wrap foot">
<div class="fcol"><b>${esc(SITE.name)}</b><p>${esc(SITE.tagline)}.</p><p>Співпраця — <a href="mailto:${EMAIL}">${EMAIL}</a></p></div>
<div class="fcol"><b>Рубрики</b>${Object.entries(RUBRICS).map(([k, v]) => `<a href="${r}${k}/">${esc(v)}</a>`).join('')}</div>
<div class="fcol"><b>Про сайт</b><a href="${r}about.html">Про нас</a><a href="${r}contacts.html">Контакти</a><a href="${r}editorial.html">Редакційна політика</a><a href="${r}advertising.html">Реклама та співпраця</a><a href="${r}privacy.html">Конфіденційність</a><a href="${r}archive.html">Архів</a></div>
<div class="copy">© ${new Date().getFullYear()} ${esc(SITE.name)}. Усі права захищено. Матеріали мають інформаційний характер і не є професійною консультацією. Використання матеріалів — за згодою редакції та з посиланням на джерело.</div>
</div></footer>`;
const seoTitle = t => { t = String(t); if (t.length <= 60) return t; t = t.replace(new RegExp(`\\s[—-]\\s${SITE.name}$`), ''); if (t.length <= 60) return t; const cut = t.slice(0, 58); return cut.slice(0, cut.lastIndexOf(' ') > 30 ? cut.lastIndexOf(' ') : 58).replace(/[\s,:;—-]+$/, '') + '…'; };
const clampDesc = d => { d = String(d).replace(/\s+/g, ' ').trim(); if (d.length <= 160) return d; const cut = d.slice(0, 157); return cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,:;—-]+$/, '') + '…'; };
function page({ title, desc, file, r = '', cur = '', main, type = 'website', ld = '', home = false, scripts = '' }) {
  const nav = [['Стрічка', r || './', 'home'], ...Object.entries(RUBRICS).map(([k, v]) => [v, `${r}${k}/`, k]), ['Архів', `${r}archive.html`, 'archive']]
    .map(([t, h, k]) => `<a href="${h}"${k === cur ? ' class="on"' : ''}>${t}</a>`).join('');
  out(file, `<!doctype html>
<html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="max-image-preview:large">
${gtmHead}${gaHead}
<title>${esc(seoTitle(title))}</title><meta name="description" content="${esc(clampDesc(desc))}">
<meta property="og:type" content="${type === 'article' ? 'article' : 'website'}"><meta property="og:title" content="${esc(seoTitle(title))}"><meta property="og:description" content="${esc(clampDesc(desc))}"><meta property="og:site_name" content="${esc(SITE.name)}"><meta property="og:locale" content="uk_UA">${BASE ? `<meta property="og:url" content="${BASE}/${file.replace(/index\.html$/, '')}">` : ''}<meta name="twitter:card" content="summary">
${ld.includes('ld+json') ? '' : `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', name: seoTitle(title), description: clampDesc(desc), inLanguage: 'uk', url: BASE ? `${BASE}/${file.replace(/index\.html$/, '')}` : undefined, isPartOf: { '@type': 'WebSite', name: SITE.name, url: BASE || undefined } })}</script>`}
${BASE ? `<link rel="canonical" href="${BASE}/${file.replace(/index\.html$/, '')}">` : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="${type}"><meta property="og:locale" content="uk_UA">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;600;700&family=Source+Serif+4:wght@600;700;800&display=swap&subset=cyrillic" rel="stylesheet">
<link rel="icon" href="${r}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${r}style.css">${ld}</head><body>${gtmBody}
<header><div class="wrap"><a class="logo" href="${r || './'}">${esc(SITE.name)}<i></i></a><nav aria-label="Рубрики">${nav}</nav><form class="search" action="${r}search.html" role="search"><input name="q" type="search" placeholder="Пошук" aria-label="Пошук по сайту"></form></div></header>${home ? STRIP : ''}
<main class="wrap"><div>${main}</div>${sidebar(r)}</main>
${footer(r)}${home ? '<script src="widgets.js"></script>' : ''}${scripts}</body></html>`);
}

const PER_PAGE = 15;
function paged({ rows, base, title, desc, h1, cur, home = false }) {
  const total = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  for (let n = 1; n <= total; n++) {
    const file = (n === 1 ? base : `${base}page/${n}/`) + 'index.html';
    const r = '../'.repeat(file.split('/').length - 1);
    const href = k => (k === 1 ? r + base : `${r}${base}page/${k}/`) || './';
    const pl = []; { const set = new Set([n]); for (let i = 1; i <= Math.min(10, total); i++) set.add(i); for (let i = Math.max(1, total - 4); i <= total; i++) set.add(i); let prev = 0; for (const p of [...set].sort((x, y) => x - y)) { if (p - prev > 1) pl.push(0); pl.push(p); prev = p; } }
    const nums = pl.map(p => p === 0 ? '<span class="gap">…</span>' : p === n ? `<span aria-current="page">${n}</span>` : `<a href="${href(p)}">${p}</a>`).join('');
    const pager = total > 1 ? `<nav class="pager" aria-label="Сторінки">${n > 1 ? `<a href="${href(n - 1)}" rel="prev">← Новіші</a>` : ''}${nums}${n < total ? `<a href="${href(n + 1)}" rel="next">Старіші →</a>` : ''}</nav>` : '';
    const body = rows.length ? stream(rows.slice((n - 1) * PER_PAGE, n * PER_PAGE), r) : '<p class="empty">У цій рубриці поки немає матеріалів.</p>';
    page({ title: n > 1 ? `${title} — сторінка ${n}` : title, desc: n > 1 ? `${desc} Сторінка ${n} з ${total}.` : desc, file, r, cur, home: home && n === 1, main: `<h1>${h1}</h1>${body}${pager}` });
  }
}

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist');
fs.copyFileSync('style.css', 'dist/style.css');
fs.copyFileSync('widgets.src.js', 'dist/widgets.js');
fs.writeFileSync('dist/favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#ffd23f"/></svg>');

paged({ rows: list, base: '', title: `${SITE.name} — ${SITE.tagline}`, desc: SITE.tagline, h1: 'Останні матеріали', cur: 'home', home: true });
page({ title: `Архів — ${SITE.name}`, desc: `Усі матеріали сайту ${SITE.name} за місяцями.`, file: 'archive.html', cur: 'archive',
  main: `<div class="arch"><h1>Архів матеріалів</h1>${months.map(m => `<h2 id="${m}">${dMon(m)}</h2><ul>${list.filter(a => a.date.startsWith(m)).map(a => `<li><time datetime="${a.date}">${dShort(a.date)}</time><a href="${a.url}">${esc(a.title)}</a></li>`).join('')}</ul>`).join('')}</div>` });

for (const [k, v] of Object.entries(RUBRICS)) {
  paged({ rows: list.filter(a => a.rubric === k), base: `${k}/`, title: `${v} — ${SITE.name}`, desc: `${v}: усі матеріали рубрики на ${SITE.name}.`, h1: v, cur: k });
}

const searchIdx = [];
for (const a of list) {
  const body = typeof a.body === 'string' ? a.body : a.body.map(p => p.trim().startsWith('<') ? p : p.startsWith('```') ? `<pre><code>${esc(p.replace(/^```\w*\n?|\n?```$/g, ''))}</code></pre>` : p.startsWith('## ') ? `<h2>${esc(p.slice(3))}</h2>` : `<p>${esc(p)}</p>`).join('\n');
  const rel = list.filter(x => x.rubric === a.rubric && x.id !== a.id).slice(0, 3);
  const bodyL = body.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, key, text) => {
    const k = key.trim().toLowerCase();
    const hits = list.filter(x => x.id !== a.id && x.title.toLowerCase().includes(k));
    if (hits.length !== 1) { console.warn(`УВАГА: у статті «${a.title}» посилання [[${key}]] ${hits.length ? 'підходить до кількох статей' : 'не знайдено'}`); return text || key; }
    return `<a href="../${hits[0].url}">${text || hits[0].title}</a>`;
  });
  searchIdx.push({ t: a.title, l: a.lead, u: a.url, k: a.rubric, n: RUBRICS[a.rubric], d: dFull(a.date),
    x: bodyL.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').toLowerCase().slice(0, 4000) });
  const ld = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': a.rubric === 'news' ? 'NewsArticle' : 'Article', author: { '@type': 'Organization', name: AUTHOR, url: BASE ? `${BASE}/about.html` : 'about.html' }, publisher: { '@type': 'Organization', name: SITE.name, url: BASE || undefined, logo: BASE ? { '@type': 'ImageObject', url: `${BASE}/favicon.svg` } : undefined }, dateModified: a.date, headline: a.title, description: a.lead, datePublished: a.date, inLanguage: 'uk', mainEntityOfPage: BASE ? `${BASE}/${a.url}` : undefined, publisher: { '@type': 'Organization', name: SITE.name } }).replace(/</g, '\\u003c')}</script>`;
  page({ title: `${a.title} — ${SITE.name}`, desc: a.lead, file: a.url, r: '../', cur: a.rubric, type: 'article', ld,
    main: `<article class="full ${a.rubric}"><div class="crumbs"><a href="../">Стрічка</a> / <a href="../${a.rubric}/">${RUBRICS[a.rubric]}</a></div>
<h1>${esc(a.title)}</h1><div class="meta"><time datetime="${a.date}">${dFull(a.date)}</time></div>
<p class="lead">${esc(a.lead)}</p>
<p class="byline">Автор: <a href="../about.html" rel="author">${esc(AUTHOR)}</a> · <time datetime="${a.date}">${dFull(a.date)}</time></p>${bodyL}</article>${rel.length ? `<h2 style="margin-top:40px">Читайте також</h2>${rel.map(x => item(x, '../')).join('')}` : ''}` });
}

fs.writeFileSync('dist/search-index.js', 'window.SEARCH=' + JSON.stringify(searchIdx) + ';');
fs.copyFileSync('search.src.js', 'dist/search.js');
page({ title: `Пошук — ${SITE.name}`, desc: `Пошук по сайту ${SITE.name}.`, file: 'search.html',
  ld: '<meta name="robots" content="noindex,follow">',
  main: '<h1 id="sq">Пошук по сайту</h1><div id="results"></div>',
  scripts: '<script src="search-index.js"></script><script src="search.js"></script>' });
const wrapP = t => t.split('\n\n').map(p => p.startsWith('- ') ? `<ul>${p.split('\n').map(l => `<li>${l.slice(2)}</li>`).join('')}</ul>` : p.startsWith('## ') ? `<h2>${p.slice(3)}</h2>` : `<p>${p}</p>`).join('\n');
const STATIC = [
  ['about.html', 'Про нас', `## Хто ми\n\n«${esc(SITE.name)}» — інформаційний сайт: новини, фінанси, авто, технології та практичні поради для дому й сім'ї. Ми пишемо коротко, зрозуміло й по суті.\n\n## Як ми працюємо\n\nМатеріали готує редакція. Ми перевіряємо факти за відкритими джерелами, вказуємо дати публікації та виправляємо помилки, коли про них повідомляють. Порадні матеріали мають загальний характер і не замінюють консультації лікаря, юриста чи фінансового фахівця.\n\n## Співпраця\n\nСпівпраця — <a href="mailto:${EMAIL}">${EMAIL}</a>`],
  ['contacts.html', 'Контакти', `## Зв'яжіться з нами\n\nСпівпраця — <a href="mailto:${EMAIL}">${EMAIL}</a>\n\nНа цю адресу також можна надсилати зауваження до матеріалів, повідомлення про помилки та запити правовласників. Ми відповідаємо в робочі дні.`],
  ['editorial.html', 'Редакційна політика', `## Принципи\n\n- точність: спираємося на перевірені джерела та вказуємо дату публікації;\n- чесність: не видаємо рекламу за редакційний матеріал;\n- виправлення: помилки виправляємо та за потреби позначаємо зміни;\n- повага до авторських прав: не копіюємо чужі тексти, посилаємося на першоджерела.\n\n## Підготовка матеріалів\n\nТексти можуть готуватися із застосуванням допоміжних інструментів, зокрема автоматизованих, і проходять редакційну перевірку. Відповідальність за публікацію несе редакція.\n\n## Виправлення\n\nПро помилки пишіть на <a href="mailto:${EMAIL}">${EMAIL}</a>.`],
  ['advertising.html', 'Реклама та співпраця', `## Реклама\n\nРекламні та партнерські матеріали маркуються. Посилання в них, за умови комерційної угоди, позначаються атрибутом rel="sponsored".\n\n## Пропозиції\n\nСпівпраця — <a href="mailto:${EMAIL}">${EMAIL}</a>`],
  ['privacy.html', 'Політика конфіденційності', `## Які дані ми збираємо\n\nСайт може використовувати файли cookie та інструменти веб-аналітики (наприклад, Google Analytics), щоб розуміти, як відвідувачі користуються ресурсом. Ми не збираємо персональні дані, які ви не надаєте самі.\n\n## Ваші права\n\nВи можете вимкнути cookie в налаштуваннях браузера. З питань щодо даних пишіть на <a href="mailto:${EMAIL}">${EMAIL}</a>.`],
];
for (const [file, title, text] of STATIC) page({ title: `${title} — ${SITE.name}`, desc: `${title} — ${SITE.name}.`, file, main: `<h1>${title}</h1>${wrapP(text)}` });
const NEWS_DAYS = Number(process.env.NEWS_DAYS || 2);
const urls = ['', 'archive.html', ...STATIC.map(s => s[0]), ...Object.keys(RUBRICS).map(k => `${k}/`), ...list.map(a => a.url)];
out('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => { const a = list.find(x => x.url === u); return `<url><loc>${BASE}/${u}</loc>${a ? `<lastmod>${a.date}</lastmod>` : ''}</url>`; }).join('\n')}\n</urlset>\n`);
out('robots.txt', `User-agent: *\nAllow: /\n${BASE ? `Sitemap: ${BASE}/sitemap.xml\nSitemap: ${BASE}/news-sitemap.xml\n` : ''}`);
const newsFrom = new Date(Date.now() - NEWS_DAYS * 864e5).toISOString().slice(0, 10);
out('news-sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${list.filter(a => a.rubric === 'news' && a.date >= newsFrom).map(a => `<url><loc>${BASE}/${a.url}</loc><news:news><news:publication><news:name>${esc(SITE.name)}</news:name><news:language>uk</news:language></news:publication><news:publication_date>${a.date}</news:publication_date><news:title>${esc(a.title)}</news:title></news:news></url>`).join('\n')}\n</urlset>\n`);
const REDIR = fs.existsSync('redirects.txt') ? fs.readFileSync('redirects.txt', 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => { const [o, n] = l.split(/\s+/); const p = u => u.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, ''); return `RewriteRule ^${p(o).replace(/[.]/g, '\\.')}$ /${p(n)} [R=301,L]\n`; }).join('') : '';
out('.htaccess', `RewriteEngine On
RewriteCond %{THE_REQUEST} \\s/(.*/)?index\\.html[\\s?] [NC]
RewriteRule ^(.*/)?index\\.html$ /$1 [R=301,L]
${REDIR}`);
console.log(`Готово: ${list.length} статей у папці dist/`);
if (!BASE || BASE.includes('your-domain')) console.warn('УВАГА: вкажіть справжню адресу сайту в SITE.url у data.js і запустіть build.js ще раз.');