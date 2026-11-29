# Quality, security, and legal review — TEST BRANCH ONLY

This is an independent first-stage audit configuration for this repository. No production code or databases are changed.

## Automated checks
- Gitleaks: potential credentials committed in Git.
- Semgrep: OWASP-oriented patterns in source code.
- Basic HTML accessibility assertions on HTML files.

## Manual/browser reviews still required
- Playwright / Browser Use: end-to-end purchase, subscriptions, login, mobile UI, order cancellations, email notifications.
- axe-core: full WCAG accessibility checks in a real browser.
- Lighthouse: mobile performance and SEO.
- OWASP ZAP passive scan and careful active testing only against an isolated environment.
- Simulated customers: no real payments, account creations, or production data mutations.

## Legal/compliance review — NOT legal certification
For Moldova storefronts, review business identity, customer disclosures, applicable consumer law, payment instructions, privacy, consent, cookies, retention, refunds, security and personal data processing.
For the Italian business, review GDPR, cookie consent, accessibility obligations if applicable, business identifiers, terms and relevant Italian/EU rules.
A lawyer should validate high-impact conclusions. Do not imply that an automated tool guarantees legality.

## Deployment safeguards
No production publication without owner confirmation. Audit PRs only. Do not merge automatically. Test with fake accounts and synthetic data. Never expose secret tokens or personal data in audit logs.
