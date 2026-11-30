/* CI checks for the deliberately small, synthetic-only public site. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
const styles = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map(m => m[1]);
for (const relative of [...scripts, ...styles]) {
  assert(relative.startsWith('app/'), 'Only local app assets may be loaded');
  assert(fs.existsSync(path.join(root, relative)), 'Missing asset: ' + relative);
}
for (const relative of scripts) new vm.Script(fs.readFileSync(path.join(root, relative), 'utf8'), { filename: relative });
const forbidden = ['references', 'tmp', 'checks', 'docs', 'prompts', 'inventory.json'];
for (const name of forbidden) assert(!fs.existsSync(path.join(root, name)), 'Private/local source was included: ' + name);
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}
const appFiles = walk(path.join(root, 'app'));
const allowedAppFiles = new Set(['styles.css','integration.css','data.js','core.js','review-integration.js','views/workspace.js','views/intake.js','views/structure.js','views/review.js','views/review.css','views/reports.js','views/reports.css','views/rules.js','views/conflict-supplement.js','views/cooperation.js','views/cooperation.css','views/history.js','views/history.css']);
for (const file of appFiles) {
  assert(allowedAppFiles.has(path.relative(path.join(root,'app'),file).split(path.sep).join('/')), 'File is not on the publication allowlist: '+file);
  assert(['.js', '.css'].includes(path.extname(file)), 'Unexpected published asset: ' + file);
  const text = fs.readFileSync(file, 'utf8');
  assert(!/wxid_|xwechat_files|[A-Z]:[\\/]|gh[pousr]_[A-Za-z0-9]{20,}/.test(text), 'Local identifiers or secrets must not ship');
}
const coop = fs.readFileSync(path.join(root, 'app/views/cooperation.js'), 'utf8');
assert(coop.includes('C19-DEMO'), 'Independent cooperation scenario missing');
assert(html.includes('app/views/cooperation.js'), 'Cooperation script missing');
console.log(JSON.stringify({ status: 'passed', scripts: scripts.length, styles: styles.length, appFiles: appFiles.length, publication: 'synthetic frontend only' }));
