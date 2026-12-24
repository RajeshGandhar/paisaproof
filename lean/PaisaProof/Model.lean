/-!
The whole engine: every definition that decides an amount, and nothing else. The executable is compiled from this
file, and the proofs in `Lemmas.lean` and `Theorems.lean` are about these same definitions.
-/
namespace PaisaProof

/-!
Money is a natural number of minor units (paise, cents). Every rounding in the engine is one of two functions here.
-/

/-- One hundred percent, in basis points. -/
def bpOne : Nat := 10000

/-- `n / d` rounded to the nearest whole number, halves up. -/
def roundHalfUp (n d : Nat) : Nat := (2 * n + d) / (2 * d)

/-- What the first `k` of `n` equal parts of `t` are worth: rounded down, from the running count.
Taking differences of this function is the only way the engine splits an amount. -/
def upTo (t n k : Nat) : Nat := t * k / n

/-!
Order discounts. Discounts of one priority are all computed on the same base and added up; the sum is limited to
that base; the next priority starts from what is left.
-/

inductive Kind where
  | percent (bp : Nat)
  | fixed (amount : Nat)
  deriving Repr, DecidableEq

/-- A discount or coupon. Priority 0 is applied first. `cap` limits what this one discount can give. -/
structure Discount where
  kind : Kind
  cap : Option Nat
  priority : Fin 16
  deriving Repr, DecidableEq

/-- What one discount asks for on a base, before the limit shared by its priority. -/
def Discount.ask (base : Nat) (d : Discount) : Nat :=
  let v := match d.kind with
    | .percent bp => roundHalfUp (base * bp) bpOne
    | .fixed a => a
  match d.cap with
  | none => v
  | some c => min v c

/-- What all discounts of one priority give together: never more than the base. -/
def levelAmount (base : Nat) (ds : List Discount) : Nat :=
  min base (ds.map (·.ask base)).sum

structure Discounted where
  left : Nat
  given : Nat
  deriving Repr, DecidableEq

def applyLevel (ds : List Discount) (s : Discounted) (p : Fin 16) : Discounted :=
  let a := levelAmount s.left (ds.filter (·.priority = p))
  { left := s.left - a, given := s.given + a }

def applyDiscounts (base : Nat) (ds : List Discount) : Discounted :=
  (List.finRange 16).foldl (applyLevel ds) { left := base, given := 0 }

/-!
Pricing an order: lines, the order discount spread over them, tax per line, shipping, split payment.
-/

structure Line where
  unitPrice : Nat
  qty : Nat
  taxBp : Nat
  deriving Repr, DecidableEq

structure Order where
  lines : List Line
  discounts : List Discount
  taxInclusive : Bool
  shipping : Nat
  shippingTaxBp : Nat
  /-- Amounts offered by each tender but the last. A final tender pays the rest. -/
  tenders : List Nat
  deriving Repr, DecidableEq

structure Priced where
  qty : Nat
  gross : Nat
  discount : Nat
  /-- `gross - discount`: contains tax if prices include tax. -/
  discounted : Nat
  net : Nat
  tax : Nat
  total : Nat
  deriving Repr, DecidableEq

def Line.gross (l : Line) : Nat := l.unitPrice * l.qty

/-- Net amount and tax of `a`, rounded once. -/
def splitTax (inclusive : Bool) (bp a : Nat) : Nat × Nat :=
  if inclusive then
    let net := roundHalfUp (a * bpOne) (bpOne + bp)
    (net, a - net)
  else (a, roundHalfUp (a * bp) bpOne)

def priceLine (inclusive : Bool) (l : Line) (share : Nat) : Priced :=
  let d := l.gross - share
  let nt := splitTax inclusive l.taxBp d
  { qty := l.qty, gross := l.gross, discount := share, discounted := d, net := nt.1, tax := nt.2, total := nt.1 + nt.2 }

/-- Prices lines in order. `D` is the order discount, `S` the order subtotal, `acc` the gross already seen.
Each share is a difference of running amounts, so the shares add up to `D`. -/
def priceLines (inclusive : Bool) (D S : Nat) : Nat → List Line → List Priced
  | _, [] => []
  | acc, l :: ls =>
    priceLine inclusive l (upTo D S (acc + l.gross) - upTo D S acc) :: priceLines inclusive D S (acc + l.gross) ls

/-- Each tender pays what it offers, up to what is still due. The last one pays the rest. -/
def splitPayment (due : Nat) : List Nat → List Nat
  | [] => [due]
  | t :: ts => min t due :: splitPayment (due - min t due) ts

structure Quote where
  subtotal : Nat
  discount : Nat
  tax : Nat
  total : Nat
  lines : List Priced
  shipping : Priced
  payments : List Nat
  deriving Repr, DecidableEq

/-- The headline total is computed from the headline numbers, not by adding up the lines.
That the two agree is theorem T1. -/
def quote (o : Order) : Quote :=
  let subtotal := (o.lines.map Line.gross).sum
  let s := applyDiscounts subtotal o.discounts
  let lines := priceLines o.taxInclusive s.given subtotal 0 o.lines
  let shipping := priceLine o.taxInclusive { unitPrice := o.shipping, qty := 1, taxBp := o.shippingTaxBp } 0
  let tax := (lines.map Priced.tax).sum + shipping.tax
  let total := if o.taxInclusive then s.left + o.shipping else s.left + o.shipping + tax
  { subtotal, discount := s.given, tax, total, lines, shipping, payments := splitPayment total o.tenders }

/-!
Refunds by quantity. Shipping is the last item, with quantity one. A request the ledger cannot honour is refused
and changes nothing.
-/

structure Item where
  qty : Nat
  total : Nat
  done : Nat
  deriving Repr, DecidableEq

structure Request where
  item : Nat
  qty : Nat
  deriving Repr, DecidableEq

/-- What has been paid back for an item so far. -/
def Item.back (i : Item) : Nat := upTo i.total i.qty i.done

/-- Refund `q` more units of item `k`: the difference of two running amounts, never `q` times a rounded unit price. -/
def refundItem : List Item → Nat → Nat → Option (List Item × Nat)
  | [], _, _ => none
  | i :: is, 0, q =>
    if i.done + q ≤ i.qty then
      some ({ i with done := i.done + q } :: is, upTo i.total i.qty (i.done + q) - upTo i.total i.qty i.done)
    else none
  | i :: is, k + 1, q => (refundItem is k q).map fun r => (i :: r.1, r.2)

/-- Pay `amount` out of the tenders' balances, first tender first. -/
def payOut : Nat → List Nat → List Nat
  | _, [] => []
  | amount, b :: bs => min amount b :: payOut (amount - min amount b) bs

structure Ledger where
  items : List Item
  balances : List Nat
  deriving Repr, DecidableEq

structure Receipt where
  amount : Nat
  toTenders : List Nat
  deriving Repr, DecidableEq

def refund (L : Ledger) (r : Request) : Ledger × Option Receipt :=
  match refundItem L.items r.item r.qty with
  | none => (L, none)
  | some (items, amount) =>
    let out := payOut amount L.balances
    ({ items, balances := List.zipWith (· - ·) L.balances out }, some { amount, toTenders := out })

def refundAll : Ledger → List Request → Ledger × List (Option Receipt)
  | L, [] => (L, [])
  | L, r :: rs =>
    let a := refund L r
    let b := refundAll a.1 rs
    (b.1, a.2 :: b.2)

def Quote.ledger (q : Quote) : Ledger :=
  { items := (q.lines ++ [q.shipping]).map fun p => { qty := p.qty, total := p.total, done := 0 }
    balances := q.payments }

def amountOf : Option Receipt → Nat
  | none => 0
  | some r => r.amount

/-- Total money paid back by a list of receipts. -/
def refunded (rs : List (Option Receipt)) : Nat := (rs.map amountOf).sum

/-- Units of item `k` asked for by a list of requests. -/
def asked (k : Nat) (rs : List Request) : Nat := ((rs.filter (·.item = k)).map Request.qty).sum

end PaisaProof
