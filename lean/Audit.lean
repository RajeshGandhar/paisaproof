import PaisaProof
/-! Lists what each promised theorem rests on. `tools/audit.py` reads this output. -/
open PaisaProof
#print axioms line_shares_add_up
#print axioms discount_shares_add_up
#print axioms payments_add_up
#print axioms refunds_never_exceed_paid
#print axioms tenders_conserved
#print axioms full_refund_returns_paid
#print axioms full_refund_any_order
#print axioms total_never_negative
#print axioms line_discount_le
#print axioms discount_order_irrelevant
