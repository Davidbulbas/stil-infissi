const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const checks=[
['privacy','Privacy notice',/confiden[tț]|privacy|informativa.{0,30}privacy/i],
['cookies','Cookie information',/cookie/i],
['contact','Contact information',/mailto:|tel:|contact|contatti/i],
['terms','Terms and conditions',/termeni|condi[tț]ii|termini|condizioni/i],
['identity','Business identity',/IDNO|partita iva|p\.\s*iva|denumirea juridic/i],
['rights','Data subject rights',/dreptul de acces|dreptul la ștergere|diritto di accesso|diritti dell.interessato/i],
['refund','Cancellation and refund information',/ramburs|restituir|rimborso|recesso|anulare/i]
];
const report=checks.map(([id,description,pattern])=>({id,description,status:pattern.test(html)?'text signal found; manual review required':'not detected; investigate applicability'}));
const output=JSON.stringify({type:'preliminary legal content screening, not legal advice or compliance certification',jurisdiction:process.env.QA_JURISDICTION,report},null,2); fs.writeFileSync('legal-report.json',output); console.log(output);
