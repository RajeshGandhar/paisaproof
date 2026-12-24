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
10. **A shop is first compared with itself.** This needs no model of ours, so a difference cannot be our mistake. It also showed that Vendure's per-line refund route is deprecated before anything was called a bug.
11. **Known gap, to fix before check 5: the Medusa adapter keeps its own running total between promotions.** The unmodified helper computes each share, but the loop around it lives in `@medusajs/promotion`. The adapter must call that package instead, because adapters may not do price arithmetic.
