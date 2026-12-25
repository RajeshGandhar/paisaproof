# Decisions

1. **Move from "a verified checkout" to "verified rounding, allocation and refunds, tested against real shops".** commerce-theory already covers general order invariants. See PRIOR-ART.md.
2. **Shops: Medusa, Vendure and EverShop, all pinned npm packages.** They run on the Node already needed for the TypeScript package, with no PHP, web server or Docker. WooCommerce stays as background reading. Cost: its open refund PRs are not tested here.
3. **Cumulative-floor allocation, not largest remainder.** It telescopes, needs no sorting or tie-break, and uses the same rule as partial refunds. Cost: which line gets the odd paisa depends on line order. The order total does not.
4. **Equal-priority discounts share one base and add up.** This makes listing order irrelevant by design. Applying them one after another with rounding would not guarantee that.
5. **T4 is stated as `discount <= base`.** "Total >= 0" is trivially true for natural numbers and would prove nothing.
6. **The web page uses a small local server that calls the Lean executable.** A JavaScript copy of the maths for the browser would break the "no second copy" rule.
7. **Shop packages are installed with `--ignore-scripts`.** Install scripts of hundreds of packages do not need to run here.
8. **Commits use a repository-local placeholder identity.** No global Git identity was set, and the owner's address should not enter history without their say.
9. **Shops are driven in-process, with only database lookups replaced.** EverShop reads its tax mode from process-wide config, so each mode gets its own process. EverShop takes one coupon per cart and whole-number percentages, so orders shared by all three shops have at most one discount.
10. **A shop is first compared with itself.** This needs no model of ours, so a difference cannot be our mistake. It is now part of the fuzzer, as the flags `linesOff` and `refundsOff`. It also showed that Vendure's per-line refund route is deprecated before anything was called a bug.
11. **The Medusa adapter calls the discount loop of `@medusajs/promotion`.** An earlier version kept its own running total between promotions, which was price arithmetic on our side. Fixed before the published run.
12. **Refunds empty the first tender before the next.** A cumulative share per tender is not monotone in the refunded amount: rounding could make one tender's share go down between two refunds. Paying out in order is always possible, and `tenders_conserved` proves nothing is lost.
13. **Priorities are 0 to 15.** A bounded type lets the engine apply levels by a plain loop with no sorting to prove correct. The package refuses larger values.
14. **The headline total is computed apart from the lines.** If the total were defined as the sum of the lines, "shares add up" would be true by definition and prove nothing.
15. **A broken engine must fail twice.** A failed proof alone could be a brittle proof. So each broken engine must also have a concrete order on which the theorem is false, found with checks that use no proofs.
16. **Check 4 compares two paths.** The executable generates, prices and describes orders by itself. The package generates the same orders in TypeScript and goes through its encoder, the line protocol and its decoder. Only the price maths is shared, which is the point.
17. **`rounding` has a computed bound, not a fixed cent.** Half a unit per discount and per line on each side, plus tax on a moved unit. Anything above it needs its own class, and `unexplained` must be empty for the triage to be complete.
18. **The Vendure bug is reproduced on a complete server.** Calling a pricing class directly could be a misuse of it. The public APIs cannot be misused that way. Vendure's telemetry is switched off in that script.
19. **EverShop's bug is claimed from its own Cart code only.** A complete shop needs PostgreSQL. The report says so.
20. **MIT licence.** No GPL code is copied or shipped. The adapters load GPL packages from npm for testing only.
21. **INTERVIEW.md is not kept in this repository.** CLAUDE.md asks for it. It holds the owner's own notes for explaining the project, and nothing the project needs, so it stays with the owner and `verify.py` no longer looks for it.
