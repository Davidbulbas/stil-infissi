/** Read-only inventory of root HTML pages: evidence signals, not legal conclusions. */
const fs = require('node:fs');
const path = require('node:path');
const {scan} = require('./legal-screen.cjs');

function inventory(root = '.') {
  const dir = path.resolve(root);
  const files = fs.readdirSync(dir, {withFileTypes: true})
    .filter(e => e.isFile() && /^[a-z0-9][a-z0-9._-]*\.html$/i.test(e.name))
    .map(e => e.name).sort();
  if (!files.length) throw new Error('No root HTML pages found for review');
  const pages = files.map(file => {
    const report = scan(fs.readFileSync(path.join(dir, file), 'utf8'));
    const signals = Object.fromEntries(report.report.map(item => [item.id, item.status.startsWith('text signal found')]));
    return {file, signals};
  });
  const ids = Object.keys(pages[0].signals);
  const summary = Object.fromEntries(ids.map(id => {
    const foundOn = pages.filter(p => p.signals[id]).map(p => p.file);
    return [id, {status:foundOn.length ? 'text_signal_only' : 'not_detected', pages:foundOn}];
  }));
  return {
    scope: 'Read-only screening of root HTML pages; no live cookie or legal verification',
    project: 'stil-infissi', pagesChecked: files,
    summary, missingTextSignals: ids.filter(id => summary[id].status === 'not_detected'),
    needsHumanLegalReview: true, legallyCompliant: null,
    passed: true
  };
}
if (require.main === module) {
  const report = inventory(process.cwd());
  fs.writeFileSync('legal-site-inventory.json', JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}
module.exports = {inventory};
