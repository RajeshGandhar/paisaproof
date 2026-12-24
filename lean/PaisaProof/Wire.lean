import PaisaProof.Model
/-!
The line protocol between the engine and the TypeScript package: one order per line, natural numbers separated by
spaces. Decoding and encoding only; no amounts are decided here.
-/
namespace PaisaProof.Wire
open PaisaProof

def parseNats (s : String) : Except String (Array Nat) := do
  let mut out : Array Nat := #[]
  let mut cur : Option Nat := none
  for b in s.toUTF8 do
    if 48 ≤ b && b ≤ 57 then cur := some (cur.getD 0 * 10 + (b.toNat - 48))
    else if b = 32 || b = 10 || b = 13 then
      if let some c := cur then out := out.push c
      cur := none
    else throw "only natural numbers and spaces are allowed"
  if let some c := cur then out := out.push c
  return out

abbrev D := StateT Nat (ReaderT (Array Nat) (Except String))

def nat : D Nat := do
  let i ← get
  match (← read)[i]? with
  | some v => set (i + 1); return v
  | none => throw "the order ends too early"

def list (g : D α) : D (List α) := do
  let n ← nat
  if n > (← read).size then throw "a count is larger than the message"
  (List.replicate n ()).mapM fun _ => g

def discount : D Discount := do
  let kind ← match ← nat with
    | 0 => Kind.percent <$> nat
    | 1 => Kind.fixed <$> nat
    | _ => throw "unknown discount kind"
  let cap ← match ← nat with
    | 0 => pure none
    | c + 1 => pure (some c)
  let p ← nat
  if h : p < 16 then return { kind, cap, priority := ⟨p, h⟩ } else throw "priority must be below 16"

def message : D (Order × List Request) := do
  let taxInclusive ← match ← nat with
    | 0 => pure false
    | 1 => pure true
    | _ => throw "tax mode must be 0 or 1"
  let shipping ← nat
  let shippingTaxBp ← nat
  let lines ← list do return { unitPrice := ← nat, qty := ← nat, taxBp := ← nat }
  let discounts ← list discount
  let tenders ← list nat
  let requests ← list do return { item := ← nat, qty := ← nat : Request }
  if (← get) ≠ (← read).size then throw "the order has extra numbers"
  return ({ lines, discounts, taxInclusive, shipping, shippingTaxBp, tenders }, requests)

def decode (s : String) : Except String (Order × List Request) := do
  let a ← parseNats s
  return (← (message.run 0).run a).1

def encodePriced (a : Array Nat) (p : Priced) : Array Nat :=
  a ++ #[p.qty, p.gross, p.discount, p.discounted, p.net, p.tax, p.total]

def encodeList (a : Array Nat) (xs : List Nat) : Array Nat := (a.push xs.length).appendList xs

def encode (q : Quote) (rs : List (Option Receipt)) : String := Id.run do
  let mut a := #[q.subtotal, q.discount, q.tax, q.total, q.lines.length]
  for p in q.lines do a := encodePriced a p
  a := encodePriced a q.shipping
  a := encodeList a q.payments
  a := a.push rs.length
  for r in rs do
    a := match r with
      | none => a.push 0
      | some r => encodeList (a ++ #[1, r.amount]) r.toTenders
  let mut s := ""
  for v in a do s := (s ++ toString v).push ' '
  return s

end PaisaProof.Wire
