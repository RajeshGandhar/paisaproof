import PaisaProof.Lemmas
/-!
The theorems promised in SPEC.md. SPEC-MAP.md gives each one in plain English.
-/
namespace PaisaProof

/-! ### T1: shares add up -/

theorem quote_discount_le (o : Order) : (quote o).discount ≤ (quote o).subtotal := by
  have h := applyDiscounts_conserves (o.lines.map Line.gross).sum o.discounts
  simp only [quote]; omega

/-- **T1.** Line totals plus shipping are exactly the order total. -/
theorem line_shares_add_up (o : Order) :
    ((quote o).lines.map Priced.total).sum + (quote o).shipping.total = (quote o).total := by
  have c := applyDiscounts_conserves (o.lines.map Line.gross).sum o.discounts
  have le : (applyDiscounts (o.lines.map Line.gross).sum o.discounts).given ≤ (o.lines.map Line.gross).sum := by omega
  have t := sum_total o.taxInclusive (applyDiscounts (o.lines.map Line.gross).sum o.discounts).given
    (o.lines.map Line.gross).sum 0 o.lines
  have d := sum_discount o.taxInclusive (applyDiscounts (o.lines.map Line.gross).sum o.discounts).given
    (o.lines.map Line.gross).sum 0 o.lines
  have g := sum_discounted le o.taxInclusive 0 o.lines
  have full : upTo (applyDiscounts (o.lines.map Line.gross).sum o.discounts).given (o.lines.map Line.gross).sum
      (0 + (o.lines.map Line.gross).sum) = (applyDiscounts (o.lines.map Line.gross).sum o.discounts).given := by
    rw [Nat.zero_add]
    rcases Nat.eq_zero_or_pos (o.lines.map Line.gross).sum with z | p
    · rw [z] at le ⊢
      simp only [Nat.le_zero.mp le, upTo, Nat.zero_mul, Nat.zero_div]
    · exact upTo_all p
  rw [full, upTo_zero] at d
  have s := priceLine_total o.taxInclusive { unitPrice := o.shipping, qty := 1, taxBp := o.shippingTaxBp } 0
  have sd : (priceLine o.taxInclusive { unitPrice := o.shipping, qty := 1, taxBp := o.shippingTaxBp } 0).discounted
      = o.shipping := by simp [priceLine, Line.gross]
  simp only [quote, t, s, sd]
  clear t s sd full
  generalize o.taxInclusive = b at d g ⊢
  cases b <;> simp at d g ⊢ <;> omega

/-- **T1, discount.** The shares of the order discount add up to the order discount. -/
theorem discount_shares_add_up (o : Order) :
    ((quote o).lines.map Priced.discount).sum = (quote o).discount := by
  have c := applyDiscounts_conserves (o.lines.map Line.gross).sum o.discounts
  have d := sum_discount o.taxInclusive (applyDiscounts (o.lines.map Line.gross).sum o.discounts).given
    (o.lines.map Line.gross).sum 0 o.lines
  rw [Nat.zero_add, upTo_zero, Nat.zero_add] at d
  simp only [quote, d]
  rcases Nat.eq_zero_or_pos (o.lines.map Line.gross).sum with z | p
  · rw [z] at c ⊢
    simp only [upTo, Nat.div_zero]; omega
  · exact upTo_all p

/-- **T1, tenders.** A split payment adds up to the order total. -/
theorem payments_add_up (o : Order) : (quote o).payments.sum = (quote o).total :=
  splitPayment_sum _ _

/-! ### T4: nothing goes below zero -/

/-- **T4.** In signed arithmetic, where nothing can be cut off at zero: subtotal minus discount is not negative,
and adding shipping (and tax, if it is not already inside the prices) gives exactly the order total. -/
theorem total_never_negative (o : Order) :
    (0 : Int) ≤ (quote o).subtotal - (quote o).discount
      ∧ ((quote o).total : Int) = (quote o).subtotal - (quote o).discount + o.shipping
          + (if o.taxInclusive then 0 else ((quote o).tax : Int)) := by
  have c := applyDiscounts_conserves (o.lines.map Line.gross).sum o.discounts
  refine ⟨?_, ?_⟩
  · have := quote_discount_le o; omega
  · simp only [quote]
    cases o.taxInclusive <;> simp <;> omega

/-- **T4, lines.** No line gets a discount above its own price. -/
theorem line_discount_le (o : Order) : ∀ p ∈ (quote o).lines, p.discount ≤ p.gross := by
  have le := quote_discount_le o
  simp only [quote] at le ⊢
  generalize (applyDiscounts (o.lines.map Line.gross).sum o.discounts).given = D at *
  generalize (o.lines.map Line.gross).sum = S at *
  generalize 0 = acc
  induction o.lines generalizing acc with
  | nil => simp [priceLines]
  | cons l ls ih =>
    intro p hp
    simp only [priceLines, List.mem_cons] at hp
    rcases hp with rfl | hp
    · have := upTo_step_le le acc l.gross
      simp only [priceLine]; omega
    · exact ih _ p hp

/-! ### T5: listing order -/

/-- **T5.** Listing the same discounts in another order changes nothing in the quote. Discounts of equal priority
are the case that matters: nothing but their position in the list tells them apart. -/
theorem discount_order_irrelevant (o : Order) {ds : List Discount} (h : o.discounts.Perm ds) :
    quote { o with discounts := ds } = quote o := by
  simp only [quote, applyDiscounts_perm h]

/-! ### T2 and T3: refunds -/

theorem priceLine_ok (inclusive : Bool) (l : Line) (s : Nat) :
    (priceLine inclusive l s).qty = 0 → (priceLine inclusive l s).total = 0 := by
  intro h
  have hq : l.qty = 0 := h
  have z : l.gross - s = 0 := by simp [Line.gross, hq]
  have r1 := roundHalfUp_zero (d := bpOne) (by unfold bpOne; omega)
  have r2 := roundHalfUp_zero (d := bpOne + l.taxBp) (by unfold bpOne; omega)
  cases inclusive <;> simp [priceLine, splitTax, z, r1, r2]

theorem priceLines_ok (inclusive : Bool) (D S acc : Nat) (ls : List Line) :
    ∀ p ∈ priceLines inclusive D S acc ls, p.qty = 0 → p.total = 0 := by
  induction ls generalizing acc with
  | nil => simp [priceLines]
  | cons l ls ih =>
    intro p hp
    simp only [priceLines, List.mem_cons] at hp
    rcases hp with rfl | hp
    · exact priceLine_ok _ _ _
    · exact ih _ p hp

theorem ledger_ok (o : Order) : ∀ i ∈ (quote o).ledger.items, i.Ok := by
  intro i hi
  simp only [Quote.ledger, List.mem_map] at hi
  obtain ⟨p, hp, rfl⟩ := hi
  refine ⟨Nat.zero_le _, ?_⟩
  rcases List.mem_append.mp hp with hp | hp
  · exact priceLines_ok _ _ _ _ _ p hp
  · rw [List.mem_singleton.mp hp]
    exact priceLine_ok o.taxInclusive { unitPrice := o.shipping, qty := 1, taxBp := o.shippingTaxBp } 0

theorem ledger_backSum (q : Quote) : backSum q.ledger.items = 0 := by
  simp only [backSum, Quote.ledger, List.map_map]
  induction q.lines ++ [q.shipping] with
  | nil => rfl
  | cons p ps ih => simp [Item.back, upTo_zero, ih]

theorem ledger_totalSum (o : Order) : totalSum (quote o).ledger.items = (quote o).payments.sum := by
  rw [payments_add_up, ← line_shares_add_up]
  simp [totalSum, Quote.ledger, Function.comp_def]

/-- **T2.** Whatever is asked for, in whatever order, the money paid back never exceeds the money paid. -/
theorem refunds_never_exceed_paid (o : Order) (rs : List Request) :
    refunded (refundAll (quote o).ledger rs).2 ≤ (quote o).payments.sum := by
  have s := refundAll_spec _ rs (ledger_ok o)
  have b := backSum_le s.2.2
  rw [s.1, s.2.1, ledger_backSum, ledger_totalSum] at b
  omega

theorem asked_cons (k : Nat) (r : Request) (rs : List Request) :
    asked k (r :: rs) = (if r.item = k then r.qty else 0) + asked k rs := by
  by_cases h : r.item = k <;> simp [asked, h]

theorem refundItem_none {is : List Item} {k q : Nat} (h : is[k]? = none) : refundItem is k q = none := by
  induction is generalizing k with
  | nil => rfl
  | cons i is ih =>
    cases k with
    | zero => simp at h
    | succ k => simp only [refundItem, ih (by simpa using h), Option.map_none]

theorem refundItem_some {is : List Item} {k q : Nat} {i : Item} (h : is[k]? = some i) (hq : i.done + q ≤ i.qty) :
    ∃ a, refundItem is k q = some (is.set k { i with done := i.done + q }, a) := by
  induction is generalizing k with
  | nil => simp at h
  | cons j is ih =>
    cases k with
    | zero =>
      simp only [List.getElem?_cons_zero, Option.some.injEq] at h
      subst h
      exact ⟨upTo j.total j.qty (j.done + q) - upTo j.total j.qty j.done, by
        simp only [refundItem, ite_eq_left hq, List.set_cons_zero]⟩
    | succ k =>
      obtain ⟨a, ha⟩ := ih (k := k) (by simpa using h)
      exact ⟨a, by simp only [refundItem, ha, Option.map_some, List.set_cons_succ]⟩

/-- If the requests ask for exactly the open units of every item, every item ends up fully refunded. -/
theorem covered_is_full (L : Ledger) (rs : List Request)
    (h : ∀ k i, L.items[k]? = some i → i.done + asked k rs = i.qty) :
    ∀ i ∈ (refundAll L rs).1.items, i.done = i.qty := by
  induction rs generalizing L with
  | nil =>
    intro i hi
    obtain ⟨k, hk⟩ := List.getElem?_of_mem hi
    simpa [asked] using h k i hk
  | cons r rs ih =>
    show ∀ i ∈ (refundAll (refund L r).1 rs).1.items, i.done = i.qty
    apply ih
    intro k i hk
    cases e : L.items[r.item]? with
    | none =>
      have n := refundItem_none (q := r.qty) e
      simp only [refund, n] at hk
      have := h k i hk
      rw [asked_cons, ite_eq_right (by intro c; rw [c, hk] at e; simp at e)] at this
      omega
    | some j =>
      have hj := h r.item j e
      rw [asked_cons, ite_eq_left rfl] at hj
      obtain ⟨a, ha⟩ := refundItem_some (q := r.qty) e (by omega)
      simp only [refund, ha] at hk
      by_cases c : r.item = k
      · subst c
        have lt : r.item < L.items.length := by
          rcases Nat.lt_or_ge r.item L.items.length with l | l
          · exact l
          · rw [List.getElem?_eq_none l] at e; simp at e
        rw [List.getElem?_set_self lt] at hk
        simp only [Option.some.injEq] at hk
        subst hk
        show j.done + r.qty + asked r.item rs = j.qty
        omega
      · rw [List.getElem?_set_ne c] at hk
        have := h k i hk
        rw [asked_cons, ite_eq_right c] at this
        omega

/-- Requests that ask for every unit of every line and for shipping, split into parts in any way. -/
def CoversAll (o : Order) (rs : List Request) : Prop :=
  ∀ k i, (quote o).ledger.items[k]? = some i → asked k rs = i.qty

/-- **T3.** Refunding everything, in any order of parts, returns exactly the amount paid. -/
theorem full_refund_returns_paid (o : Order) (rs : List Request) (h : CoversAll o rs) :
    refunded (refundAll (quote o).ledger rs).2 = (quote o).payments.sum := by
  have s := refundAll_spec _ rs (ledger_ok o)
  have f := covered_is_full (quote o).ledger rs (by
    intro k i hk
    have z : i.done = 0 := by
      have m := List.mem_of_getElem? hk
      simp only [Quote.ledger, List.mem_map] at m
      obtain ⟨p, _, rfl⟩ := m
      rfl
    rw [z, Nat.zero_add]
    exact h k i hk)
  have b := backSum_full s.2.2 f
  rw [s.1, s.2.1, ledger_backSum, ledger_totalSum] at b
  omega

/-- **T3, reordering.** Shuffling the parts of a full refund still returns exactly the amount paid. -/
theorem full_refund_any_order (o : Order) {rs ss : List Request} (h : CoversAll o rs) (p : rs.Perm ss) :
    refunded (refundAll (quote o).ledger ss).2 = (quote o).payments.sum := by
  apply full_refund_returns_paid
  intro k i hk
  rw [← h k i hk]
  exact ((p.filter _).map _).sum_nat.symm

/-! ### Refunds and tenders -/

theorem payOut_sum (a : Nat) (bs : List Nat) : (payOut a bs).sum = min a bs.sum := by
  induction bs generalizing a with
  | nil => simp [payOut]
  | cons b bs ih => simp only [payOut, List.sum_cons, ih]; omega

theorem payOut_balance (a : Nat) (bs : List Nat) :
    (List.zipWith (· - ·) bs (payOut a bs)).sum + (payOut a bs).sum = bs.sum := by
  induction bs generalizing a with
  | nil => simp [payOut]
  | cons b bs ih =>
    have := ih (a - min a b)
    simp only [payOut, List.zipWith_cons_cons, List.sum_cons]
    omega

theorem refund_balances (L : Ledger) (r : Request) (ok : ∀ i ∈ L.items, i.Ok)
    (h : L.balances.sum + backSum L.items = totalSum L.items) :
    (refund L r).1.balances.sum + backSum (refund L r).1.items = totalSum (refund L r).1.items
      ∧ ∀ c, (refund L r).2 = some c → c.toTenders.sum = c.amount := by
  cases e : refundItem L.items r.item r.qty with
  | none => simp only [refund, e]; exact ⟨h, by simp⟩
  | some v =>
    obtain ⟨items, amount⟩ := v
    have s := refundItem_spec e
    have b := backSum_le (s.2.2 ok)
    have p := payOut_sum amount L.balances
    have q := payOut_balance amount L.balances
    simp only [refund, e]
    refine ⟨by omega, ?_⟩
    intro c hc
    simp only [Option.some.injEq] at hc
    subst hc
    show (payOut amount L.balances).sum = amount
    omega

/-- **T2, tenders.** At every moment, what the tenders still hold plus what was paid back is what was paid. -/
theorem tenders_conserved (o : Order) (rs : List Request) :
    (refundAll (quote o).ledger rs).1.balances.sum + refunded (refundAll (quote o).ledger rs).2
      = (quote o).payments.sum := by
  have key : ∀ (rs : List Request) (L : Ledger), (∀ i ∈ L.items, i.Ok) →
      L.balances.sum + backSum L.items = totalSum L.items →
      (refundAll L rs).1.balances.sum + backSum (refundAll L rs).1.items = totalSum (refundAll L rs).1.items := by
    intro rs
    induction rs with
    | nil => intro L _ h; exact h
    | cons r rs ih =>
      intro L ok h
      exact ih _ (refund_spec L r ok).2.2 (refund_balances L r ok h).1
  have k := key rs (quote o).ledger (ledger_ok o) (by rw [ledger_backSum, ledger_totalSum]; rfl)
  have s := refundAll_spec _ rs (ledger_ok o)
  rw [s.1, s.2.1, ledger_backSum, ledger_totalSum] at k
  omega

end PaisaProof
