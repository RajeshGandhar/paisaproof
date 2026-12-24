# Decisions

1. **Move from "a verified checkout" to "verified rounding, allocation and refunds, tested against real shops".** commerce-theory already covers general order invariants. See PRIOR-ART.md.
2. **Shops: Medusa, Vendure and EverShop, all pinned npm packages.** They run on the Node already needed for the TypeScript package, with no PHP, web server or Docker. WooCommerce stays as background reading. Cost: its open refund PRs are not tested here.
3. **Cumulative-floor allocation, not largest remainder.** It telescopes, needs no sorting or tie-break, and uses the same rule as partial refunds. Cost: which line gets the odd paisa depends on line order. The order total does not.
4. **Equal-priority discounts share one base and add up.** This makes listing order irrelevant by design. Applying them one after another with rounding would not guarantee that.
5. **T4 is stated as `discount <= base`.** "Total >= 0" is trivially true for natural numbers and would prove nothing.
6. **The web page uses a small local server that calls the Lean executable.** A JavaScript copy of the maths for the browser would break the "no second copy" rule.
7. **Shop packages are installed with `--ignore-scripts`.** Install scripts of hundreds of packages do not need to run here.
8. **Commits use a repository-local placeholder identity.** No global Git identity was set, and the owner's address should not enter history without their say.
