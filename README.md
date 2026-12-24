# ShopLedger workshop — all 3 tickets

Source: organizer's public ShopLedger repository (base commit 68c85a9e1cb97c470b4bfd9d1a3f99488cec8639). The seed matches all three workshop repro descriptions. This bundle was produced with AI coding assistance; review the diff and outcomes before submission. No claim is made that an award has been granted or that a submission was accepted.

## Reproduce and run
1. Extract the archive, open the project folder containing server.js and package.json.
2. Run `npm install --ignore-scripts --no-package-lock`.
3. Run `node --test test/*.test.js tests/*.test.js`.
4. Start `npm start` and use the localhost URL printed by ShopLedger.
5. Open docs/architecture.svg in a browser for module flow. AGENTS.md records repo instructions.

## Repairs and verification
| Ticket | Before | After | Scope |
| --- | --- | --- | --- |
| 1: Invoice/GST | 7/8 audit discrepancies, total ₹612.01; #1002 invoice ₹1,083.24 vs checkout ₹963.90 | 0/8 mismatches, Δ ₹0; #1002 invoice ₹963.90 including GST ₹45.90; #1004 cap ₹150 | lib/invoice.js |
| 2: History/Khata | Lexical dates; ₹500 became 1200500 | newest #1008 first; January #1004/#1003/#1002; settled ₹1,700, balance ₹732.01 | lib/orders.js (list), lib/dates.js, lib/ledger.js |
| 3: Stock/cancel | Last unit blocked; pending #1007 never restored physical stock | Last unit accepted, excess refused; #1007 restores 2+2, wholesale holds unchanged; repeat cancellation rejected | lib/inventory.js |

Regression before/after: ticket 1 0/10 → 10/10; ticket 2 2/10 → 10/10; ticket 3 2/10 → 10/10 unit, plus real HTTP test on temp fixture. Separate agents independently ran HTTP route checks, then the merged project was tested. See docs/test-results.txt for the actual merged run. The original seed hash is 378042ACAEF84300A04A1B6EA043A3E279ED0969D76DC1F9DEFFD91D095CEB49.

## Review / submission
- All production changes confined to the ticket modules listed above; no data or dependency lock changes.
- The three tickets were implemented on isolated local branches and integrated. The patch makes the complete change set easy to review. No public PR or contest entry has been submitted.
- The workshop offers a chance at ₹6,000 for submitting all three tickets; terms apply. Use only the organizer's specific three-ticket submission instructions. The separate one-month original build challenge is not this ticket assignment.
- Limitations: targeted regression and actual API requests on isolated data; no full browser/visual regression or live production deployment. Do not claim full production readiness.

## Source and evidence
Official workshop slides: https://codex-workshop-jayan.radiantbuffalo1.chatgpt.site/
Official code: https://github.com/JayanGupta/ShopLedger

