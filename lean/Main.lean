import PaisaProof.Wire
import PaisaProof.Props
open PaisaProof

/-- One answer per input line. An empty line asks for everything so far to be sent. -/
partial def serve (inp out : IO.FS.Stream) (buf : String) : IO Unit := do
  let line ← inp.getLine
  if line.isEmpty then
    out.putStr buf; out.flush
  else if line = "\n" || line = "\r\n" then
    out.putStr buf; out.flush
    serve inp out ""
  else
    let ans := match Wire.decode line with
      | .error e => "! " ++ e
      | .ok (o, rs) =>
        let q := quote o
        Wire.encode q (refundAll q.ledger rs).2
    serve inp out ((buf ++ ans).push '\n')

def commas (xs : List Nat) : String := ",".intercalate (xs.map toString)

def priced (p : Priced) : String :=
  s!"qty={p.qty} gross={p.gross} discount={p.discount} discounted={p.discounted} net={p.net} tax={p.tax} total={p.total}"

/-- An order and its answer with every field named. It shares no code with `Wire`, so it can catch a mix-up there. -/
def describe (o : Order) (rs : List Request) : String :=
  let q := quote o
  let ls := o.lines.map fun l => s!"{l.unitPrice}x{l.qty}@{l.taxBp}"
  let ds := o.discounts.map fun d =>
    (match d.kind with | .percent b => s!"percent {b}" | .fixed a => s!"fixed {a}")
      ++ (match d.cap with | none => " uncapped" | some c => s!" cap {c}") ++ s!" priority {d.priority.val}"
  let back := (refundAll q.ledger rs).2.map fun
    | none => "refused"
    | some r => s!"{r.amount}<{commas r.toTenders}>"
  let asks := rs.map fun r => s!"{r.item}*{r.qty}"
  "|".intercalate
    ([s!"inclusive={o.taxInclusive} shipping={o.shipping}@{o.shippingTaxBp}"] ++ ls ++ ds
      ++ [s!"tenders={commas o.tenders}", " ".intercalate asks,
        s!"subtotal={q.subtotal} discount={q.discount} tax={q.tax} total={q.total}"]
      ++ q.lines.map priced ++ [s!"shipping {priced q.shipping}", s!"payments={commas q.payments}", " ".intercalate back])

def selftest (out : IO.FS.Stream) : Nat → UInt32 → IO Unit
  | 0, _ => out.flush
  | n + 1, s => do
    let ((o, rs), s) := Gen.order.run s
    out.putStrLn (describe o rs)
    selftest out n s

def main (args : List String) : IO UInt32 := do
  let out ← IO.getStdout
  match args with
  | ["serve"] => serve (← IO.getStdin) out ""; return 0
  | ["selftest", seed, n] => selftest out n.toNat! (UInt32.ofNat seed.toNat!); return 0
  | _ => IO.eprintln "usage: engine serve | engine selftest <seed> <count>"; return 2
