# Independent review: why the clinic report work keeps looping (12 December 2026)

## Status of this document. Read this first.

- This is **review input, not a decision and not a specification**. Nothing in
  it is approved. [`docs/NOW.md`](../NOW.md) and the approved specifications
  still govern. Do not implement any recommendation below until Yasir hands
  this document (or its merged successor) to you and says which items to do.
- It is **one of two planned reviews**. Reviewer 1 (Claude Fable, high effort)
  is done and is the basis of this document. Reviewer 2 (GPT-6.3-Astra, high
  effort, through Codex) stopped on an account usage limit before writing its
  findings. When it has run, its findings will be merged into this document,
  with agreements and disagreements marked.
- Both reviewers were read-only: no file edits, no paid model calls, no pushes.
- The words "Verified" and "Reported" below have a fixed meaning:
  - **Verified**: the session that wrote this document checked it directly in
    the repository on 12 December 2026.
  - **Reported**: reviewer 1 states it with a source; it was not re-checked.
    Check it before relying on it.

## 1. What Yasir wants (his words in this session, 12 December 2026)

These are constraints. They are not open for reinterpretation.

1. **Goal:** the website engine produces the clinic report by itself, from
   order to delivered report, at the quality Yasir expects. He will not
   supervise or edit reports one by one. Quote: "Saya mau laporan bisa
   diproduksi lewat engine di website. Idenya adalah saya punya produk yang
   berjalan sendiri dan saya fokus ke marketing."
2. **Quality gate:** a report passes only when Yasir reads it and says it
   meets his standard. He will not release below that standard. A code check,
   a model checker or a reviewer's "PASS" is never a substitute.
3. **Out of scope:** whether clinic owners will pay, showing reports to
   owners, pricing, sales. Quote: "Ngga usah ikut campur urusan pembuktian
   secara bisnis, fokus aja cari cara biar engine-nya bisa jalan menghasilkan
   laporan berkualitas." Do not propose these as next steps.
4. **His reading of the history:** the finish line did not move. Reports kept
   failing his standard, and that is why he kept asking for another round.

## 2. Terms used in this document

- **Recipe**: what the models are asked and in what order (investigator,
  writer, editor), plus the code that assembles the result. The recipe decides
  whether a report reads well.
- **Plumbing**: everything the website adds around the recipe: the order, the
  queue and timed steps, storage, the PDF, the email. Plumbing decides whether
  a report arrives. It does not decide whether it reads well.
- **Local program**: `scripts/clinic-replay/resep-emas.ts`
  (`npm run clinic:resep-emas`). It runs the whole recipe on one exported
  order with no person in the chain. It is **automatic, not manual work**. The
  only difference from the website is that the plumbing is not attached.
- **Evidence** (in this document): a report that Yasir has read and judged
  against his standard. It never means business or sales proof.
- **Gold standard**: the report Yasir accepted as the example to match, plus
  his written comments and edits on it.

## 3. The finding in one paragraph

The loop is caused by the order of work, not by a visible decline in the
agent. Each round, a recipe produced one good report on one clinic, and the
next step was days of building that recipe into the website. Only after the
build was the recipe tried on another case, where it failed on how the report
reads. That failure belonged to the recipe, not to the plumbing, so it could
have been found in about 13 minutes and about USD 5 with the local program,
before the build. Yasir's reading, the only real quality gate, has always been
the last and most expensive step.

## 4. Facts

### Verified

- The local program runs the full chain without a person: code builds the
  material, the investigator model writes the findings sheet, the writer model
  writes one draft, the editor model returns replacement pairs, code assembles
  the report, and a fact checker only writes flags to a separate file. No model
  holds or blocks anything. Source: header comment of
  `scripts/clinic-replay/resep-emas.ts` on `origin/laporan-pola-yasir`.
- The run Yasir judged "75-80% dari standar ideal saya, tapi saya mulai berani
  menjual ini" is the paid run of 8 December 2026 on saved Nirmala data. The
  last recipe commit before it is `05cd90a` (8 December). Source: `docs/NOW.md`
  and the branch history.
- After `05cd90a` the branch has 39 more commits, all dated 10 December, up to
  `31c9d99`. They put Yasir's comments of 8 and 10 December into the writing
  rules, the model prompts, the example shown to the models and the assembly
  code. Source: `git log origin/laporan-pola-yasir`.
- None of those 39 commits was run with a real model. PR #280's description
  says each round was "tanpa model, tanpa penyedia" and that the 8 December
  text "ditulis sebelum prompt ini". **So the recipe version now being ported
  to the website has never produced a report.** Nobody knows yet whether those
  changes raised or lowered the quality.
- On `main`, the gold recipe port so far (PRs #283 to #288) is marked "no
  caller yet": the engine does not call it.

### Reported by reviewer 1 (check before relying on them)

- Reports Yasir accepted came from: E5 Orange, 4 December (half manual);
  Nirmala, 5 December (agent path, from a saved sheet); Nirmala, 8 December
  (local program). No report from the website engine has been accepted. Spec
  029 spent about USD 26.3 with no report; the E5 batch about USD 6.74 with no
  report; AC-07 (7 December) failed on quality.
- The cheap test before building Spec 032 was removed on 5 December ("uji sesi
  sebelum membangun dihapus", `experiments/laporan-konsultan/m6-pendekatan/40-ringkasan-yasir.md`).
  Then 14 PRs in two days (#254 to #271), then AC-07 failed on quality.
- The Spec 032 design passed five rounds of model review and failed on Yasir's
  first reading ("kayak ditulis Claude").
- Since the 10 December decision: 8 PRs and about 21,700 new lines on `main`
  (code, tests, documents), none called by the engine yet.
- Four report paths live side by side in `src/lib/clinic-report/` (rules,
  E5, `fakta`, `emas/`), about 54,600 lines including tests.
- The 8 December run cost USD 4.73 in 13 minutes: about USD 3.42 for the
  investigator and about USD 1.3 for the writer and editor together.
- Yasir's comments on the report are mostly about how the message is
  delivered, not about the substance of the findings
  (`.agents/skills/laporan-klinik/references/komentar-yasir.md`).
- The local program discards every saved model answer whenever the commit
  changes (Spec 032 amendment, A6).
- The summed worst-case cost of the report half is USD 10.02 against the hard
  cap of USD 10 (PR #280), and the website cost gate for the gold recipe is
  not set yet.
- The 8 December report and its raw data are outside Git (`.clinic-fixtures/`).
- The port copies the recipe from commit `31c9d99`.

## 5. Root causes, in order of weight

1. **The recipe is built into the website before it is shown to work more
   than once.** One good report on one clinic is treated as proof of the
   recipe. That clinic's data was also the data used while tuning, so one pass
   does not show the recipe works on a clinic it has not seen.
2. **Yasir's reading comes last.** What gets measured first is what code can
   check: counts, references, timing, delivery. How the report reads is only
   judged after recipe and plumbing are both built and a paid website order
   has run.
3. **Good results are not repeatable.** (Reviewer 1 first called this "the
   finish line keeps moving". Yasir corrected it: the line did not move, the
   quality fell back. The corrected wording is the one that stands.)
4. **The recipe that passed was not frozen.** It was changed 39 times with no
   model run, and the changed version is the one being ported (see Verified).
   The changes were meant to close the gap Yasir described; their effect is
   unknown.
5. **"PASS" measures the wrong thing.** A reviewer's PASS means the code does
   what the plan says. It has repeatedly been followed by a failed order or a
   report Yasir rejected. Layers of review, long specifications and a long
   `NOW.md` cost time without catching a bad report.

## 6. Is the agent getting worse?

- Reviewer 1 found no sign of decline: the same pattern is present from early
  November. **Limit:** the local Git history is shallow (about 50 commits on
  `main`), session transcripts are not in the repository, and nothing in the
  repository shows whether the serving model changed. This question cannot be
  settled from the repository alone.
- Ranked explanation (reviewer 1's inference): first, the order of work and
  how it is steered; second, specific poor calls by the agent; third, the
  difficulty of the problem, which is real but smallest, because the data half
  and the findings sheet have been reliable since 5 December.
- Poor calls by the agent (Reported):
  - Chose the "references inside the prose" design for Spec 032 because code
    could check it, against a same-day objection, and did not send the
    writing rules and gold example to the writer.
  - PR #280 opens with "tidak ada tahanan baru untuk gaya" and a later round
    adds style holds, although Yasir said "tidak perlu terlalu mengikat".
  - Three review rounds, mutation tests and hash checks for a local tool
    labelled "Jangan digabung".
  - Cost estimates too low (USD 3.5 to 4.5 estimated, about USD 6 actual).
  - A code review of Spec 030 done by the same model that wrote the code.
- Done well by the agent (Reported): failures are recorded honestly; the 8
  December test ran with no agent intervention; the port is copied whole and
  compared byte for byte; on 5 and 7 December the agent proposed freezing the
  architecture and changing one thing per paid test, and that proposal was
  never decided.

## 7. The current plan

The plan in `docs/NOW.md`: finish porting the gold recipe into the website
engine, deploy it behind a switch, then run AC-08, one order by Yasir on a
never-tested clinic, hard cap USD 10.

- Porting is the right direction and matches Yasir's goal. Keep doing it.
- The weakness is the test. It changes three things at once: (a) the recipe
  version, which has never run; (b) the website plumbing for this recipe; (c)
  a new clinic with a new data half. If the report is bad, the cause cannot be
  separated, and the next round starts with guessing. Run as written, AC-08 is
  likely one more lap.

## 8. Recommendations

None is approved. Each names what it needs from Yasir.

**R1. Freeze the recipe and keep the reference.**
Tag the recipe commit that is ported. Keep the 8 December Nirmala report and
Yasir's edited version where the next session can find them (Git, unless the
data rules in `AGENTS.md` require restricted storage).
_Stop:_ changing prompts, writing rules or style holds without R5.
_Done when:_ the tag exists and both reference texts have a recorded location.
_Needs from Yasir:_ nothing.

**R2. Before the website test, run the current recipe on one or two
never-used clinics with the local program, and Yasir reads the result.**
This is the same automatic chain as the website will run. It is not manual
report-making and it does not replace the port; the port continues in
parallel. Its only purpose: learn in about 13 minutes whether the recipe
version being ported meets Yasir's standard on a clinic it has not seen. If it
does not, fix the recipe first, while a try still costs minutes.
_Stop:_ treating the finished port as the first moment the recipe can be
judged.
_Done when:_ each run has a report, Yasir's yes or no, and his comments
recorded.
_Needs from Yasir:_ his go-ahead for the paid runs (about USD 5 to 6 each),
and his agreement to change the 10 December decision that the next clinic test
runs only from the main website. When he first read this recommendation he
refused it, understanding it as manual supervision. After the explanation in
section 2 he said he understood. **He has not approved it.**

**R3. Split AC-08 into three steps, one change per step.**

1. Plumbing only: saved Nirmala data and saved model answers through the
   website engine to PDF and email. No model cost. Expected result: the same
   report as the local program gives.
2. Website order on a clinic whose report already passed with the local
   program (R2). Compare the two reports.
3. Website order on a clinic never used. This is AC-08 as planned.
   Write the expected result before each step.
   _Stop:_ running one paid test that changes recipe, plumbing and clinic
   together.
   _Done when:_ each step has a recorded result against its written expectation.
   _Needs from Yasir:_ agreement to the split; step 3 stays his own order.

**R4. Make a writing-only retry cheap.**
Keep the investigator's findings sheet for a clinic and rerun only the writer
and editor (about USD 1.3 instead of USD 4.73). Most of Yasir's comments are
about wording, so most fixes need only this part. Today the local program
throws away saved answers on every commit change.
_Stop:_ paying for the whole chain to test a wording change.
_Done when:_ one command reruns writer and editor on a saved sheet and prints
its cost.
_Needs from Yasir:_ nothing to build it; paid runs need his go-ahead.

**R5. No recipe change without a before-and-after report.**
Every change to a prompt, a writing rule or the example shown to the models
comes with two reports from the same saved data, old and new, and Yasir picks.
_Stop:_ merging recipe changes that were only checked "tanpa model".
_Done when:_ the PR for a recipe change links both reports and Yasir's choice.
_Needs from Yasir:_ a few minutes of reading per change. Batch changes so he
reads rarely.

**R6. Treat PASS as a code result only, and cut the ceremony.** (lowest
priority)
Keep layered model review for money, security and personal data. For report
text and local tools, one review is enough. Shorten `docs/NOW.md` to what
governs today. After AC-08 passes, remove the report paths that are switched
off.
_Stop:_ reporting PASS as if it said anything about report quality.
_Done when:_ status reports state report quality only as "Yasir read it: yes
or no".
_Needs from Yasir:_ agreement before any path is removed.

**Also check:** the worst-case cost of USD 10.02 against the USD 10 hard cap,
and the missing website cost gate for the gold recipe. As reported, a full
order could stop at the cap before it finishes.

## 9. Withdrawn

Reviewer 1's original text also recommended offering three reports to clinic
owners at full price and judged "sellable" by market response. Yasir ruled
this out of scope (section 1, item 3). It is withdrawn. Where the appendix
mentions owners, payment, the manual pilot or G1, ignore it.

## 10. Not established

- Whether the recipe version being ported is better or worse than the 8
  December version.
- Whether the 8 December result can be repeated on any other clinic.
- Whether an export of a new clinic's order can be read by the local program
  without changes.
- History before November, other than through `docs/DECISION_LOG.md`.
- The quality of the 8 December report itself: it is outside Git and neither
  reviewer read it.
- Reviewer 2's view. Its only note before it stopped: the report Yasir
  approved was made on 8 December, and the writing rules and report shape
  changed after that. It was checking which parts had been retested.

## Appendix: reviewer 1's original text (Indonesian, unedited)

Kept as the record of what the review found. **Sections 1 to 10 above govern
wherever this appendix differs**, in particular on the points in section 9 and
on root cause 3. `[T]` means observed in the repository, `[I]` means the
reviewer's inference.

### 1. Penilaian singkat

Saya tidak menemukan tanda bahwa mutu agen menurun. Yang berputar adalah urutan kerjanya. Sejak 8 Desember sudah ada satu resep yang menghasilkan laporan yang Yasir "mulai berani menjual" [T]. Namun, setiap kali sebuah laporan cukup baik, langkah berikutnya selalu membangun mesin, bukan mengulang resep itu di klinik kedua atau menunjukkannya ke pemilik klinik. Mutu baca, satu-satunya ukuran yang dipakai Yasir, selalu diuji paling akhir dan paling mahal. Resep yang lulus itu pun sudah diubah tanpa pernah dijalankan lagi. Rencana sekarang menguji tiga hal baru dalam satu pesanan, jadi kalau gagal, sebabnya tidak bisa dipisahkan. Diagnosis serupa sudah ditulis pada 5 dan 7 Desember dan tidak dijalankan. Yang kurang bukan analisis, melainkan keputusan untuk berhenti membangun sebelum ada bukti.

### 2. Bagaimana laporan dibuat hari ini

- **Paruh data, di website.** Kode membaca situs klinik, mengajukan 18 pertanyaan masing-masing 5 kali ke ChatGPT dan Google, lalu menghitung semua angka. Bagian ini andal, 180 dari 180 jawaban terkumpul [T, `experiments/laporan-konsultan/m4/41-kesimpulan-batch-nirmala.md`].
- **Paruh laporan, "resep emas".** Opus menulis lembar temuan (9 panggilan), GLM menulis naskah (5), dan Opus menyunting (2). Kode lalu memasang tabel, kotak "Cara kerja audit ini", dan lampiran. Pemeriksa fakta hanya memberi tanda. Biayanya USD 4,73 dalam 13 menit [T, Spec 032 A6 dan A7]. Resep ini **hanya alat lokal**, yaitu `scripts/clinic-replay/resep-emas.ts` di cabang `laporan-pola-yasir` (PR #280, draf).
- **Di `main`.** Empat jalur laporan hidup berdampingan di `src/lib/clinic-report/` (sekitar 54.600 baris). Ada jalur aturan (Spec 030), E5 (031, ditutup), `fakta` (032, mati sejak 7 Desember), dan `emas/` hasil porting, yang belum dipanggil mesin (PR #283 sampai #288, "no caller yet") [T].
- **Yang pernah menghasilkan laporan yang diterima Yasir.** E5 Orange 4 Desember (setengah manual), Nirmala 5 Desember (jalur agen, USD 0,69 dari lembar tersimpan), dan Nirmala 8 Desember (alat lokal). Dari mesin website belum ada satu pun. Spec 029 menghabiskan USD 26,3 tanpa laporan, batch E5 USD 6,74 tanpa laporan, dan AC-07 gagal pada mutu [T, `DECISION_LOG.md` 30 November, 5 dan 7 Desember].
- Belum ada pemilik klinik yang melihat laporan. G1 masih "Not started" [T, `docs/PAYING_CUSTOMER_PLAN.md`].

### 3. Akar masalah

**1. Urutannya terbalik, mesin dulu dan bukti belakangan.** Pilot manual lima pesanan diputuskan 26 November, lalu disisihkan 28 November demi "build into the website now". Pada 5 Desember, uji murah sebelum membangun Spec 032 dihapus ("uji sesi sebelum membangun dihapus", `m6-pendekatan/40-ringkasan-yasir.md`). Hasilnya 14 PR dalam dua hari (#254 sampai #271), lalu AC-07 gagal pada mutu. Pada 10 Desember pola itu berulang, karena uji klinik berikutnya harus "dari website utama, bukan alat lokal". Hasilnya sejauh ini 8 PR dan sekitar 21.700 baris baru di `main` dalam dua hari, belum satu pun dipanggil mesin [T]. Kedua keputusan itu diambil Yasir dari pilihan yang disodorkan agen [I].

**2. Mutu baca tidak pernah menjadi gerbang pertama.** Yang diukur adalah yang mudah dicek kode, yaitu hitungan, rujukan, waktu, dan pengiriman. Spec 032 mengakuinya sendiri (A3 butir 3). Rancangan "rujukan di dalam prosa" dipilih karena "82% angka tidak bisa dicocokkan otomatis" (`m6-pendekatan/30-pendekatan.md`). Pilihan itu melawan keberatan Fable dan saran peta risiko pada hari yang sama (`m4/40-kesimpulan.md`). Aturan tulis dan contoh emas pun tidak ikut dikirim ke penulis. Rancangan itu lulus lima putaran tinjauan model, lalu gagal pada bacaan pertama Yasir ("kayak ditulis Claude") [T]. Sampai hari ini "bagus" hanya berarti contoh emas (menurut Yasir "hanya 80%"), 359 baris aturan tulis, dan jawaban "ya" dari Yasir. Cara murah untuk mengukurnya belum ada [T].

**3. Garis finis terus bergeser.** Yasir sudah berkata "ya" empat kali. Pada 1 Desember ia mau mengirim versi aturan ke klinik yang membayar (AC-01). Pada 4 Desember, "Saya suka hasilnya". Pada 5 Desember, "Sudah cukup bagus". Lalu 8 Desember. Tidak satu pun dikirim ke klinik [T]. Komentarnya sendiri "mayoritas tentang cara delivery pesan. Substansinya sudah ada semua" (`komentar-yasir.md`). Sisa 20 sampai 25% itu suntingan bahasa, yang sudah Yasir kerjakan sendiri di Google Docs. Itu tidak perlu menjadi kode sebelum penjualan pertama [I].

**4. Resep yang lulus tidak dibekukan.** Sesudah jalan 8 Desember (commit `05cd90a`) ada 39 commit dan 5.366 baris tambahan. Teks perintah (prompt) untuk penyelidik, penulis, dan penyunting berubah, begitu juga contoh emas yang ditunjukkan ke model. Semuanya "tanpa model, tanpa penyedia". PR #280 menulis sendiri bahwa naskah 8 Desember "ditulis sebelum prompt ini" [T]. Jadi, yang sedang di-porting adalah versi yang belum pernah menghasilkan satu laporan pun [I]. Laporan 8 Desember dan data mentahnya juga berada di luar Git (`.clinic-fixtures/`) [T].

**5. Upacara menggantikan hasil.** Aturan gabungnya "merge kalau Fable bilang PASS". Pemeriksa Qwen "terbukti" 28 dari 28 pada kesalahan yang ditanam, lalu pada data nyata terlalu galak sekaligus bocor. PR #249 PASS, lalu pesanan pertama mati karena salah taksir biaya. PR #250 PASS, lalu penghematannya menciptakan tanda palsu. `docs/NOW.md` sepanjang 512 baris dengan lapisan "bullet ini yang berlaku", dan Spec 032 sepanjang 1.623 baris [T].

### 4. Soal kekhawatiran "agen menurun"

Polanya sama sejak awal November, jadi saya tidak melihat penurunan [I]. Penjelasan terkuat adalah cara kerja disetir (b). Penilaian agen (a) ikut menyumbang. Sulitnya masalah (c) nyata, tetapi paling kecil, karena data dan lembar temuan sudah andal sejak 5 Desember.

Keputusan buruk agen yang konkret [T]:

- Rancangan rujukan di dalam prosa (akar 2).
- PR #280 dibuka dengan "tidak ada tahanan baru untuk gaya", lalu babak 3 menambah tahanan (H3 dan H8). Padahal Yasir berkata "tidak perlu terlalu mengikat". Ini kelas kegagalan yang sama dengan risiko R7 pada 5 Desember, yaitu laporan tertahan karena kosmetik.
- Tiga babak tinjauan, uji mutasi, dan kesamaan SHA untuk alat lokal berlabel "Jangan digabung". Juga pembekuan prompt E5 dengan hash (#286) untuk resep yang tidak pernah mengirim laporan.
- Taksiran biaya USD 3,5 sampai 4,5, nyatanya sekitar USD 6. Anggaran putaran USD 5, terpakai 6,76.
- Tinjauan kode Spec 030 oleh "Opus (high)", model yang sama dengan penulisnya.

Ada juga yang dikerjakan agen dengan baik. Kegagalan dicatat jujur, uji 8 Desember dirancang tanpa campur tangan agen, dan porting disalin utuh lalu dibandingkan bita demi bita.

Agen pun sudah menyarankan arah yang benar pada 5 Desember (bekukan arsitektur, satu perubahan per uji berbayar, pilot manual), tetapi "Yasir belum memutuskan rencana ini" (`docs/briefs/laporan-klinik-e5-serah-terima.md`). Tinjauan 7 Desember (PR #274, draf) menyarankan menjual ke 3 sampai 5 pemilik dalam 14 hari. Itu juga belum dijalankan.

### 5. Penilaian atas rencana saat ini

Porting itu sendiri wajar dan sudah lebih dari separuh jalan. Kelirunya ada di dua tempat. Porting dijadikan syarat untuk bukti berikutnya, dan ujinya mengubah tiga hal sekaligus. Ketiganya adalah prompt baru yang belum pernah jalan, mesin baru (cron, basis data, PDF, lampiran terpisah, email), dan klinik baru beserta paruh datanya. Padahal aturan 5 Desember berbunyi "satu perubahan per uji berbayar". Angka gerbang biaya resep emas di website juga belum ditetapkan, sementara jumlah batas terburuk paruh laporan sudah USD 10,02 terhadap batas keras USD 10 (PR #280) [T]. Dijalankan apa adanya, rencana ini satu putaran lagi [I].

### 6. Rekomendasi

1. **Bekukan resep dan simpan acuannya.** Selesai bila commit resep diberi tanda, dan laporan Nirmala 8 Desember beserta versi suntingan Yasir tersimpan sebagai acuan. _Berhenti_ mengubah prompt atau menambah aturan dan tahanan gaya di kode tanpa perbandingan berdampingan yang dibaca Yasir.
2. **Minggu ini, dua klinik baru lewat alat lokal.** Biayanya sekitar USD 6 per klinik, dengan izin Yasir. Ini meminta Yasir membuka lagi keputusan 10 Desember. Selesai bila ada dua laporan, jawaban ya atau tidak untuk masing-masing, dan catatan menit suntingannya. _Berhenti_ menunggu porting untuk bukti kedua.
3. **Tawarkan tiga laporan itu ke pemiliknya dengan harga penuh.** Selesai bila tiga pemilik menerima laporan dan jawabannya tercatat (membayar atau tidak, apa yang dikerjakan). _Berhenti_ menilai "layak jual" hanya dari selera di dalam.
4. **Pecah AC-08 menjadi tiga anak tangga.** Pertama, putar ulang gratis di mesin sampai PDF dan email dengan jawaban tersimpan. Kedua, satu pesanan website dari data klinik yang sudah lulus secara lokal, dibandingkan dengan laporan lokalnya. Ketiga, klinik baru. Hasil yang diharapkan ditulis sebelum setiap anak tangga. _Berhenti_ menjalankan satu uji yang mengubah banyak hal.
5. **Jadikan mutu baca gerbang pertama yang murah.** Simpan lembar penyelidik (USD 3,42 dari 4,73), supaya perubahan penulis dan penyunting bisa diuji sekitar USD 1,3. Selesai bila setiap perubahan prompt datang dengan dua versi yang Yasir baca. _Berhenti_ menguji mutu sesudah semua uang keluar.
6. **Pangkas upacara.** Tinjauan model berlapis hanya untuk uang, keamanan, dan data pribadi. `NOW.md` di bawah 100 baris. Satu halaman "yang berlaku sekarang" menggantikan A1 sampai A11. Sesudah AC-08 lulus, hapus jalur analis, E5, dan rujukan. _Berhenti_ menggelar tiga babak tinjauan untuk teks atau alat lokal.

### 7. Hal yang tidak bisa saya pastikan

- Riwayat Git di mesin ini hanya 50 commit terakhir. Pola sebelum November saya baca dari `DECISION_LOG.md` dan tinjauan di PR #274.
- Laporan 8 Desember tidak ada di Git, jadi mutunya tidak saya nilai sendiri.
- Saya tidak menjalankan tes atau model apa pun.
- Transkrip sesi tidak ada di repo. Saya tidak tahu apakah agen membantah keputusan 5 dan 10 Desember, atau apakah modelnya berubah.
- Apakah ekspor pesanan klinik baru langsung bisa dibaca alat lokal perlu dicek dulu.
- Apakah pemilik klinik mau membayar Rp249.000. Datanya belum ada sama sekali.
