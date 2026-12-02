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
6. **"Website Anda" across the report** (agreed), and the cited-page job reads
   "Lengkapi halaman itu dengan alamat, jam buka, layanan, dan harga. Tulis
   sebagai teks biasa, bukan gambar." (his wording; "harga awal" offered).
7. **The competitor count is its own sentence** ("Sedangkan FDC ... disebut di
   43 dari 70 jawaban"); applied as "Sementara itu, {pesaing} disebut di
   {comp}." in the ChatGPT and map rules.
8. **"Tanpa menyebut nama klinik tertentu"** everywhere for unnamed questions
   (his "tanpa menspesifikkan nama kliniknya", in everyday words). Map rule
   title: "{klinik} hampir tidak muncul di peta Google saat kami mencari
   klinik gigi tanpa menyebut nama klinik tertentu".
9. **Insurance partners are "rekanan"**, not "mitra". **"Diseleksi" is not
   common**: "bisa disalin sebagai teks". **No colon in a paragraph**: a job
   reads "<apa> Lokasinya di <tempat>. Dianggap selesai kalau <syarat>."
   (`jobParagraph` in `rules.ts`).
10. His style example for the strength rule: "Ini modal bagus yang perlu
    dipertahankan"; applied with "kami bertanya ke ChatGPT" and "di X dari Y
    jawaban" (answers, not times).
11. **Use industry terms and explain them**: "schema markup" instead of "data
    terstruktur"; no assumption of a separate web team. The job names
    Schema.org Dentist in JSON-LD and is checked with the Schema Markup
    Validator.
12. **"Profil bisnis klinik Anda di Google"**, then "profil bisnis", instead of
    "profil Google".
13. **A picture of where the AI Overview appears** in the final report
    (screenshot or realistic illustration). Recorded for the design pass
    (DECISION_LOG 2026-12-01 item 10).
14. **Say the AI Overview does not always appear** (usually for complex
    questions, comparisons and how-to questions), then give our count.
15. **Initial version vs the GLM duo (round 2), Yasir's picks per rule:**
    - peta-absen: initial version.
    - chatgpt-jarang: meaning from the GLM duo (applied to both variants: "Saat kami mengajukan pertanyaan ke ChatGPT ..., {klinik} muncul dalam {own}. Sebagai pembanding, {pesaing} muncul dalam {comp}."); why stays initial.
    - chatgpt-jarang, cited-page job: the GLM duo's what and done_when ("Tulis semuanya sebagai teks biasa", "... di halaman itu bisa disalin sebagai teks").
    - harga-tanpa-halaman, meaning: Yasir's own wording ("judul atau URL-nya", "belum menggambarkan bahwa ada informasi harga di situ"), opening with the count of pages read ("Kami sudah membaca {read.of} halaman website Anda") so it does not read as every page.
    - jam-berbeda, title: the GLM duo's "Jam buka di website Anda tidak konsisten".
    - jam-berbeda, meaning: the GLM duo's version ending in Yasir's "jadi pastikan mana yang benar", with "atau tiap dokter" kept (the second version is often a doctor's schedule).
    - jam-berbeda, why: the initial version in Yasir's words ("... bisa menyebutkan informasi yang salah tentang klinik Anda").
    - jam-berbeda, job: the GLM duo's version (title "Samakan jam buka resmi di seluruh website dan profil bisnis di Google"); "termasuk hari Minggu dan hari libur" dropped with it, offered back; "identik" became "persis sama" (Yasir).
    - ai-kelompok-absen: meaning and why from the GLM duo. The shared price job is not changed yet (it holds Yasir's own wording and serves harga-tanpa-halaman too); asked.
    - data-terstruktur, meaning: the GLM duo's version with "informasi" for "fakta" (Yasir).
    - data-terstruktur, why: initial version.
    - data-terstruktur, job: the GLM duo's version.
    - teks-javascript: the GLM duo's version throughout (the weakening sentence for a cited site is kept as is).
    - logo-tanpa-teks, meaning: Yasir's wording, with "Menurut penilaian kami" kept instead of his "Menurut observasi kami" (it is a judgement, not an observation from the order; the PENILAIAN marker is checked by code).
    - logo-tanpa-teks: title, why and job from the GLM duo (meaning stays Yasir's own).
    - harga job: the GLM duo's version (price job shared with ai-kelompok-absen).
    - jam job: "termasuk hari Minggu dan hari libur" back in.
    - jam-berbeda: skipped when the other version is only on doctors' pages.
    - peta-absen why: "Menurut penilaian kami, kalau profil bisnis ..." (marked as judgement).
16. **2026-12-02, after a live Phase 6 order stopped with two jobs** (Nirmala
    Dental, ChatGPT already names it often): the strength rule
    `chatgpt-sering` carries the approved cited-page job ("Lengkapi halaman
    yang paling sering dikutip ChatGPT") when the cited-page fact exists.
    Written by Fable 5.2, reviewed by another Fable 5.2 (PASS). Rules v5.
