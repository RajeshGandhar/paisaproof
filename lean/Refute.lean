import PaisaProof.Props
open PaisaProof

/-- Prints the first generated order on which a theorem is false: `lean --run Refute.lean T1 5000`. -/
def main (args : List String) : IO UInt32 := do
  match args with
  | [name, fuel] =>
    match Props.refute name fuel.toNat! 7 0 with
    | none => IO.println "none"
    | some (n, o, rs) => IO.println s!"order {n}: {(repr o).pretty 100000} requests {(repr rs).pretty 100000}"
    return 0
  | _ => return 2
