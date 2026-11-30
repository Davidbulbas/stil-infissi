const assert = require('node:assert/strict');
const {scan} = require('./legal-screen.cjs');
const html = '<!doctype html><html><head><style>.privacy-policy{content:"cookie policy"}</style></head><body>' +
  '<h1>Finestre</h1><p>Privacy, controllo della luce e comfort.</p>' +
  '<p>Le migliori condizioni per la tua casa.</p>' +
  '<script>const msg = "Informativa sulla privacy e cookie policy";</script>' +
  '<a href="mailto:contatto@example.invalid">Scrivi</a></body></html>';
const lookup = r => Object.fromEntries(r.report.map(x => [x.id, x.status.startsWith('text signal found')]));
const a = scan(html);
const found = lookup(a);
assert.equal(found.privacy, false);
assert.equal(found.cookies, false);
assert.equal(found.terms, false);
assert.equal(found.contact, true);
assert.equal(a.needsHumanLegalReview, true);
assert.equal(a.legallyCompliant, null);
const b = scan('<footer>Privacy Policy · Informativa sui cookie · Termini e condizioni · Partita IVA · Diritti dell’interessato · Diritto di recesso</footer>');
for (const id of ['privacy', 'cookies', 'terms', 'identity', 'rights', 'refund']) assert.equal(lookup(b)[id], true, id);
assert.equal(lookup(scan('<a href="tel:+390123456">Chiama</a>')).contact, true);
assert.throws(() => scan(null), TypeError);
console.log(JSON.stringify({scope:'Offline synthetic legal content signals, not legal certification',passed:true,cases:3}));
