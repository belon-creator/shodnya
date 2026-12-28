// Виправлення дат у data.js: node fix-dates.js [папка] [--domain=2026-11-10] [--max-per-day=6] [--future-per-week=3]
// 1) дати раніше за реєстрацію домену переносить у період життя сайту;
// 2) розподіляє статті так, щоб на один день припадало не більше --max-per-day;
// 3) надлишок ставить у майбутнє (по --future-per-week на тиждень): збірка не публікує статті з майбутньою датою.
// УВАГА: справжні дати публікації невідомі, тож це лише обґрунтоване впорядкування. Далі публікуйте 2–3 статті на тиждень із реальними датами.
const fs = require('fs'), vm = require('vm'), path = require('path');
const args = process.argv.slice(2);
const dir = args.find(a => !a.startsWith('--')) || '.';
const opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const DOMAIN = opt('domain', '2026-11-10'), MAX = +opt('max-per-day', 6), FUT = +opt('future-per-week', 3);
const today = new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const file = path.join(dir, 'data.js'), src = fs.readFileSync(file, 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(src + ';this.A=ARTICLES;', ctx);
let list = ctx.A.map((a, i) => ({ r: a.rubric, d: a.date < DOMAIN ? DOMAIN : a.date, t: a.title, l: a.lead, b: a.body, i }));
list.sort((x, y) => x.d.localeCompare(y.d) || x.i - y.i);
const before = {}; ctx.A.forEach(a => before[a.date] = (before[a.date] || 0) + 1);
let day = DOMAIN, used = 0, futureDays = 0;
for (const a of list) {
  const want = a.d > day ? a.d : day;
  if (want > day) { day = want; used = 0; }
  if (day <= today && used >= MAX) { day = addDays(day, 1); used = 0; }
  if (day > today) { // майбутні дати: по FUT на тиждень у пн/ср/пт
    if (futureDays === 0) { day = addDays(today, 1); }
    const slots = [1, 3, 5].slice(0, Math.min(3, FUT));
    while (!slots.includes(new Date(day + 'T12:00:00Z').getUTCDay())) day = addDays(day, 1);
    a.d = day; day = addDays(day, 1); futureDays++; continue;
  }
  a.d = day; used++;
}
fs.writeFileSync(file.replace(/\.js$/, '.before-dates.js'), src);
const header = src.slice(0, src.indexOf('const ARTICLES'));
list.sort((x, y) => y.d.localeCompare(x.d) || x.i - y.i);
fs.writeFileSync(file, header + 'const ARTICLES = [\n' + list.map(a => JSON.stringify([a.r, a.d, a.t, a.l, a.b])).join(',\n') +
  '\n].map((a, i, arr) => ({ id: arr.length - i, rubric: a[0], date: a[1], title: a[2], lead: a[3], body: a[4], views: 1000 - i }));\n');
const after = {}; list.forEach(a => after[a.d] = (after[a.d] || 0) + 1);
console.log(`Статей: ${list.length}. Найбільше за день було: ${Math.max(...Object.values(before))}, стало: ${Math.max(...Object.values(after))}. Відкладено на майбутнє: ${futureDays}.`);