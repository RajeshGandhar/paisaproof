import PaisaProof.Model
/-! Supporting facts. The theorems promised in SPEC.md are in `Theorems.lean`. -/
namespace PaisaProof

theorem roundHalfUp_le {n d t : Nat} (hd : 0 < d) (h : n ≤ t * d) : roundHalfUp n d ≤ t := by
  unfold roundHalfUp
  apply Nat.le_of_lt_succ
  rw [Nat.div_lt_iff_lt_mul (by omega)]
  have e : (t + 1) * (2 * d) = 2 * (t * d) + 2 * d := by
    rw [Nat.add_mul, Nat.one_mul, Nat.mul_left_comm]
  show 2 * n + d < (t + 1) * (2 * d)
  omega

theorem roundHalfUp_zero {d : Nat} (hd : 0 < d) : roundHalfUp 0 d = 0 :=
  Nat.le_zero.mp (roundHalfUp_le hd (by omega))

theorem upTo_zero (t n : Nat) : upTo t n 0 = 0 := by simp [upTo]

theorem upTo_all {t n : Nat} (hn : 0 < n) : upTo t n n = t := Nat.mul_div_cancel t hn

theorem upTo_mono (t n : Nat) {a b : Nat} (h : a ≤ b) : upTo t n a ≤ upTo t n b :=
  Nat.div_le_div_right (Nat.mul_le_mul_left t h)

/-- When `t ≤ n`, a step of `g` parts is worth at most `g`: a discount share never exceeds its line. -/
theorem upTo_step_le {t n : Nat} (h : t ≤ n) (a g : Nat) : upTo t n (a + g) ≤ upTo t n a + g := by
  unfold upTo
  rcases Nat.eq_zero_or_pos n with hn | hn
  · subst hn; simp
  · calc t * (a + g) / n ≤ (t * a + n * g) / n := by
          apply Nat.div_le_div_right
          rw [Nat.mul_add]
          exact Nat.add_le_add_left (Nat.mul_le_mul_right g h) _
      _ = t * a / n + g := Nat.add_mul_div_left _ _ hn

theorem applyLevel_conserves (ds : List Discount) (s : Discounted) (p : Fin 16) :
    (applyLevel ds s p).left + (applyLevel ds s p).given = s.left + s.given := by
  have h : levelAmount s.left (ds.filter (·.priority = p)) ≤ s.left := Nat.min_le_left _ _
  simp only [applyLevel]
  omega

theorem foldl_applyLevel_conserves (ds : List Discount) (ps : List (Fin 16)) (s : Discounted) :
    (ps.foldl (applyLevel ds) s).left + (ps.foldl (applyLevel ds) s).given = s.left + s.given := by
  induction ps generalizing s with
  | nil => rfl
  | cons p ps ih => rw [List.foldl_cons, ih, applyLevel_conserves]

/-- What is left plus what was given is exactly the base: no subtraction was cut off at zero. -/
theorem applyDiscounts_conserves (base : Nat) (ds : List Discount) :
    (applyDiscounts base ds).left + (applyDiscounts base ds).given = base := by
  exact foldl_applyLevel_conserves ds (List.finRange 16) { left := base, given := 0 }

theorem applyLevel_perm {ds es : List Discount} (h : ds.Perm es) : applyLevel ds = applyLevel es := by
  funext s p
  have : levelAmount s.left (ds.filter (·.priority = p)) = levelAmount s.left (es.filter (·.priority = p)) := by
    unfold levelAmount
    rw [((h.filter _).map _).sum_nat]
  simp only [applyLevel, this]

theorem applyDiscounts_perm {ds es : List Discount} (h : ds.Perm es) (base : Nat) :
    applyDiscounts base ds = applyDiscounts base es := by
  unfold applyDiscounts
  rw [applyLevel_perm h]

theorem splitTax_sum (inclusive : Bool) (bp a : Nat) :
    (splitTax inclusive bp a).1 + (splitTax inclusive bp a).2
      = if inclusive then a else a + (splitTax inclusive bp a).2 := by
  cases inclusive with
  | false => simp [splitTax]
  | true =>
    have h : roundHalfUp (a * bpOne) (bpOne + bp) ≤ a :=
      roundHalfUp_le (by unfold bpOne; omega) (Nat.mul_le_mul_left a (Nat.le_add_right _ _))
    simp only [splitTax, ite_true]
    omega

theorem priceLine_total (inclusive : Bool) (l : Line) (share : Nat) :
    (priceLine inclusive l share).total
      = if inclusive then (priceLine inclusive l share).discounted
        else (priceLine inclusive l share).discounted + (priceLine inclusive l share).tax :=
  splitTax_sum inclusive l.taxBp (l.gross - share)

theorem sum_total (inclusive : Bool) (D S acc : Nat) (ls : List Line) :
    ((priceLines inclusive D S acc ls).map Priced.total).sum
      = if inclusive then ((priceLines inclusive D S acc ls).map Priced.discounted).sum
        else ((priceLines inclusive D S acc ls).map Priced.discounted).sum
          + ((priceLines inclusive D S acc ls).map Priced.tax).sum := by
  induction ls generalizing acc with
  | nil => cases inclusive <;> rfl
  | cons l ls ih =>
    simp only [priceLines, List.map_cons, List.sum_cons, ih, priceLine_total]
    cases inclusive <;> simp <;> omega

/-- The discount shares are a telescoping sum. -/
theorem sum_discount (inclusive : Bool) (D S acc : Nat) (ls : List Line) :
    upTo D S acc + ((priceLines inclusive D S acc ls).map Priced.discount).sum
      = upTo D S (acc + (ls.map Line.gross).sum) := by
  induction ls generalizing acc with
  | nil => simp [priceLines]
  | cons l ls ih =>
    have h := ih (acc + l.gross)
    have m := upTo_mono D S (Nat.le_add_right acc l.gross)
    simp only [priceLines, List.map_cons, List.sum_cons, priceLine] at *
    rw [← Nat.add_assoc acc, ← h]
    omega

/-- With `D ≤ S`, no line gets a share above its own gross, so nothing is lost when shares are subtracted. -/
theorem sum_discounted {D S : Nat} (h : D ≤ S) (inclusive : Bool) (acc : Nat) (ls : List Line) :
    ((priceLines inclusive D S acc ls).map Priced.discounted).sum
      + ((priceLines inclusive D S acc ls).map Priced.discount).sum = (ls.map Line.gross).sum := by
  induction ls generalizing acc with
  | nil => rfl
  | cons l ls ih =>
    have i := ih (acc + l.gross)
    have s := upTo_step_le h acc l.gross
    simp only [priceLines, List.map_cons, List.sum_cons, priceLine] at *
    omega

theorem splitPayment_sum (due : Nat) (ts : List Nat) : (splitPayment due ts).sum = due := by
  induction ts generalizing due with
  | nil => simp [splitPayment]
  | cons t ts ih =>
    simp only [splitPayment, List.sum_cons, ih]
    omega

/-! ### Ledger facts -/

def backSum (is : List Item) : Nat := (is.map Item.back).sum
def totalSum (is : List Item) : Nat := (is.map Item.total).sum

/-- `done ≤ qty`, and an item with no units is worth nothing. -/
def Item.Ok (i : Item) : Prop := i.done ≤ i.qty ∧ (i.qty = 0 → i.total = 0)

theorem Item.back_le {i : Item} (h : i.Ok) : i.back ≤ i.total := by
  rcases Nat.eq_zero_or_pos i.qty with hq | hq
  · simp [Item.back, upTo, hq]
  · calc i.back ≤ upTo i.total i.qty i.qty := upTo_mono _ _ h.1
      _ = i.total := upTo_all hq

theorem Item.back_full {i : Item} (h : i.Ok) (f : i.done = i.qty) : i.back = i.total := by
  rcases Nat.eq_zero_or_pos i.qty with hq | hq
  · simp [Item.back, upTo, hq, h.2 hq]
  · simp only [Item.back, f]; exact upTo_all hq

theorem refundItem_spec {is js : List Item} {k q a : Nat} (h : refundItem is k q = some (js, a)) :
    backSum js = backSum is + a ∧ totalSum js = totalSum is ∧ ((∀ i ∈ is, i.Ok) → ∀ j ∈ js, j.Ok) := by
  induction is generalizing k js a with
  | nil => simp [refundItem] at h
  | cons i is ih =>
    cases k with
    | zero =>
      simp only [refundItem] at h
      split at h
      · rename_i hq
        simp only [Option.some.injEq, Prod.mk.injEq] at h
        obtain ⟨rfl, rfl⟩ := h
        have m := upTo_mono i.total i.qty (Nat.le_add_right i.done q)
        refine ⟨?_, ?_, ?_⟩
        · simp only [backSum, List.map_cons, List.sum_cons, Item.back]; omega
        · simp [totalSum]
        · intro ok j hj
          rcases List.mem_cons.mp hj with rfl | hj
          · exact ⟨hq, (ok i (by simp)).2⟩
          · exact ok j (by simp [hj])
      · simp at h
    | succ k =>
      simp only [refundItem, Option.map_eq_some_iff] at h
      obtain ⟨⟨js', a'⟩, h', e⟩ := h
      simp only [Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      obtain ⟨h1, h2, h3⟩ := ih h'
      refine ⟨?_, ?_, ?_⟩
      · simp only [backSum, List.map_cons, List.sum_cons] at *; omega
      · simp only [totalSum, List.map_cons, List.sum_cons] at *; omega
      · intro ok j hj
        rcases List.mem_cons.mp hj with rfl | hj
        · exact ok _ (by simp)
        · exact h3 (fun x hx => ok x (by simp [hx])) j hj

theorem backSum_le {is : List Item} (ok : ∀ i ∈ is, i.Ok) : backSum is ≤ totalSum is := by
  induction is with
  | nil => simp [backSum, totalSum]
  | cons i is ih =>
    have a := Item.back_le (ok i (by simp))
    have b := ih fun x hx => ok x (by simp [hx])
    simp only [backSum, totalSum, List.map_cons, List.sum_cons] at *
    omega

theorem backSum_full {is : List Item} (ok : ∀ i ∈ is, i.Ok) (f : ∀ i ∈ is, i.done = i.qty) :
    backSum is = totalSum is := by
  induction is with
  | nil => simp [backSum, totalSum]
  | cons i is ih =>
    have a := Item.back_full (ok i (by simp)) (f i (by simp))
    have b := ih (fun x hx => ok x (by simp [hx])) (fun x hx => f x (by simp [hx]))
    simp only [backSum, totalSum, List.map_cons, List.sum_cons] at *
    omega

theorem refund_spec (L : Ledger) (r : Request) (ok : ∀ i ∈ L.items, i.Ok) :
    backSum (refund L r).1.items = backSum L.items + amountOf (refund L r).2
      ∧ totalSum (refund L r).1.items = totalSum L.items ∧ ∀ i ∈ (refund L r).1.items, i.Ok := by
  unfold refund
  split
  · exact ⟨rfl, rfl, ok⟩
  · rename_i items amount h
    have s := refundItem_spec h
    exact ⟨s.1, s.2.1, s.2.2 ok⟩

theorem refundAll_spec (L : Ledger) (rs : List Request) (ok : ∀ i ∈ L.items, i.Ok) :
    backSum (refundAll L rs).1.items = backSum L.items + refunded (refundAll L rs).2
      ∧ totalSum (refundAll L rs).1.items = totalSum L.items ∧ ∀ i ∈ (refundAll L rs).1.items, i.Ok := by
  induction rs generalizing L with
  | nil => exact ⟨rfl, rfl, ok⟩
  | cons r rs ih =>
    have a := refund_spec L r ok
    have b := ih (refund L r).1 a.2.2
    refine ⟨?_, ?_, ?_⟩
    · have e : refunded (refundAll L (r :: rs)).2
          = amountOf (refund L r).2 + refunded (refundAll (refund L r).1 rs).2 := by
        simp [refundAll, refunded]
      rw [e]
      show backSum (refundAll (refund L r).1 rs).1.items = _
      rw [b.1, a.1]; omega
    · exact b.2.1.trans a.2.1
    · exact b.2.2

end PaisaProof
