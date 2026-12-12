# Independent review: why the clinic report work keeps looping (12 December 2026)

## Status of this document. Read this first.

- This is **review input, not a decision and not a specification**. Nothing in
  it is approved. [`docs/NOW.md`](../NOW.md) and the approved specifications
  still govern. Do not implement any recommendation below until Yasir hands
  this document to you and says which items to do.
- It merges **two independent reviews**, both read-only (no file edits, no
  paid model calls, no pushes):
  - **Reviewer F**: Claude Fable, high effort. Original text in Appendix A.
  - **Reviewer A**: GPT-6.3-Astra, high effort, through Codex. It worked on a
    copy of `main` (`f787002`) without reviewer F's text and was told not to
    read it. It was given Yasir's constraints in section 1; reviewer F was
    not, which explains part of the difference. Original text in Appendix B.
- Sections 1 to 10 are the merged result and govern wherever an appendix
  differs.
- The words "Verified" and "Reported" have a fixed meaning:
  - **Verified**: the session that wrote this document checked it directly in
    the repository on 12 December 2026.
  - **Reported**: a reviewer states it with a source; it was not re-checked.
    Check it before relying on it. "(F)" or "(A)" names the reviewer.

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

Items 1 and 2 pull against each other: Yasir is the only quality gate, and he
must not become a permanent step in production. Section 8, M6 is about that.

## 2. Terms used in this document

- **Recipe**: what the models are asked and in what order (investigator,
  writer, editor), plus the code that assembles the result. The recipe decides
  whether a report reads well.
- **Findings sheet**: the investigator model's output, the first model step
  of the recipe. The writer works from it.
- **Plumbing**: everything the website adds around the recipe: the order, the
  queue and timed steps, storage, the PDF, the email. Plumbing decides whether
  a report arrives. It does not decide whether it reads well.
- **Local program**: `scripts/clinic-replay/resep-emas.ts`
  (`npm run clinic:resep-emas`). It runs the whole recipe on one exported
  order with no person in the chain. It is **automatic, not manual work**. The
  only difference from the website is that the plumbing is not attached.
- **Evidence** (in this document): a report that Yasir has read and judged
  against his standard. It never means business or sales proof.
- **Free test**: a run on saved data and saved model answers. No model cost.
- **AC-08**: the planned test in Spec 032's amendment: one order by Yasir on
  the deployed `main`, on a clinic never tested, hard cap USD 10.

## 3. The finding in one paragraph

Both reviewers reach the same core finding by different routes. The team keeps
proving that a part works and then keeps building, before anyone knows whether
the whole report meets Yasir's standard. So the failure that matters, how the
report reads and whether its conclusions are right, shows up last, after the
most work and money. "Better than the previous version", "the checker passed"
and "the reviewer said PASS" have each been treated as if they meant "meets
Yasir's standard". They do not. Two results have never been achieved together:
on 2 December the website delivered two reports and Yasir was disappointed by
them; on 8 December the local program made one report he accepted, and it did
not go through the website.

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
  last recipe commit before it is `05cd90a`. Source: `docs/NOW.md` and the
  branch history.
- After `05cd90a` the branch has 39 more commits, all dated 10 December, up to
  `31c9d99`. They put Yasir's comments of 8 and 10 December into the writing
  rules, the model prompts, the example shown to the models and the assembly
  code. None was run with a real model: PR #280 says each round was "tanpa
  model, tanpa penyedia" and that the 8 December text "ditulis sebelum prompt
  ini". **So the recipe version now being ported to the website has never
  produced a report.** Both reviewers noticed this independently.
- On `main`, the gold recipe port (PRs #283 to #288) is marked "no caller
  yet": the website's order runner does not call it.
- In the 8 December report, 63% of the 465 sentences are identical to the
  findings sheet. Source: Spec 032 amendment, `SPEC.md` line 326. So most of
  the report's text is decided by the investigator, not by the writer.
- The gold recipe's fact checker caught 21 of 32 wrong sentences in its frozen
  test. Source: Spec 032 `SPEC.md` lines 196 and 1354.
- Spec 032 makes Yasir the last guard for interpretation: he reads every
  report before it is sent ("Pagar terakhir untuk tafsir adalah Yasir",
  `SPEC.md` line 172). The engine code also allows the status "SIAP DIBACA
  (TANPA PENYUNTING)" (`src/lib/clinic-report/emas/siap.ts`).

### Reported (check before relying on them)

- (A) Four report paths and their state: rules (Spec 030) delivered Damessa
  and Orange on 2 December and Yasir was disappointed; E5 (Spec 031) never
  delivered and is closed to new orders; `fakta` (Spec 032 as first written)
  failed on quality on 7 December and is switched off; gold recipe not wired.
- (F) Reports Yasir accepted came from E5 Orange, 4 December (half manual);
  Nirmala, 5 December (agent path); Nirmala, 8 December (local program).
- (A) Spec 030's acceptance asked Yasir to read the report. What happened:
  he judged rule sentences one by one and chose from Claude's summary. Claude's
  own note: "belum ada yang membaca laporan utuh sebagai pembaca sebelum
  laporan ini terkirim ke klinik"
  (`experiments/laporan-konsultan/konsultasi/2-claude.md`, part 8).
- (A) On 9 November, Spec 025 was marked passed because Yasir preferred the
  new version in two blind comparisons, while the same record says he still
  found the writing unpleasant to read.
- (A) The approach to making the report was replaced on 28 November (Spec
  029), 30 November (030), 4 December (031), 5 December (032) and 8 to 10
  December (gold recipe). 31 PRs merged from 5 to 11 December, 28 of them for
  the clinic report.
- (A) On 7 December all 137 fact references resolved, yet the report said nine
  answers gave Nirmala's braces price when seven did; two only contained the
  same number. The report also had no main recommendation.
- (A) On 4 December the automatic checks found nothing on Nirmala and 20
  sampled numbers and quotes matched; a second reader then found three errors
  of substance.
- (A) (F) Paid tests that produced no report: about USD 26.30 on the first
  three Spec 029 orders, about USD 6.74 on three E5 Nirmala tries. A free
  five-minute check then found the engine would have rejected a report Yasir
  had accepted because an appendix heading was numbered.
- (A) (F) The `fakta` writer on 7 December was not given the writing rules or
  the gold example. Its recommendation paragraphs averaged 112 words; the gold
  example's average 21.
- (F) The cheap test before building Spec 032 was removed on 5 December; 14
  PRs followed in two days; then AC-07 failed on quality. The design had
  passed five rounds of model review.
- (F) The 8 December run cost USD 4.73: about USD 3.42 for the investigator,
  about USD 1.3 for writer and editor together.
- (F) The local program discards every saved model answer whenever the commit
  changes.
- (F) The summed worst-case cost of the report half is USD 10.02 against the
  hard cap of USD 10 (PR #280), and the website cost gate for the gold recipe
  is not set yet.
- (A) The port's tests (`scripts/clinic-replay/emas-prompt.spec.ts`,
  `emas-rakit.spec.ts`) compare the engine's output with the local program's.
  Nirmala uses saved answers; Orange uses made-up answers.
- (F) The 8 December report and its raw data are outside Git
  (`.clinic-fixtures/`).

## 5. Root causes, in order of weight

1. **The wrong measure gets passed.** (A's first cause; F's second and fifth.)
   A blind comparison win, a resolved reference, a matched sample, a checker's
   silence or a reviewer's PASS has stood in for "Yasir read the whole report
   and it meets his standard". Yasir's reading comes last, after recipe and
   plumbing are both built.
2. **The way the report is made is replaced too fast.** (A's second; F's
   first and fourth.) Five approaches in two weeks. Each fix for number
   accuracy also changed how the writer thinks and words things, so quality
   already reached was lost and had to be found again. A recipe that passed
   once was built in, or changed, before it was shown to pass a second time.
3. **The engine checks numbers better than it checks meaning.** (A only.) A
   count can be exactly right and the sentence still wrong, because the number
   is attached to the wrong thing. Most of the report's text comes straight
   from the findings sheet, so errors of meaning start there. More checkers or
   more rules after the writer do not fix this.
4. **Problems are found with paid tests that a free test would have found.**
   (Both.) A long chain of steps hides the second problem behind the first, so
   each paid round shows one new surprise.
5. **Yasir's standard is written down but not guarded when the engine
   changes.** (A's fifth; F's third as corrected by Yasir.) The gold example,
   his 89 recorded comments and the writing rules exist. There is no cheap,
   fixed way to see that a change has thrown away something he liked. Good
   results therefore do not repeat.

## 6. Is the agent getting worse?

- **Both reviewers: no basis in the repository to conclude sabotage or a
  decline over time.** Both also say the repository cannot settle it: there is
  no controlled comparison of the model, no session transcripts, and nothing
  that shows whether the serving model changed.
- **Both rank the explanations the same way:** first, how the work is set up
  and decided; second, specific poor calls by the agent; third, the difficulty
  of the problem.
- Poor calls by the agent (Reported):
  - (A) Gave the Google map finding a weight of 90 because the map appears
    often, so a report about AI answers opened with the map. Claude records it
    as its own choice (`konsultasi/2-claude.md` part 1,
    `src/lib/clinic-report/rules.ts`).
  - (A) PR #250 cut the checker's material to save cost. The checker then
    judged quotes without the source list and held a report for errors that
    were not there.
  - (A) (F) Built the `fakta` path through a series of PRs without giving the
    writer the gold example or the writing rules. Reading the writer's
    instructions before paying for a test would have shown it.
  - (F) PR #280 opens with "tidak ada tahanan baru untuk gaya" and a later
    round adds style holds, although Yasir said "tidak perlu terlalu
    mengikat".
  - (F) Three review rounds, mutation tests and hash checks for a local tool
    labelled "Jangan digabung".
  - (F) Cost estimates too low (USD 3.5 to 4.5 estimated, about USD 6 actual).
  - (F) A code review of Spec 030 done by the same model that wrote the code.
- Done well by the agent (Reported, both): failures and its own mistakes are
  recorded honestly; the 8 December test ran with no agent intervention; the
  port is compared with the local program's output; on 5 December the agent's
  own risk map advised freezing the design, and Spec 032 was approved that
  night instead.

## 7. The current plan

The plan in `docs/NOW.md`: finish porting the gold recipe into the website
engine, deploy it behind a switch, then run AC-08.

**Both reviewers: continue the gold recipe and the port. Do not start another
design.** Their reservations:

- (F) AC-08 as written changes three things at once: a recipe version that
  has never run, the plumbing for this recipe, and a new clinic. If the report
  is bad, the cause cannot be separated.
- (A) The port's comparison tests use saved or made-up answers. They do not
  show that the models write well for a new clinic with the latest
  instructions. One AC-08 pass shows the path works once, not that it is
  reliable.
- (A) The design still depends on Yasir reading every report, which conflicts
  with section 1, item 1.

**Where they differ:** what comes between the free tests and AC-08.

- Reviewer A: nothing. Finish every free test, then run AC-08 once. If Yasir
  rejects the report, find the first step that caused the rejection and rerun
  only that step.
- Reviewer F: first run the recipe with the local program on one or two new
  clinics, so the recipe is judged before the port is finished. This needs the
  10 December decision ("the next clinic test does not run from a branch or
  the local tool") to be reopened. Yasir refused this when he first read it.

**This session's proposal, which keeps the 10 December decision:** one step
between the two, through the website (M5, step 2).

## 8. Merged recommendations

None is approved. Each names what it needs from Yasir.

**M1. Freeze the recipe.** (Both.)
One named version of code and instructions: the one being ported. Keep the 8
December Nirmala report and Yasir's edited version where the next session can
find them (Git, unless the data rules in `AGENTS.md` require restricted
storage).
_Stop:_ starting a new recipe when one step fails; changing prompts or rules
without M3.
_Done when:_ the version is tagged, the reference texts have a recorded
location, and every later change names the failure it fixes and is tested
without changing anything else.
_Needs from Yasir:_ nothing.

**M2. Wire the recipe to the website's order runner and finish every free
test before any paid run.** (Both. Reviewer A calls this the smallest next
action.)
Saved Nirmala and Orange data through the whole website path to a mock email:
thin data, a cut-off answer, a failed editor, the cost cap, the PDF, the
separate appendix file, no double sending. Set the gold recipe's website cost
gate and resolve the USD 10.02 worst case against the USD 10 cap.
_Stop:_ paying to find assembly and delivery faults that saved data can show.
_Done when:_ Spec 032's AC-04, AC-05, AC-05b and AC-06 pass for the gold
recipe with no paid call, and the result equals the local program's.
_Needs from Yasir:_ nothing.

**M3. Turn Yasir's comments into a fixed test set, and read before and after
only in batches.** (A's recommendation 2 joined with F's recommendation 5.)
Take about ten real cases from his recorded comments: an opening with the
wrong focus, a conclusion that says nothing, a generic recommendation,
mechanical writing. Keep the rejected text and its fix. The agent checks every
recipe change against this set first. Yasir reads two reports from the same
saved data, old and new, only when a batch of changes is ready.
_Stop:_ treating a comparison win or a passed checker as approval of quality;
merging recipe changes checked only "tanpa model".
_Done when:_ a recipe change's PR shows the set still holds and, for a batch,
links both reports and Yasir's choice.
_Needs from Yasir:_ a short read per batch, not per change.

**M4. Check and fix the findings sheet first, and make each step rerunnable
alone.** (A's recommendation 4; it corrects F's recommendation 4.)
63% of the report is the sheet word for word, so a writer-only retry reaches a
minority of the text. For each comment from Yasir, first decide which step it
belongs to: sheet, writer, editor or assembly. Test the sheet for the known
errors of meaning: a price tied to the right clinic, a quote tied to its
source, the basis of each recommendation, "could not be fetched" kept apart
from "does not exist". Save each step's output so one step can be rerun
without paying for the others.
_Stop:_ adding model checkers after the writer before the source of the error
is fixed; paying for the whole chain to test one step.
_Done when:_ the known errors of substance are caught on the sheet or cannot
occur, and one command reruns a single step on saved inputs and prints its
cost.
_Needs from Yasir:_ nothing to build it; paid runs need his go-ahead.

**M5. Reach AC-08 in three steps, one change per step.**

1. Free: M2.
2. Paid, about USD 5: one website order made from the saved Nirmala data,
   with real models, on the recipe version as ported. The clinic is the one
   Yasir already knows, so the only new things are the 39 untested recipe
   changes and the live plumbing. Yasir compares it with the 8 December
   report. (Whether the "order from saved data" route of Spec 032 PR D works
   for the gold recipe is not checked.)
3. AC-08 as planned: Yasir's own order, a clinic never tested, cap USD 10,
   one draft, no repair by an agent, his verdict before the checker's flags
   are shown.
   After a rejection at step 2 or 3: find the first step that caused it and
   rerun only that step (M4). Write the expected result before each step.
   _Stop:_ one paid test that changes recipe, plumbing and clinic together;
   rerunning a whole order to fix one part.
   _Done when:_ each step has a recorded result against its written expectation.
   _Needs from Yasir:_ agreement to add step 2 (reviewer A would skip it;
   reviewer F wanted more than it), and his go-ahead for each paid run. The 10
   December decision stays as it is: no clinic test from a branch or the local
   tool.

**M6. Write down how Yasir stops being the checker of every report.** (A
only. It follows from section 1.)
Spec 032 has him read every report before it is sent. Revise that to match
his 12 December mandate: state when a report is sent automatically and when
the engine must stop because the evidence is too thin.
_Stop:_ designs in which Yasir is a permanent step of production.
_Done when:_ after AC-08, the same frozen recipe produces reports Yasir
accepts on at least two more different clinics, one of them with thin data,
and the automatic delivery test passes with no action by him. Then the release
queue is switched off by his decision.
_Needs from Yasir:_ agreement to the exit condition, and go-ahead for the
extra paid tests.

**M7. Treat PASS as a code result only.** (F; lowest priority. Reviewer A
could not establish how much time documentation takes.)
Keep layered model review for money, security and personal data. Status
reports state report quality only as "Yasir read it: yes or no". After AC-08
passes, remove the report paths that are switched off.
_Needs from Yasir:_ agreement before any path is removed.

## 9. Withdrawn

Reviewer F's original text recommended offering reports to clinic owners at
full price, and running new clinics with the local program before the port.
Yasir ruled the first out of scope (section 1, item 3) and the second is
replaced by M5. Where Appendix A mentions owners, payment, the manual pilot,
G1 or local runs on new clinics, ignore it. Reviewer F's "the finish line
keeps moving" is replaced by root cause 5.

## 10. Not established

- Whether Opus declined in ability. Neither reviewer could test it.
- Whether the recipe version being ported is better or worse than the 8
  December version, and whether that result repeats on any other clinic. One
  accepted report is too small a sample to state a success rate.
- The quality of the 8 December report itself: it is outside Git and neither
  reviewer read it.
- History before early November, other than through `docs/DECISION_LOG.md`
  and the specifications. The local Git history is shallow.

## Appendix A: reviewer F's original text (Indonesian, unedited)

Kept as the record of what the review found. **Sections 1 to 10 above govern
wherever this appendix differs**, in particular on the points in section 9.
Reviewer F was not given the constraints in section 1. `[T]` means observed in the repository, `[I]` means the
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

## Appendix B: reviewer A's original text (Indonesian, unedited)

Kept as the record of what the review found. **Sections 1 to 10 above govern
wherever this appendix differs.**

**12 Desember 2026** · Acuan `origin/main` pada `f787002` (PR #289) dan cabang resep emas pada `31c9d99` (PR #280).

### 1. Penilaian singkat

**Penilaian saya:** Penyebab terbesar Nuave terus berputar adalah cara tim menentukan bahwa suatu perbaikan berhasil. Berkali-kali, tim berhasil membuktikan bahwa bagian tertentu bekerja, lalu melanjutkan pembangunan sebelum mengetahui apakah laporan utuhnya memenuhi standar Yasir. Akibatnya, kekurangan yang paling penting baru terlihat setelah banyak pekerjaan selesai dan uang keluar.

**Bukti:** Pada 2 Desember, website berhasil mengirim dua laporan yang mengecewakan Yasir. Pada 8 Desember, program lokal menghasilkan satu laporan Nirmala yang Yasir terima, tetapi belum melalui website. Kedua keberhasilan itu belum pernah tercapai sekaligus.

**Kesimpulan saya:** Lanjutkan resep emas, hentikan pergantian rancangan besar, dan ubah cara menguji hasilnya. Ada satu masalah mendasar yang juga harus diselesaikan sekarang, yaitu rancangan terbaru masih mengandalkan Yasir sebagai pemeriksa terakhir setiap laporan.

### 2. Bagaimana laporan dibuat hari ini

#### Yang sudah berjalan di website

**Bukti:** Nuave sudah memiliki jalur lama untuk menerima pesanan, menyimpan laporan, dan mengirim tautan pribadi melalui email. Jalur laporan klinik yang baru dikembangkan berdampingan dengannya.

Pada jalur klinik, mesin membaca website, menyiapkan 18 pertanyaan, lalu mengajukan masing-masing pertanyaan lima kali ke ChatGPT dan Google. Dari maksimal 180 hasil tersebut, mesin menghitung penyebutan klinik, mengumpulkan sumber, dan membaca halaman yang relevan.

Namun, ada beberapa cara berbeda untuk mengubah data itu menjadi laporan.

| Jalur                             | Keadaan per 12 Desember                                                                               |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Laporan berbasis aturan, Spec 030 | Pernah mengirim laporan Damessa dan Orange pada 2 Desember. Yasir kecewa dengan hasilnya.             |
| E5, Spec 031                      | Tiga pesanan uji Nirmala gagal menghasilkan kiriman. Pesanan E5 baru sudah ditutup.                   |
| `fakta`, Spec 032 awal            | Menghasilkan laporan Nirmala pada 7 Desember, tetapi gagal dalam penilaian mutu. Saklarnya dimatikan. |
| Resep emas, Spec 032 terbaru      | Sebagian besar logika penulisan sudah masuk `main`. Belum tersambung ke pelaksana pesanan website.    |

Sumber: `src/app/api/clinic-orders/route.ts`, `src/lib/clinic-report/intake.ts`, `report-steps.ts`, `docs/NOW.md`, PR #244, #249, #269, #286 dan #288.

#### Yang menghasilkan laporan terbaik

**Bukti:** Resep emas lokal bekerja sebagai berikut.

1. Kode menyusun bukti, menghitung angka, dan menyiapkan bahan saran.
2. Opus menyelidiki bukti dan menulis lembar temuan.
3. GLM menulis satu laporan melalui lima panggilan.
4. Opus menyunting laporan dalam dua bagian.
5. Kode memasang tabel dan lampiran, lalu menandai kemungkinan kesalahan fakta.

Pada 8 Desember, program menyelesaikan langkah tersebut tanpa suntingan agen di tengah jalan. Biayanya USD 4,73 untuk 16 panggilan, di luar pengumpulan data.

Yasir menilainya:

> "75-80% dari standar ideal saya, tapi saya mulai berani menjual ini"

Persetujuan itu hanya berlaku untuk laporan Nirmala tersebut. Alat lokal belum membuat PDF atau mengirim email.

Ada perbedaan penting lainnya. Versi yang menghasilkan laporan itu adalah `05cd90a`. Versi terbaru PR #280, `31c9d99`, sudah mengalami banyak perubahan berdasarkan komentar Yasir. Versi terbarulah yang sedang dipindahkan ke website.

Sumber: `specs/032-clinic-report-code-owned-facts/SPEC.md`, A6–A11, serta `scripts/clinic-replay/resep-emas.ts` di PR #280.

### 3. Akar masalah

#### 1. Tim beberapa kali meluluskan ukuran yang keliru

**Bukti:** Pada 9 November, pengujian Spec 025 dinyatakan lulus karena Yasir memilih versi baru dalam dua perbandingan tanpa mengetahui versinya. Namun, catatan yang sama menyebutkan bahwa Yasir masih merasa tulisan dan penjelasannya tidak enak dibaca.

Kejadian yang lebih serius muncul pada Spec 030. Syarat AC-01 dan AC-06 meminta Yasir membaca laporan. Menurut pengakuan Claude sendiri, yang sebenarnya terjadi adalah Yasir menilai kalimat aturan satu per satu, lalu memilih pendekatan berdasarkan ringkasan Claude.

> "Jujur: belum ada yang membaca laporan utuh sebagai pembaca sebelum laporan ini terkirim ke klinik."

Sumber: `docs/DECISION_LOG.md`, 9 November dan 1 Desember, `specs/030-clinic-report-bounded-analysis/SPEC.md`, serta `experiments/laporan-konsultan/konsultasi/2-claude.md` bagian 8.

**Penilaian saya:** Ini penyebab terbesar. Versi yang lebih baik daripada sebelumnya masih bisa berada jauh di bawah standar Yasir. Selama kedua penilaian itu disamakan, pekerjaan akan terus menghasilkan kemajuan teknis yang terasa mengecewakan.

#### 2. Cara membuat laporan terlalu cepat diganti

**Bukti:** Riwayat berikut menunjukkan seberapa cepat pendekatannya berubah.

| Tanggal       | Perubahan                                                                      |
| ------------- | ------------------------------------------------------------------------------ |
| 26–30 Oktober | Spec 021 dan 023 memperbarui laporan dan mutu tulisan.                         |
| 7–14 November | Spec 024–027 mengubah tampilan, bukti, ketepatan nama, dan kedalaman analisis. |
| 28 November   | Spec 029 memakai analis, pustaka paragraf, penulis, dan pemeriksa.             |
| 30 November   | Spec 030 membatasi analisis dan mengandalkan aturan.                           |
| 4 Desember    | Spec 031 mengganti pendekatan aturan dengan resep E5.                          |
| 5 Desember    | Spec 032 mewajibkan penulis memakai rujukan fakta di dalam naskah.             |
| 8–10 Desember | Rujukan dalam naskah ditinggalkan. Cara menulis E5 dipakai kembali.            |

Riwayat `git log` pada `origin/main` menunjukkan enam PR masuk sepanjang 28 November sampai 4 Desember, kemudian 31 PR sepanjang 5 sampai 11 Desember. Sebanyak 28 dari 31 PR terakhir berkaitan dengan pekerjaan laporan klinik.

**Penilaian saya:** Sebagian perubahan memang diperlukan. Masalahnya, perbaikan ketepatan angka ikut mengubah cara penulis berpikir dan bertutur. Tim kehilangan mutu yang sebelumnya sudah dicapai, kemudian harus menemukannya kembali.

Bahkan `experiments/laporan-konsultan/m4/40-kesimpulan.md` pada 5 Desember sudah menyarankan membekukan rancangan. Malam itu Spec 032 disetujui.

#### 3. Mesin lebih pandai memeriksa angka daripada memahami maknanya

**Bukti:** Pada 7 Desember, seluruh 137 rujukan fakta dikenali. Namun, laporan menyatakan bahwa sembilan jawaban memuat harga behel Nirmala. Sebenarnya hanya tujuh yang mengaitkan harga itu dengan Nirmala. Dua lainnya kebetulan memuat angka yang sama.

Laporan tersebut juga tidak memiliki saran utama.

Masalah serupa sudah terlihat pada 4 Desember. Pemeriksaan otomatis Nirmala tidak menemukan kesalahan, dan 20 sampel angka serta kutipan cocok. Pembaca kedua kemudian menemukan tiga kesalahan isi.

Sumber: Spec 032 A1 dan `experiments/laporan-konsultan/m3-nirmala/README.md`.

Pemeriksa resep emas pun baru menangkap 21 dari 32 kalimat salah dalam pengujian yang dibekukan sebelumnya. Enam tidak dapat diperiksa dan lima lolos tanpa tanda.

**Penilaian saya:** Menambah pemeriksa atau aturan tidak otomatis menyelesaikan masalah ini. Mesin perlu menjaga hubungan antara angka, objek yang dibicarakan, sumber, dan kesimpulannya.

#### 4. Terlalu banyak masalah ditemukan melalui uji berbayar

**Bukti:** Tiga pesanan awal menghabiskan USD 26,30 tanpa menghasilkan laporan. Sebanyak USD 21,30 habis pada analis. Satu pesanan mengulang panggilan kosong sampai lima kali. Bahkan perkiraan biaya perjalanan yang lancar sudah melampaui batas pesanan.

Pada 5 Desember, tiga percobaan E5 Nirmala menghabiskan USD 6,74 tanpa laporan terkirim. Pemeriksaan gratis selama lima menit kemudian menemukan bahwa mesin akan menolak laporan yang sudah diterima Yasir hanya karena judul lampirannya bernomor.

Sumber: Spec 030 bagian _Problem_, `experiments/laporan-konsultan/m4/40-kesimpulan.md` dan `41-kesimpulan-batch-nirmala.md`.

**Penilaian saya:** Rangkaian sekitar 80 langkah membuat kegagalan pertama menyembunyikan masalah berikutnya. Inilah salah satu penjelasan paling kuat mengapa setiap putaran terasa membawa kejutan baru.

Ada kemajuan nyata. Alat putar ulang menggunakan data tersimpan kini sudah jauh lebih lengkap.

#### 5. Standar Yasir sudah dicatat, tetapi belum cukup dijaga saat mesin berubah

**Bukti:** Ada contoh emas, 32 komentar Orange, 36 komentar Nirmala, dan 21 saran lanjutan. Semuanya diterjemahkan menjadi aturan penulisan.

Namun, penulis jalur `fakta` pada 7 Desember tidak menerima aturan tulis maupun contoh emas. Paragraf sarannya rata-rata 112 kata, dibandingkan 21 kata pada contoh emas.

Sumber: `.agents/skills/laporan-klinik/aturan-tulis.md`, `references/komentar-yasir.md`, Spec 032 A3 dan A8.

**Penilaian saya:** Nuave sudah memiliki definisi tertulis tentang laporan yang baik. Kekurangannya adalah cara yang murah dan konsisten untuk mengetahui apakah perubahan terbaru menghilangkan mutu yang sebelumnya disukai Yasir.

### 4. Soal kekhawatiran "agen menurun"

**Penilaian saya:** Penjelasan terkuat adalah cara kerja dan pengambilan keputusan, disusul sejumlah kekeliruan nyata dari agen, kemudian kesulitan masalahnya sendiri.

Ada beberapa keputusan agen yang menurut saya buruk.

- **Salah menentukan prioritas.** Claude memberi bobot 90 pada temuan peta Google karena peta sering tampil. Akibatnya, laporan tentang jawaban AI justru dibuka dengan peta. Claude mengakui keputusan itu pilihannya sendiri. Lihat `konsultasi/2-claude.md` bagian 1 dan `src/lib/clinic-report/rules.ts`.
- **Mengorbankan bukti demi penghematan.** PR #250 mengurangi bahan untuk pemeriksa. Pemeriksa kemudian menilai kutipan tanpa menerima daftar sumbernya dan menahan laporan karena kesalahan yang sebenarnya tidak ada. Lihat `m4/41-kesimpulan-batch-nirmala.md`.
- **Menghilangkan unsur yang menentukan mutu.** Jalur `fakta` dibangun melalui serangkaian PR tanpa memberikan contoh emas kepada penulisnya. Kekurangan ini sebenarnya dapat diketahui dengan membaca instruksi penulis sebelum membayar pengujian.

Namun, agen juga menemukan dan mengakui kesalahan tersebut. Beberapa perubahan besar disetujui Yasir dan ditinjau agen lain.

Saya tidak menemukan dasar untuk menyimpulkan sabotase atau penurunan kemampuan Opus dari waktu ke waktu. Ada cukup bukti untuk menyimpulkan bahwa pertimbangan teknisnya beberapa kali buruk dan proses peninjauannya gagal menangkap dampaknya terhadap pembaca.

### 5. Penilaian atas rencana saat ini

**Lanjutkan, dengan dua perubahan penting.**

Pemindahan resep emas ke website masuk akal. PR #282–#289 sudah membawa aturan hitung, bahan saran, pemeriksa, aturan tulisan, instruksi model, dan urutan penyusunan laporan ke `main`.

Pengujian `scripts/clinic-replay/emas-prompt.spec.ts` dan `emas-rakit.spec.ts` juga membandingkan hasil mesin dengan alat lokal. Ini pendekatan yang tepat.

Namun, ada dua keterbatasan.

**Pertama**, perbandingan Nirmala memakai jawaban tersimpan. Orange memakai jawaban tiruan. Keduanya belum membuktikan bahwa model akan menghasilkan tulisan bermutu untuk klinik baru dengan instruksi terbaru.

**Kedua**, Spec 032 R-20 masih menyerahkan pemeriksaan tafsir kepada Yasir untuk sepuluh pesanan pertama. Kode `emas/siap.ts` bahkan mengizinkan status _SIAP DIBACA (TANPA PENYUNTING)_.

**Penilaian saya:** Uji AC-08 dengan batas USD 10 layak dilakukan setelah pemeriksaan gratis selesai. Satu keberhasilan akan membuktikan bahwa jalurnya bekerja sekali. Keandalan dan pengiriman tanpa pengawasan masih membutuhkan pembuktian tersendiri.

### 6. Rekomendasi

Urutan berikut berdasarkan dampaknya.

#### 1. Bekukan resep emas sampai hasilnya terbukti

Pertahankan penyelidik, penulis, penyunting, dan perhitungan yang sekarang. Gunakan satu versi kode dan instruksi yang jelas.

**Berhenti:** Membuat resep baru setiap kali satu langkah gagal.

**Selesai bila:** Setiap perubahan berikutnya dapat ditelusuri ke kegagalan tertentu dan diuji tanpa mengubah bagian lain.

#### 2. Jadikan penilaian Yasir sebagai acuan pengujian tetap

Ambil sepuluh contoh nyata dari komentar Yasir. Sertakan pembuka yang salah fokus, kesimpulan tanpa makna, saran generik, dan tulisan mekanis. Simpan contoh yang ditolak beserta perbaikannya.

**Berhenti:** Menganggap kemenangan dalam perbandingan atau kelulusan pemeriksa sebagai persetujuan mutu.

**Selesai bila:** Agen dapat menunjukkan bahwa hasil baru mempertahankan seluruh perbaikan penting tersebut. Keputusan akhir tetap milik Yasir.

#### 3. Tuntaskan pengujian gratis sebelum AC-08

Gunakan Nirmala dan Orange untuk menguji jalur website, termasuk data tipis, jawaban terpotong, penyunting gagal, batas biaya, PDF, lampiran terpisah, dan email tiruan.

**Berhenti:** Membayar untuk menemukan kesalahan perakitan dan pengiriman yang dapat diuji dari data tersimpan.

**Selesai bila:** AC-04, AC-05, AC-05b, dan AC-06 lulus untuk resep emas, tanpa panggilan berbayar dan tanpa kiriman ganda.

#### 4. Utamakan pemeriksaan lembar temuan

Pada Nirmala 8 Desember, 63% dari 465 kalimat laporan sama persis dengan lembar penyelidik. Di sinilah sebagian besar mutu dibentuk.

Uji terutama hubungan harga dengan klinik, sumber kutipan, dasar saran, serta perbedaan antara data yang gagal diambil dan informasi yang memang tidak tersedia.

**Berhenti:** Menambah lapisan pemeriksa model sebelum memperbaiki sumber kesalahannya.

**Selesai bila:** Kesalahan penting yang sudah diketahui dapat ditemukan pada lembar temuan atau dicegah sebelum menjadi kesimpulan.

#### 5. Jalankan satu AC-08, lalu gunakan kegagalannya secara disiplin

Yasir memesan sendiri melalui website utama. Pertahankan batas USD 10, satu naskah, tanpa perbaikan agen, dan penilaian Yasir sebelum tanda pemeriksa ditampilkan.

**Berhenti:** Mengulang seluruh pesanan untuk membetulkan satu bagian.

**Selesai bila:** Laporan diterima Yasir dan terkirim dengan benar, atau ditemukan tahap pertama yang menyebabkan penolakan beserta cara mengulang kegagalan itu secara terpisah.

#### 6. Pisahkan persetujuan mutu produk dari pengawasan setiap pesanan

Revisi keputusan lama yang menjadikan Yasir pemeriksa sepuluh laporan pertama agar sesuai dengan mandat 12 Desember. Tentukan kondisi pengiriman otomatis dan kondisi mesin harus berhenti ketika bukti tidak cukup.

**Berhenti:** Menjadikan Yasir bagian permanen dari proses produksi.

**Selesai bila:** Setelah AC-08, resep yang sama kembali menghasilkan laporan yang diterima Yasir pada setidaknya dua kasus berbeda, termasuk satu klinik dengan data terbatas. Pengujian pengiriman otomatis juga harus lulus tanpa tindakan Yasir. Pengujian berbayar tambahan tetap memerlukan izin terpisah.

### 7. Hal yang tidak bisa saya pastikan

- Apakah Opus benar-benar mengalami penurunan kemampuan. Riwayat pekerjaan tidak menyediakan perbandingan model yang terkendali.
- Apakah resep terbaru PR #280 akan menyamai hasil 8 Desember pada klinik lain.
- Berapa tingkat keberhasilan sebenarnya. Sampel resep emas yang diterima masih terlalu kecil.
- Berapa banyak waktu yang benar-benar habis untuk dokumentasi. Riwayat menunjukkan banyak perubahan, tetapi tidak mencatat seluruh jam kerja.

Riwayat Git lokal juga terbatas sejak 8 November. Saya melengkapinya dengan catatan keputusan, spesifikasi, dan riwayat perubahan laporan sebelumnya.

**Tindakan terkecil berikutnya:** Sambungkan resep emas ke pelaksana pesanan website dan buktikan seluruh perjalanan hingga email tiruan menggunakan data Nirmala tersimpan. Lakukan itu sebelum mengeluarkan uang lagi.

Seluruh tinjauan dilakukan hanya baca. Tidak ada berkas yang diubah, panggilan model berbayar, atau perubahan yang dikirim ke repositori.
