// summarise a CDP cpu profile / sampling heap profile: node prof.mjs x.cpu.json | x.heap.json [N]
import fs from 'fs';
const f = process.argv[2], N = +process.argv[3] || 35, p = JSON.parse(fs.readFileSync(f, 'utf8'));
const short = u => (u || '').replace(/^.*\//, '').slice(0, 22);
if (p.nodes) {
  const by = new Map(), id = new Map(); p.nodes.forEach(n => id.set(n.id, n));
  const dts = p.timeDeltas, total = dts.reduce((a, b) => a + b, 0); const self = new Map();
  p.samples.forEach((s, i) => self.set(s, (self.get(s) || 0) + dts[i]));
  for (const [nid, t] of self) { const n = id.get(nid), c = n.callFrame, k = c.functionName + ' ' + short(c.url) + ':' + c.lineNumber; by.set(k, (by.get(k) || 0) + t); }
  const rows = [...by].sort((a, b) => b[1] - a[1]).slice(0, N);
  console.log('total ms', (total / 1000).toFixed(0)); for (const [k, t] of rows) console.log((t / total * 100).toFixed(1).padStart(5) + '%  ' + (t / 1000).toFixed(0).padStart(6) + 'ms  ' + k);
} else {
  const by = new Map(); let total = 0;
  const walk = n => { const c = n.callFrame, k = c.functionName + ' ' + short(c.url) + ':' + c.lineNumber; if (n.selfSize) { by.set(k, (by.get(k) || 0) + n.selfSize); total += n.selfSize; } (n.children || []).forEach(walk); };
  walk(p.head);
  // sampling profile only holds live objects at stop; use samples if present
  console.log('live sampled bytes', total); for (const [k, t] of [...by].sort((a, b) => b[1] - a[1]).slice(0, N)) console.log((t / total * 100).toFixed(1).padStart(5) + '%  ' + (t / 1024).toFixed(0).padStart(7) + 'KB  ' + k);
}
