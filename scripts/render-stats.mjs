/* Рендерит анимированные SVG-карточки статистики из данных GitHub API.
   Запуск: node scripts/render-stats.mjs (вручную или из workflow stats.yml) */
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SANS = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Cascadia Code', 'JetBrains Mono', Consolas, monospace";
const USER = 'k-eer';
const NL = String.fromCharCode(10);

const TOKEN = process.env.GITHUB_TOKEN || '';
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'github-actions[bot]',
  'X-GitHub-Api-Version': '2022-11-28'
};
if (TOKEN) headers.Authorization = 'Bearer ' + TOKEN;

async function getJson(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(url + ' -> HTTP ' + res.status);
  return res.json();
}

async function loadLanguages() {
  const repos = await getJson('https://api.github.com/users/' + USER + '/repos?per_page=100&sort=updated');
  const totals = {};
  for (const repo of repos) {
    try {
      const langs = await getJson('https://api.github.com/repos/' + USER + '/' + repo.name + '/languages');
      for (const [name, bytes] of Object.entries(langs || {})) totals[name] = (totals[name] || 0) + bytes;
    } catch (err) {
      console.warn('skip ' + repo.name + ': ' + err.message);
    }
  }
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  const rows = Object.entries(totals)
    .map(([lang, bytes]) => ({ lang, bytes, pct: Math.round((bytes * 1000) / sum) / 10 }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 5);
  const stars = repos.reduce((a, r) => a + (r.stargazers_count || 0), 0);
  const followers = await getJson('https://api.github.com/users/' + USER).then((u) => u.followers).catch(() => 0);
  return { repos: repos.length, stars, followers, rows, totalBytes: sum };
}

const PALETTE = {
  HTML: '#fb923c', TypeScript: '#60a5fa', JavaScript: '#facc15', Python: '#facc15',
  CSS: '#38bdf8', Vue: '#41b883', Java: '#f89820', Go: '#00add8', Rust: '#dea584',
  PHP: '#4f5d95', 'C#': '#9b4f96', Shell: '#89e051', Dockerfile: '#2596eb'
};
const FALLBACK = ['#22d3ee', '#a78bfa', '#f472b6', '#fbbf24', '#34d399'];

function svgOpen(w, h, label) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + label + '">';
}

function card(title, foot, items, max) {
  const W = 460;
  const top = 92;
  const rowH = 34;
  const H = top + items.length * rowH + 42;
  let rows = '';
  items.forEach((it, i) => {
    const y = top + i * rowH;
    const barW = Math.max(6, Math.round((it.value / max) * 200));
    rows += '<text x="28" y="' + y + '" font-family="' + SANS + '" font-size="14" font-weight="600" fill="#e6edf3">' + it.label + '</text>';
    rows += '<rect x="146" y="' + (y - 12) + '" width="200" height="12" rx="6" fill="#21262d"/>';
    rows += '<rect x="146" y="' + (y - 12) + '" width="' + barW + '" height="12" rx="6" fill="' + it.color + '" fill-opacity=".9"><animate attributeName="width" dur="1.4s" fill="freeze" from="0" to="' + barW + '"/></rect>';
    rows += '<text x="372" y="' + y + '" font-family="' + MONO + '" font-size="13" font-weight="600" fill="#c9d1d9">' + it.display + '</text>';
  });
  return [
    svgOpen(W, H, title),
    '<defs>',
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1117"/><stop offset="1" stop-color="#111827"/></linearGradient>',
    '<linearGradient id="hdr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee"><animate attributeName="stop-color" dur="9s" repeatCount="indefinite" values="#22d3ee;#a78bfa;#f472b6;#22d3ee"/></stop><stop offset="1" stop-color="#a78bfa"><animate attributeName="stop-color" dur="9s" repeatCount="indefinite" values="#a78bfa;#f472b6;#22d3ee;#a78bfa"/></stop></linearGradient>',
    '</defs>',
    '<rect x="1" y="1" width="' + (W - 2) + '" height="' + (H - 2) + '" rx="14" fill="url(#bg)" stroke="#30363d"/>',
    '<text x="28" y="40" font-family="' + SANS + '" font-size="18" font-weight="700" fill="url(#hdr)">' + title + '</text>',
    '<text x="' + (W - 28) + '" y="40" text-anchor="end" font-family="' + MONO + '" font-size="11" letter-spacing="2" fill="#6e7681">' + USER + '</text>',
    '<line x1="28" y1="56" x2="' + (W - 28) + '" y2="56" stroke="#21262d"/>',
    rows,
    '<line x1="28" y1="' + (H - 40) + '" x2="' + (W - 28) + '" y2="' + (H - 40) + '" stroke="#21262d"/>',
    '<text x="28" y="' + (H - 18) + '" font-family="' + MONO + '" font-size="10" letter-spacing="1.4" fill="#6e7681">' + foot + '</text>',
    '</svg>'
  ].join(NL);
}

const data = await loadLanguages();
const mb = (data.totalBytes / 1048576).toFixed(1);
const stats = card('GitHub в цифрах', 'ОБНОВЛЯЕТСЯ АВТОМАТИЧЕСКИ · GITHUB API', [
  { label: 'Проектов', value: data.repos, display: String(data.repos), color: '#22d3ee' },
  { label: 'Объём кода', value: Math.max(0.1, data.totalBytes / 1048576), display: mb + ' MB', color: '#a78bfa' },
  { label: 'Языков', value: data.rows.length, display: String(data.rows.length), color: '#f472b6' },
  { label: 'Звёзд', value: data.stars, display: String(data.stars), color: '#fbbf24' },
  { label: 'Подписчиков', value: data.followers, display: String(data.followers), color: '#34d399' }
], Math.max(data.repos, data.totalBytes / 1048576, data.rows.length, 1));

const langs = card('Языки в проектах', 'HTML ДОМИНИРУЕТ · ПРОЕКТЫ SINGLE-FILE', data.rows.map((r, i) => ({
  label: r.lang,
  value: r.pct,
  display: r.pct.toFixed(1) + '%',
  color: PALETTE[r.lang] || FALLBACK[i % FALLBACK.length]
})), Math.max(data.rows[0] ? data.rows[0].pct : 100, 1));

writeFileSync(join(ROOT, 'assets', 'stats-card.svg'), stats + NL, 'utf8');
writeFileSync(join(ROOT, 'assets', 'langs-card.svg'), langs + NL, 'utf8');
console.log('rendered: repos=' + data.repos + ' followers=' + data.followers + ' stars=' + data.stars + ' langs=' + data.rows.map((r) => r.lang + ' ' + r.pct + '%').join(', '));
