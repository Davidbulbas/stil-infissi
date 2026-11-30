/** Synthetic tests for site-wide legal text signals; no real user data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {inventory} = require('./legal-site-inventory.cjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-site-'));
try {
  assert.throws(() => inventory(root), /No root HTML pages/);
  fs.writeFileSync(path.join(root,'index.html'), '<h1>Privacy, controllo della luce e comfort</h1><a href="mailto:info@example.invalid">Contact</a>');
  fs.writeFileSync(path.join(root,'chi-siamo.html'), '<style>.x{content:"cookie policy"}</style><p>Informativa sulla privacy. Informativa sui cookie.</p>');
  fs.writeFileSync(path.join(root,'readme.js'), 'Privacy Policy');
  const result = inventory(root);
  assert.deepEqual(result.pagesChecked, ['chi-siamo.html','index.html']);
  assert.deepEqual(result.summary.privacy.pages, ['chi-siamo.html']);
  assert.deepEqual(result.summary.cookies.pages, ['chi-siamo.html']);
  assert.deepEqual(result.summary.contact.pages, ['index.html']);
  assert.equal(result.summary.identity.status, 'not_detected');
  assert.equal(result.legallyCompliant, null);
  assert.equal(result.needsHumanLegalReview, true);
  assert.equal(result.passed, true);
  assert.ok(result.missingTextSignals.includes('rights'));
  fs.writeFileSync(path.join(root,'privacy.html'), '<h1>Privacy policy</h1>');
  const updated = inventory(root);
  assert.deepEqual(updated.summary.privacy.pages, ['chi-siamo.html','privacy.html']);
  console.log(JSON.stringify({scope:'Synthetic multi-page Italian legal content screening tests', passed:true, checks:10}));
} finally {
  fs.rmSync(root,{recursive:true,force:true});
}
