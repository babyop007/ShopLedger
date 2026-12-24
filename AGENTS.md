# ShopLedger project instructions

- Use Node.js 22+ and Express 4. Run `npm install --no-package-lock` when dependencies are absent; do not modify seed data or package manifests for workshop repairs.
- Trace routes through the lib modules before changing code. Treat pricing.js as checkout's source of truth.
- Fix only ticket-scoped production code. Write a failing regression test first; run it before and after the repair with `node --test`.
- For state-changing HTTP tests copy the fixture/project to a disposable directory; do not mutate checked-in data/db.json.
- Maintain existing endpoints and response shape. Run combined tests and inspect git diff; report any unverified assumptions.
- Keep all three ticket scopes independently reviewable. No remote push or submission without approval.

