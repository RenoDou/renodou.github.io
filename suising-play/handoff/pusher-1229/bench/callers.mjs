import fs from 'fs';
const p = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), names = process.argv.slice(3);
const id = new Map(); p.nodes.forEach(n => id.set(n.id, n)); const par = new Map(); p.nodes.forEach(n => (n.children || []).forEach(c => par.set(c, n.id)));
const self = new Map(); p.samples.forEach((s, i) => self.set(s, (self.get(s) || 0) + p.timeDeltas[i]));
for (const nm of names) { const by = {}; for (const n of p.nodes) if (n.callFrame.functionName === nm) { let ch = [], x = par.get(n.id); for (let k = 0; k < 4 && x; k++) { const c = id.get(x).callFrame; ch.push(c.functionName + ':' + c.lineNumber); x = par.get(x); } const k = ch.join(' < '); by[k] = (by[k] || 0) + (self.get(n.id) || 0); }
  console.log('==', nm); Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([k, t]) => console.log('  ', (t / 1000).toFixed(0) + 'ms', k)); }
