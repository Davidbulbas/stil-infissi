/** Read-only Italian/EU legal content signals; never certifies compliance. */
const fs = require('node:fs');

const RULES = [
  ['privacy', 'Privacy notice', /\b(?:privacy\s+policy|informativa\s+(?:sulla\s+)?privacy|politica\s+sulla\s+privacy|informativa\s+sul\s+trattamento\s+dei\s+dati)\b/i],
  ['cookies', 'Cookie information', /\b(?:cookie\s+policy|informativa\s+(?:sui\s+)?cookie|gestione\s+dei\s+cookie|preferenze\s+cookie)\b/i],
  ['contact', 'Contact information', null],
  ['terms', 'Terms and conditions', /\b(?:termini\s+e\s+condizioni|condizioni\s+generali|condizioni\s+di\s+vendita)\b/i],
  ['identity', 'Business identity', /\b(?:partita\s+iva|p\.?\s*iva|ragione\s+sociale)\b/i],
  ['rights', 'Data subject rights', /\b(?:diritti\s+dell[’']interessato|diritto\s+(?:di\s+accesso|alla\s+cancellazione)|diritto\s+all[’']oblio)\b/i],
  ['refund', 'Cancellation and refund information', /\b(?:diritto\s+di\s+recesso|politica\s+di\s+rimborso|politica\s+di\s+restituzione)\b/i]
];

function scan(html, jurisdiction = 'Italy / EU') {
  if (typeof html !== 'string') throw new TypeError('HTML source must be text');
  const content = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ');
  const visible = content.replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|amp|quot|apos|#39);/gi, ' ')
    .replace(/\s+/g, ' ');
  const contactLink = /<a\b[^>]*\bhref\s*=\s*["'](?:mailto|tel):/i.test(content);
  const report = RULES.map(([id, description, pattern]) => ({
    id,
    description,
    status: (id === 'contact' ? contactLink : pattern.test(visible))
      ? 'text signal found; manual review required'
      : 'not detected; investigate applicability'
  }));
  return {
    type: 'preliminary legal content screening, not legal advice or compliance certification',
    scope: 'Read-only signals in index.html; cannot assess entire site or lawfulness',
    project: 'stil-infissi', jurisdiction, needsHumanLegalReview: true,
    legallyCompliant: null, report
  };
}

if (require.main === module) {
  const result = scan(fs.readFileSync('index.html', 'utf8'), process.env.QA_JURISDICTION || 'Italy / EU');
  fs.writeFileSync('legal-report.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}
module.exports = {scan};
