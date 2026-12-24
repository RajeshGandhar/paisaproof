import PaisaProof.Model
/-! A seeded order generator. `packages/engine/src/gen.ts` draws the same orders, so the two sides can be compared. -/
namespace PaisaProof.Gen
open PaisaProof

abbrev G := StateM UInt32

/-- A number below `n`, from a linear congruential generator. -/
def next (n : Nat) : G Nat := modifyGet fun (s : UInt32) =>
  let s := s * 1664525 + 1013904223
  ((s >>> 8).toNat % n, s)

def pick (xs : Array Nat) : G Nat := return xs[← next xs.size]!

def many (n : Nat) (g : G α) : G (List α) := (List.replicate n ()).mapM fun _ => g

def rates : Array Nat := #[0, 0, 500, 1200, 1800, 2000, 2800, 825]
def scales : Array Nat := #[100, 1000, 100000, 10000000]

def line : G Line := do
  let scale ← pick scales
  let unitPrice ← next scale
  let qty ← next 13
  return { unitPrice, qty, taxBp := ← pick rates }

def discount : G Discount := do
  let isFixed ← next 2
  let kind ← if isFixed = 1 then Kind.fixed <$> next 20000 else Kind.percent <$> next 12001
  let capped ← next 3
  let cap ← if capped = 0 then some <$> next 3000 else pure none
  let p ← next 3
  return { kind, cap, priority := Fin.ofNat 16 p }

def order : G (Order × List Request) := do
  let inclusive ← next 2
  let free ← next 4
  let shipping ← if free = 0 then pure 0 else next 3000
  let shippingTaxBp ← pick rates
  let nLines := 1 + (← next 5)
  let lines ← many nLines line
  let discounts ← many (← next 4) discount
  let tenders ← many (← next 3) (next 50000)
  let requests ← many (← next 7) do
    let item ← next (nLines + 2)
    return { item, qty := ← next 6 : Request }
  return ({ lines, discounts, taxInclusive := inclusive = 1, shipping, shippingTaxBp, tenders }, requests)

end PaisaProof.Gen
