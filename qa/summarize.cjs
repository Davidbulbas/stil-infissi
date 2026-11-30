const fs=require('node:fs');
const read=p=>{try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch{return null}};
const browser=read('audit-report.json'),legal=read('legal-report.json'),legalSite=read('legal-site-inventory.json');
const reports=[
{name:'Responsive design reviewer',status:browser?'completed':'missing',findings:browser?.filter(x=>x.overflow).map(x=>({profile:x.profile,persona:x.persona,issue:'Horizontal overflow'}))},
{name:'Accessibility reviewer',status:browser?'completed':'missing',findings:browser?.flatMap(x=>(x.accessibility||[]).map(v=>({profile:x.profile,...v})))},
{name:'Runtime reviewer',status:browser?'completed':'missing',findings:browser?.flatMap(x=>(x.errors||[]).map(error=>({profile:x.profile,error})))},
{name:'Legal content reviewer',status:legal?'preliminary':'missing',findings:legal?.report},
{name:'Whole-site legal content inventory',status:legalSite?'preliminary':'missing',findings:legalSite?{pagesChecked:legalSite.pagesChecked,missingTextSignals:legalSite.missingTextSignals,needsHumanLegalReview:legalSite.needsHumanLegalReview}:null},
{name:'Security reviewer',status:'separate workflow; consult Gitleaks and Semgrep results'}
];
const report={mode:'deterministic reviewers, no LLM or external API',reports};
fs.writeFileSync('qa-summary.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
