// 首頁的遊戲格子要直接寫在 HTML 原始碼裡（不跑 JavaScript 的搜尋引擎爬蟲才看得到連結）。
// 改了 public/games.json 之後跑一次：node tools/home-tiles.mjs
// 會更新 public/index.html 裡 <!-- tiles:start --> 到 <!-- tiles:end --> 之間的格子，和 script 裡的 FALLBACK 清單。
// （沒跑也不會壞：頁面載入後會讀 /games.json，內容不一樣就重畫。）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const games = JSON.parse(fs.readFileSync(path.join(PUB, 'games.json'), 'utf8')).filter((g) => g && /^[a-z0-9][a-z0-9-]{1,23}$/.test(g.slug || ''));
const tile = (g) => {
  const art = typeof g.art === 'string' && /^\/icons\/[a-z0-9-]+\.svg$/.test(g.art) ? '<img src="' + g.art + '" alt="" loading="lazy" decoding="async">' : '';
  const r = typeof g.rank === 'string' && g.rank.trim() ? g.rank.trim().slice(0, 16) : '';
  const reno = /^Reno/i.test(r), label = reno ? '' : ' title="同類玩法：' + esc(r) + '" aria-label="同類玩法：' + esc(r) + '"';   // 排行是「同類玩法」的榜上位置
  const rank = r ? '<span class="rank' + (reno ? ' reno' : '') + '"' + label + '>' + esc(r) + '</span>' : '<span class="rank none" aria-hidden="true"></span>';
  return '    <li><a class="tile" id="tile-' + g.slug + '" href="/' + g.slug + '" aria-label="' + esc(g.title || g.slug) + '，看介紹"><span class="art">' + art + '</span><b>' + esc(g.short || g.title || g.slug) + '</b>' + rank + '</a></li>';
};
const file = path.join(PUB, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const a = html.indexOf('<!-- tiles:start -->'), b = html.indexOf('<!-- tiles:end -->');
if (a < 0 || b < a) throw new Error('index.html 裡找不到 <!-- tiles:start --> / <!-- tiles:end -->');
html = html.slice(0, a) + '<!-- tiles:start -->\n' + games.map(tile).join('\n') + '\n    ' + html.slice(b);
const m = /^var FALLBACK=.*;$/m.exec(html);
if (!m) throw new Error('index.html 裡找不到 var FALLBACK=…;');
html = html.slice(0, m.index) + 'var FALLBACK=' + JSON.stringify(games).replace(/</g, '\\u003c') + ';' + html.slice(m.index + m[0].length);
fs.writeFileSync(file, html);
console.log('首頁格子已更新：' + games.length + ' 個遊戲');
