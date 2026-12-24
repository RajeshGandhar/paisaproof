# Interview notes (Hinglish)

## Yeh kaam kaise karta hai

1. Order ke saare paise ke rules Lean 4 mein likhe hain: [Model.lean](lean/PaisaProof/Model.lean). Paisa hamesha poora number hai (paise), float kahin nahi.
2. [Theorems.lean](lean/PaisaProof/Theorems.lean) mein proof hai ki yeh rules **har** order par sahi hain, sirf test kiye hue orders par nahi.
3. Usi Lean code se ek program compile hota hai. TypeScript package us program ko order bhejta hai aur jawab padhta hai. TypeScript mein daam ka koi hisaab nahi hai.
4. Fuzzer wahi order teen asli shops (Medusa, Vendure, EverShop) ke code ko bhi deta hai. Farq mile to order ko chhota karta hai aur uski class batata hai.
5. `verify.py` sab kuch dobara check karta hai.

**Sabse kaam ka idea, `upTo`:** paisa baantne ke liye har hisse ko alag round nahi karte. "Ab tak ka kul" nikaalte hain aur do kul ka farq lete hain. Isliye hisse jodne par hamesha poora paisa milta hai. Discount baantna aur refund, dono isi se hote hain.

## Paanch sabse mushkil faisle

1. **Total ko lines ka jod nahi banaya.** Agar definition hi "total = lines ka jod" hoti, to theorem khaali hota. Isliye total alag se nikalta hai, aur proof kehta hai ki dono barabar hain.
2. **"Total negative nahi hota" ko theek se likhna.** Natural number kabhi negative hota hi nahi, to yeh baat muft mein sach hai. Asli theorem signed number mein hai: subtotal minus discount zero ya zyada hai.
3. **Equal priority wale discounts ek hi base par lagte hain.** Ek ke baad ek lagate to rounding ki wajah se list ka order total badal deta. Yeh design ka faisla hai, proof uska faayda dikhata hai.
4. **Tode hue engine ko do baar fail hona hai.** Sirf proof toot jaaye to ho sakta hai proof hi kamzor tha. Isliye ek asli order bhi chahiye jis par theorem galat ho.
5. **Bug kise kahein.** Medusa ka 1.05 paisa bug nahi hai, uska likha hua rule hai. Bug tab bola jab shop ka apna rule toota: Vendure khud kehta hai "200 ka discount", par deta 187.72 hai.

## Das sawaal aur jawab

1. **Tests kaafi kyon nahi the?** Tests kuch examples dekhte hain. Proof har order ke liye hai. Phir bhi tests rakhe hain, kyunki compiler aur TypeScript wala hissa proof mein nahi aata.
2. **Proof par bharosa kyon karein?** Lean ka chhota kernel har proof check karta hai. Audit script dekhti hai ki `sorry` ya naya axiom nahi hai, aur `leanchecker` proof dobara chalata hai.
3. **Kya cheez prove nahi hui?** Tax rate sahi hai ya nahi, Lean compiler, line protocol, TypeScript package. Yeh SPEC-MAP mein saaf likha hai.
4. **Refund poora paisa kaise lautata hai?** 100 rupaye ki line mein 3 unit: refund 33.33, 33.33, 33.34. Har refund = naya kul minus purana kul. Teesre par kul poora 100 hai.
5. **Vendure ka bug kya hai?** Discount bina tax wala hai, par use tax wale daam ke hisaab se baanta jaata hai. 28% wali line ko 112.28 milta hai, par uska daam 100 hai. Bacha hua 12.28 gir jaata hai, doosri line ko nahi milta.
6. **Kaise pata ki galti aapke adapter ki nahi?** Poora Vendure server chalaya, uske Admin aur Shop API se order banaya, kuch badla nahi. Wahi galat total aaya. Package ki har file bhi npm wali file se milayi.
7. **EverShop ka bug kya hai?** Tax theek 0.145 hai, 0.15 hona chahiye. Computer mein `0.145 * 100` 14.499999999999998 banta hai, to 0.14 ho jaata hai. Isko poore shop par nahi chalaya, sirf uske Cart code par; yeh report mein likha hai.
8. **10 lakh orders wala check kya sabit karta hai?** Yeh ki order bhejne aur jawab padhne mein galti nahi hoti. Hisaab dono taraf wahi Lean code karta hai, to yeh hisaab ka saboot nahi hai. Hisaab ka saboot proofs hain.
9. **Rounding class mein bug chhup sakta hai?** Haan. Class sirf kehti hai ki rounding se itna farq ho sakta hai. EverShop ka bug isi class ke andar mila, jab ek product aur bina discount wale orders dekhe.
10. **AI ne banaya, to aapka kaam kya hai?** Yeh Claude Code se bana hai, README mein likha hai. Mera kaam hai har faisla samjhana, proof ka matlab batana aur live badlaav karke dikhana. Isliye interview se pehle Model.lean khud padhna zaroori hai.

## Demo mein teen live badlaav

Har badlaav ke baad `git checkout lean` se wapas le aao.

1. **Refund ko galat karo.** `Model.lean` ke `refundItem` mein `upTo i.total i.qty (i.done + q) - upTo i.total i.qty i.done` ki jagah `q * roundHalfUp i.total i.qty` likho. `cd lean`, phir `lake build PaisaProof.Theorems`: proof turant toot jaata hai.
2. **Discount ki seema hatao.** `levelAmount` mein `min base (...)` se `min base` hatao. `lake build PaisaProof.Props` chalao. Phir `lake env lean --run Refute.lean T4 3000` ek aisa order chhaapta hai jis par theorem galat hai.
3. **Web page par list ulti karo.** `node web/server.ts` chalao, "Reverse the list" dabao: total wahi rehta hai. Ab ek discount ki priority 1 karo: total badal sakta hai, kyunki ab dono ka base alag hai.
