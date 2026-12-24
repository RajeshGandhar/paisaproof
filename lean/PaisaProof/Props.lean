import PaisaProof.Gen
/-!
The theorems again, as checks that run on one order. They use only `Model.lean`, never the proofs, so they can also
be run against a deliberately broken engine to find an order on which a theorem is false.
-/
namespace PaisaProof.Props
open PaisaProof

def signedTotal (o : Order) (q : Quote) : Int :=
  q.subtotal - q.discount + o.shipping + (if o.taxInclusive then 0 else (q.tax : Int))

/-- Every unit of every item, one at a time, last item first. -/
def oneByOne (o : Order) : List Request :=
  let items := (quote o).ledger.items
  ((List.range items.length).flatMap fun k => List.replicate (items[k]?.elim 0 Item.qty) { item := k, qty := 1 }).reverse

/-- `(theorem, holds on this order)`. -/
def check (o : Order) (rs : List Request) : List (String × Bool) :=
  let q := quote o
  let paid := q.payments.sum
  [ ("T1", (q.lines.map Priced.total).sum + q.shipping.total = q.total
      ∧ (q.lines.map Priced.discount).sum = q.discount ∧ paid = q.total),
    ("T2", refunded (refundAll q.ledger rs).2 ≤ paid ∧ refunded (refundAll q.ledger (oneByOne o ++ oneByOne o)).2 ≤ paid),
    ("T3", refunded (refundAll q.ledger (oneByOne o)).2 = paid),
    ("T4", (0 : Int) ≤ (q.subtotal : Int) - q.discount ∧ (q.total : Int) = signedTotal o q
      ∧ q.lines.all fun p => decide (p.discount ≤ p.gross)),
    ("T5", quote { o with discounts := o.discounts.reverse } = q) ]

/-- The first generated order on which theorem `name` fails, within `fuel` orders. -/
def refute (name : String) : Nat → UInt32 → Nat → Option (Nat × Order × List Request)
  | 0, _, _ => none
  | fuel + 1, s, n =>
    let ((o, rs), s) := Gen.order.run s
    if (check o rs).any fun c => c.1 == name && !c.2 then some (n, o, rs) else refute name fuel s (n + 1)

end PaisaProof.Props
