# Yasir's feedback on the rule library's Indonesian (2026-12-01)

Collected from his comments on the rewrite review page
(https://claude.ai/artifact/MBvVVQpUtN8coLnBYVQh1R). Applied in the next
rewrite of `rules.ts`.

1. **Priority of the map rule is hard to understand.** "Daftar peta Google"
   means nothing to an owner, and the sentence makes people think. His
   version, used as the style anchor:
   > Saat orang mencari klinik gigi di Google tanpa menyebut nama klinik,
   > Google sering menampilkan peta berisi beberapa klinik di bagian atas.
   > Peta itu muncul di 51 dari 66 pencarian kami, tetapi Nirmala Dental tidak
   > muncul di sana sekali pun. Karena itu, kalau profil klinik Google Anda
   > dirapikan, itu bisa berdampak ke banyak hal sekaligus.
   Proposed last sentence (no vague promise): "Jadi, kalau profil Google
   klinik Anda dirapikan, perbaikan itu menyentuh banyak pencarian
   sekaligus." Pending: "peta" (explained in plain words) and the unit
   "pencarian" instead of "halaman" for the whole report.
2. **Job title flows better as** "Rapikan profil Google untuk setiap cabang
   di {area}" (same substance). A clinic with one location gets its own
   wording, not "setiap cabang".
3. **Delete openers that add nothing**, such as "Mulailah dari datanya."
4. **Hours job title.** Yasir proposed "Tetapkan satu jam buka yang sama untuk
   setiap cabang"; that changes the meaning (all branches the same hours).
   Offered instead: "Pastikan setiap cabang hanya punya satu jam buka"
   (preferred) or "Tetapkan satu jam buka resmi untuk setiap cabang". Waiting
   for his pick.
5. **Hours job title, settled:** "Pastikan jam buka klinik Anda jelas dan
   sama di website maupun profil Google" (Yasir's wording). "Tempat" was
   ambiguous (read as a branch); name the touchpoints. Pending: use "website
   Anda" instead of "situs Anda" across the report.
