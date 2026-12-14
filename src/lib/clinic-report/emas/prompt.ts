/**
 * The gold recipe ("emas"), PR 6a-1 of its port to the engine: every text
 * sent to the three roles, taken whole from the local runner
 * (`scripts/clinic-replay/resep-emas.ts` at 31c9d99, step 2), and the
 * request of each call:
 *
 * - the investigator (penyelidik): a plan (`PROMPT_RENCANA`), then the
 *   sheet in small calls (`bagianLembar`: the findings three at a time,
 *   the comparison, the three jobs, the recheck, and LAST the title and
 *   main story), and one correction of the counts code flagged
 *   (`promptKoreksi`), each with the material in the cache
 *   (`panggilanPenyelidik`);
 * - the writer (penulis): five parts of one draft (`BAGIAN_NASKAH`,
 *   `panggilanPenulis`);
 * - the editor (penyunting): two halves of the draft (`paruhDraf`,
 *   `panggilanPenyunting`), answering with replacement pairs.
 *
 * Nothing here calls a model, reads a record or assembles a sheet, a
 * draft or a report (that is PR 6a-2). The texts and function bodies are
 * the runner's, byte for byte, with the writing rules, the gold example
 * and the sheet frame from `recipe-texts.ts`; the prompts are compared
 * with the runner's own in `scripts/clinic-replay/emas-prompt.spec.ts`
 * and pinned on a synthetic case in `prompt.test.ts`.
 */
import type { Tanda } from "../cek-fakta";
import type { MeasuredEvidencePack } from "../recipe-evidence";
import { codeCheck, goldForWriter, RECIPE_LIMITS } from "../recipe-report";
import { GOLD_EXAMPLE, SHEET_FRAME, WRITING_RULES } from "../recipe-texts";
import { sha256Hex } from "../../orders/link-secret";
import type { Panggilan } from "./panggilan";

/** The writing rules from the line "Anda menulis laporan" on (the header is
 * for people), from the gold recipe's texts (`recipe-texts.ts`). Not
 * `RULES_TEXT` of recipe-report.ts: since PR 5 that one is E5's frozen
 * copy (`recipe-texts-e5.ts`). At 31c9d99 both were this text. */
const RULES_TEXT = WRITING_RULES.slice(
  WRITING_RULES.indexOf("Anda menulis laporan"),
);

/** The E5 investigator's role (selidik.py), then the rules, the gold
 * example and the sheet frame: `INVESTIGATOR_SYSTEM` of recipe-report.ts
 * as it stood at 31c9d99, built from the gold recipe's texts. Since PR 5
 * the one in recipe-report.ts carries E5's frozen texts. */
const INVESTIGATOR_SYSTEM = `Anda penyelidik Nuave. Tugas Anda menyusun lembar temuan untuk satu laporan AI visibility klinik, dari paket bukti yang disusun kode. Pembaca akhirnya pemilik klinik, dan laporan dibayar Rp249.000, jadi temuan harus tajam, berguna, dan benar.

Cara kerja yang diharapkan, seperti konsultan:
- Cari satu cerita utama yang paling penting bagi pemilik klinik: di pertanyaan mana klinik muncul dan di mana tidak, siapa yang muncul di tempatnya, dan apa yang ditulis AI tentang mereka yang tidak ditulis tentang klinik ini.
- Bandingkan apa yang dikutip AI (situs yang dikutip per jawaban) dengan isi halaman yang dibaca. Cari halaman pesaing yang dikutip untuk pertanyaan tempat klinik ini tidak muncul, dan apa isinya.
- Cocokkan kata AI tentang klinik dengan situs klinik dan masukan pengelola. Cari angka yang tidak konsisten di situs klinik sendiri. Pakai daftar "Harga di jawaban AI yang juga tertulis di halaman yang dibaca" untuk menemukan sumber sebuah angka.
- Jawab keputusan yang sedang ditimbang pengelola dengan bukti, bila ada.
- Pisahkan yang diamati dari dugaan. Pola bukan sebab. Sebut contoh yang melemahkan dugaan.
- Jangan menghitung sendiri angka baru bila hitungan kode sudah ada. Kalau Anda menghitung dari bukti (misalnya berapa jawaban yang mengutip satu halaman), tulis hitungan itu dengan nomor bukti tiap jawaban.
- Ikuti catatan profil Google di paket bukti.
- Halaman yang gagal dibuka jangan diperlakukan seolah dibaca.

Aturan menulis berikut berlaku untuk lembar ini juga, karena penulis akan menyalin kalimatnya.

=== ATURAN MENULIS ===
${RULES_TEXT}

=== CONTOH EMAS (laporan klinik lain, nama rekaan; tiru caranya, jangan faktanya) ===
${goldForWriter(GOLD_EXAMPLE)}

=== KERANGKA LEMBAR TEMUAN ===
${SHEET_FRAME}`;

/**
 * What the writing rules forbid and the gold example still shows, and how
 * this recipe shows it instead (the rules win; the example only fills what
 * they leave open). Each pair is an exact text of the example as
 * `goldForWriter` gives it; the approved file is left as it is.
 */
export const EMAS_SESUAI_ATURAN: ReadonlyArray<readonly [string, string]> = [
  // Rules 2 and 11: the title is the conclusion and names the city, then
  // the date line: one title, no subtitle between them (review 108b N1).
  [
    "# AI Visibility Report · Lentera Dental · Jakarta\n\n## Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
    "# Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\n",
  ],
  // Rule 2 and the founder's edit of 8 December: the date line under the
  // title, then "Laporan ini menjawab empat hal." with the four points on
  // their own lines; no contents list (code writes no table of contents,
  // and the writer is told not to).
  [
    "Laporan ini menjawab empat hal: bagaimana posisi Lentera Dental di jawaban ChatGPT dan Google, mengapa posisinya begitu, siapa yang mengisi tempat yang kosong, dan pekerjaan mana yang perlu didahulukan.\n\nAudit 14 November 2026\n\n**Isi laporan**\n\n1. Jawaban singkat\n2. Posisi klinik Anda\n3. Mengapa hasilnya seperti ini\n4. Siapa yang disebut, dan apa bedanya dengan Lentera\n5. Apa kata AI tentang Lentera\n6. Yang dikerjakan pertama, kedua, dan ketiga\n7. Yang sebaiknya tidak dikerjakan dulu\n",
    "Audit 14 November 2026\n\nLaporan ini menjawab empat hal.\n\n**Pertama**, bagaimana posisi Lentera Dental di jawaban ChatGPT dan Ringkasan AI Google.\n\n**Kedua**, mengapa posisinya begitu.\n\n**Ketiga**, klinik mana yang disebut AI saat Lentera tidak disebut.\n\n**Keempat**, apa yang perlu dikerjakan untuk meningkatkan posisi Lentera Dental.\n",
  ],
  // Rule 9: no estimate of how long a job takes.
  [" Pekerjaan ini paling murah, sekitar 1 sampai 2 hari kerja.", ""],
  [" Perkiraan 2 sampai 4 minggu.", ""],
  [" Perkiraan beberapa minggu, tergantung proses pendaftaran.", ""],
  // Rule 5: the guarantee is said once, in the box; section 1 keeps only
  // its closing line.
  [
    "Laporan ini tidak menjanjikan hasil, peringkat, atau tanggal. Tidak ada yang bisa memastikan apakah atau kapan AI akan mengubah jawabannya. ",
    "",
  ],
  // Rule 7, the word table: section titles and the jobs' headings.
  [
    "## 6. Yang dikerjakan pertama, kedua, dan ketiga",
    "## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI",
  ],
  [
    "## 7. Yang sebaiknya tidak dikerjakan dulu",
    "## 7. Hal-hal yang belum menjadi prioritas",
  ],
  ["### Pekerjaan 1.", "### Hal 1."],
  ["### Pekerjaan 2.", "### Hal 2."],
  ["### Pekerjaan 3.", "### Hal 3."],
  // Rule 7: one name for the AI box, "Ringkasan AI Google".
  [
    "melihat ringkasan AI di Google, jawabannya",
    "melihat Ringkasan AI Google, jawabannya",
  ],
  [
    "Di Google, ada satu kabar baik. Untuk pertanyaan harga, Lentera muncul di 4 dari 8 ringkasan AI yang tampil",
    "Di Ringkasan AI Google, ada satu kabar baik. Untuk pertanyaan harga, Lentera muncul di 4 dari 8 Ringkasan AI Google yang tampil",
  ],
  [
    "Google: ringkasan AI tampil / menyebut Lentera",
    "Ringkasan AI Google menyebut Lentera",
  ],
  [
    "### Di Google, ringkasan AI paling banyak muncul untuk pertanyaan harga",
    "### Ringkasan AI Google paling banyak muncul untuk pertanyaan harga",
  ],
  [
    "ringkasan AI tampil dengan teks di 8 halaman",
    "Ringkasan AI Google tampil dengan teks di 8 halaman",
  ],
  [
    "Halaman Lentera yang dikutip Google adalah",
    "Halaman Lentera yang dikutip Ringkasan AI Google adalah",
  ],
  ["dikutip AI Google.", "dikutip Ringkasan AI Google."],
  [
    "### Temuan 6. Di Google, halaman harga Lentera sudah bekerja",
    "### Temuan 6. Di Ringkasan AI Google, halaman harga Lentera sudah bekerja",
  ],
  [
    "sudah terbukti dikutip Google.",
    "sudah terbukti dikutip Ringkasan AI Google.",
  ],
  ["8 ringkasan AI Google tanpa nama", "8 Ringkasan AI Google tanpa nama"],
  ["satu ringkasan Google menyebut", "satu Ringkasan AI Google menyebut"],
  [
    "- Satu ringkasan AI Google menyebut SehatMart",
    "- Satu Ringkasan AI Google menyebut SehatMart",
  ],
  // Rule 7: other words of the table.
  [
    "Pertama, data peta dan profil bisnis: nama,",
    "Pertama, data di peta Google dan profil bisnis, yaitu nama,",
  ],
  [
    "menuliskan jawabannya sebagai teks, misalnya",
    "menuliskan jawabannya sebagai teks biasa, bukan gambar, misalnya",
  ],
  // The founder's words of 8 December: "ke jawaban lainnya".
  [
    "dari satu kali tanya ke kali berikutnya",
    "dari satu jawaban ke jawaban lainnya",
  ],
  [
    "### Temuan 8. Lentera ada di direktori yang dikutip AI",
    "### Temuan 8. Lentera ada di direktori bisnis online yang dikutip AI",
  ],
  // Rule 7: no colon in the middle of a sentence.
  [
    "dari dua pertanyaan saja: klinik yang buka",
    "dari dua pertanyaan saja, yaitu klinik yang buka",
  ],
  [
    "adalah pertanyaan harga: harga behel",
    "adalah pertanyaan harga, yaitu harga behel",
  ],
  [
    "arahnya jelas: halaman harga Anda bekerja",
    "arahnya jelas. Halaman harga Anda bekerja",
  ],
  [
    "Konsepnya sederhana: bot membaca teks.",
    "Konsepnya sederhana. Bot membaca teks.",
  ],
  [
    "Satu catatan penting: pada pertanyaan",
    "Satu catatan penting. Pada pertanyaan",
  ],
  [
    "Empat hal yang membedakan pesaing teratas dari Lentera, sebagai penilaian kami: informasi",
    "Penilaian kami, empat hal membedakan pesaing teratas dari Lentera, yaitu informasi",
  ],
  [
    "Urutan mengikuti tiga pertimbangan: seberapa",
    "Urutan mengikuti tiga pertimbangan, yaitu seberapa",
  ],
  [
    "**Isi tiap halaman cabang:** nama cabang,",
    "Tiap halaman cabang memuat nama cabang,",
  ],
  // Rule 1: how a table is counted never opens a section; it goes under
  // the table. Rule 12 (19): the date is said once, in the date line.
  [
    "## 4. Siapa yang disebut, dan apa bedanya dengan Lentera\n\nAngka dihitung dari 42 jawaban ChatGPT tanpa nama dan 8 Ringkasan AI Google tanpa nama. Cabang dihitung ke nama jaringannya.\n\n",
    "## 4. Siapa yang disebut, dan apa bedanya dengan Lentera\n\n",
  ],
  [
    "\n\nApa yang mereka kerjakan berbeda, berdasarkan yang kami amati:",
    "\n\nAngka dihitung dari 42 jawaban ChatGPT tanpa nama dan 8 Ringkasan AI Google tanpa nama. Cabang dihitung ke nama jaringannya.\n\nApa yang mereka kerjakan berbeda, berdasarkan yang kami amati:",
  ],
  ["Bagian ini memuat apa yang kami amati pada 14 November 2026.\n\n", ""],
];

/**
 * Which text wins where the writing rules and the gold example differ:
 * the rules, in everything, shape included (the founder, 10 December
 * 2026: "Komentar saya sendiri menang atas contoh emas. Contoh emas hanya
 * 80% attempt mencapai standar ideal. Kalau saya gak ada komentar, baru
 * ikuti standar emas."). His comments are in the rules, also on shape:
 * the date line, the four-point opening, the front box, the section
 * order and titles, the single appendix. The gold example only fills what
 * the rules leave open. Every role gets this line.
 */
export const EMAS_MENANG =
  'Bila aturan menulis dan contoh emas berbeda, aturan menulis yang menang, juga untuk bentuk laporan. Aturan menulis memuat komentar pendiri, termasuk tentang bentuk: baris "Audit <tanggal>", pembuka "Laporan ini menjawab empat hal.", kotak "Cara kerja audit ini", urutan dan judul bagian, "Tiga hal yang perlu dikerjakan, sesuai prioritasnya", dan satu lampiran. Contoh emas baru sekitar 80% dari standar yang diinginkan, jadi ia hanya diikuti untuk hal yang tidak diatur aturan menulis. Fakta dan angka tidak pernah diambil dari contoh emas.';

/** Rule 11 of the investigator, after `EMAS_MENANG`: the rules on the
 * report's shape are the writer's; the sheet keeps the frame of
 * `INVESTIGATOR_SYSTEM` and its own section numbers (review 108b N8). */
export const LEMBAR_SENDIRI =
  'Aturan tentang bentuk laporan itu untuk penulis. Lembar temuan yang Anda tulis tetap memakai kerangka lembar temuan, dengan urutan dan nomor bagiannya sendiri seperti yang diminta di tiap langkah, misalnya "## 10. Cek ulang".';

/** The E5 investigator's system text with the seven-section gold
 * example (`emasTujuhBagian`): the sheet's own frame is unchanged; only
 * the example report loses the section 8 that code writes here as the box
 * "Cara kerja audit ini", and what the writing rules now forbid; its
 * header says it only fills what the rules leave open. */
export function sistemPenyelidikDasar(): string {
  const full = goldForWriter(GOLD_EXAMPLE);
  const kepala =
    "=== CONTOH EMAS (laporan klinik lain, nama rekaan; tiru caranya, jangan faktanya) ===";
  if (
    !INVESTIGATOR_SYSTEM.includes(full) ||
    !INVESTIGATOR_SYSTEM.includes(kepala)
  )
    throw new Error("Contoh emas tidak ditemukan di teks sistem penyelidik.");
  return INVESTIGATOR_SYSTEM.replace(full, () => emasTujuhBagian()).replace(
    kepala,
    "=== CONTOH EMAS (laporan klinik lain, nama rekaan; tiru caranya untuk hal yang tidak diatur aturan menulis, jangan faktanya) ===",
  );
}

/** The investigator's system text, with the rules of this recipe. */
export const SISTEM_PENYELIDIK = `${sistemPenyelidikDasar()}

=== ATURAN TAMBAHAN UNTUK LEMBAR INI (menang bila bertentangan dengan aturan di atas) ===
1. Hitungan. Setiap hitungan "x dari y" diambil dari TABEL BUKU FAKTA di paket bukti, persis nilainya, dengan kata kerja yang cocok dengan yang dihitung: "menyebut" untuk baris disebut, "mengutip situs" untuk baris situs, "kartu" untuk baris kartu. Jangan menghitung sendiri, menjumlah, atau menggabung baris. Hitungan yang tidak ada di tabel ditulis tanpa angka, dengan nomor buktinya. Ini menggantikan butir "Kalau Anda menghitung dari bukti" di atas.
2. Angka ditulis biasa di dalam kalimat ("3 dari 5 jawaban"), tanpa kunci tabel. Nomor bukti dalam kurung siku di akhir butir fakta ([C-H3-2], [H-4]) tetap ditulis di lembar ini: kode membuangnya sebelum penulis membaca.
3. Bagian "BERKAS SARAN DARI KODE" memuat kekurangan yang sudah terukur. Setiap berkas wajib Anda pertimbangkan. Berkas adalah bahan, bukan naskah: saran tetap nasihat Anda.
4. Tiga hal yang perlu dikerjakan ditulis sebagai nasihat konsultan. Setiap hal: judul berupa tindakan; "**Mengapa pertama.**" (lalu kedua, ketiga) yang merujuk temuan; "**Yang dikerjakan:**" berupa butir; "**Cara memeriksa:**" berupa butir.
5. Pisahkan yang terlihat dari yang kami nilai. Yang terlihat di data ditulis apa adanya, tanpa pagar. Penilaian ditulis singkat ("Dugaan ditulis singkat" di aturan menulis) dan diberi tanda "Penilaian kami" atau "Dugaan kami" paling banyak sekali per temuan dan sekali per alasan tiap hal, tidak pernah pada fakta yang terlihat.
6. Jangan menulis sebab sebagai fakta. Kalimat seperti "akibatnya …" atau "karena itu AI …" hanya boleh sebagai penilaian kami. Data ini menunjukkan pola, bukan sebab.
7. Kode sudah menulis data laporan, data profil Google, masukan pengelola, angka ringkasan, semua tabel hitungan, kotak "Cara kerja audit ini", dan lampiran. Jangan menulis hal itu dan jangan menulis tabel hitungan. Tulis hanya bagian yang diminta di tiap langkah.
8. Cuplikan halaman di paket bukti bisa dipotong. Bagian "CATATAN POTONGAN HALAMAN" menyebut halaman mana yang dipotong dan memberi jendela teks di sekitar nama klinik dan harga sesudah potongan. Jangan menyimpulkan apa pun tentang isi sesudah potongan selain dari jendela itu, dan jangan menulis bahwa sumbernya terpotong.
9. Kalimat bahwa sesuatu tidak tertulis di sebuah halaman hanya boleh ditulis bila tabel "HASIL PENCARIAN KODE DI HALAMAN" menulis "tidak ditemukan" untuk hal itu di halaman itu. Hal yang tidak ada di tabel itu tidak boleh dinyatakan tidak ada; tulis "kami tidak memeriksa hal itu".
10. Sumber di luar situs klinik yang disebut namanya di lembar, misalnya artikel berita atau direktori bisnis online: bila alamat lengkap halamannya ada di paket bukti (di judul halaman yang dibaca, "### H-… https://…", atau di situs yang dikutip jawaban AI), tulis alamat lengkap itu di akhir butirnya, sebelum nomor bukti, dalam bentuk "Alamat: https://…". Salin alamatnya persis, tanpa kurung siku. Penulis menjadikannya catatan kaki. Bila alamatnya tidak ada di paket bukti, sebut nama sumbernya saja; jangan mengarang alamat.
11. ${EMAS_MENANG} ${LEMBAR_SENDIRI}`;

/** The plan: questions and an outline, never conclusions. */
export const PROMPT_RENCANA = `Langkah 1. Baca paket bukti. Jangan menulis kesimpulan dan jangan menulis sebab. Tulis rencana penyelidikan, paling banyak 350 kata, dengan empat judul ini:

**Terlihat di data.** Empat sampai enam butir pola yang terlihat di tabel buku fakta dan di bukti, tanpa sebabnya.
**Dugaan yang perlu diuji.** Dua sampai empat butir. Tiap butir: dugaannya, bukti yang akan menguatkannya, dan bukti yang akan melemahkannya.
**Kerangka temuan.** Lima sampai delapan judul sementara, bernomor "Temuan 1" dan seterusnya; lebih sedikit dan lebih kuat lebih baik. Tiap temuan harus punya buktinya sendiri. Tiap judul menyebut hal yang diamati, bukan sebabnya.
**Pertanyaan yang masih terbuka.** Hal yang perlu Anda baca utuh sebelum menulis.

Baris terakhir WAJIB ada. Isinya paling banyak ${RECIPE_LIMITS.followUps} nomor bukti jawaban atau halaman yang perlu Anda baca utuh, dengan format persis seperti contoh ini; kalau tidak ada, tulis "MINTA: tidak ada".
MINTA: C-H3-2, G-H1-1, H-4`;

/**
 * PR 8: the plan's request line, read ONE way for both the plan check
 * (`rencanaSah`) and the evidence fetch (`teksDiminta`), so a plan is never
 * accepted while what it asks for is silently lost. The first line that
 * starts with "MINTA:" in any case and with any bold or list mark around
 * the word ("MINTA:", "Minta:", "minta:", "**MINTA:**", "**Minta**:",
 * "- MINTA:"); what follows the colon, on that line or, when the line ends
 * there, on the next one with text, as the old reading took it. Null: no
 * such line.
 */
export function barisMinta(plan: string): string | null {
  const m =
    /^[ \t]*(?:[-*+>][ \t]+)?(?:[*_]{1,3}[ \t]*)?minta[ \t]*(?:[*_]{1,3}[ \t]*)?:[ \t]*(?:[*_]{1,3})?\s*(\S[^\n]*)/im.exec(
      plan,
    );
  if (!m) return null;
  const isi = m[1].replace(/[\s*_]+$/, "");
  return isi || null;
}

/** The evidence numbers the request line names, each with any bold mark,
 * code mark or quote around it taken off ("**H-1**", "`H-1`"). */
export function nomorDiminta(plan: string): string[] {
  return (barisMinta(plan) ?? "")
    .split(",")
    .map((x) => x.replace(/^[\s*_`"']+|[\s*_`"'.]+$/g, ""))
    .filter(Boolean);
}

/** A plan that can be used: it outlines findings and has its request
 * line (`barisMinta`). A plan cut before that line is a failed call, so
 * the request for full texts is never lost silently. */
export function rencanaSah(plan: string): boolean {
  return /\bTemuan\s+\d/.test(plan) && barisMinta(plan) !== null;
}

/** The most findings a plan may outline (the rehearsal sizes for it). */
export const MAKS_TEMUAN = 8;

/** The findings the plan outlines, as written (the frame asks for five
 * to eight). */
export function temuanDiRencana(plan: string): number {
  const at = plan.search(/Kerangka temuan/i);
  const nums = [
    ...(at >= 0 ? plan.slice(at) : plan).matchAll(/\bTemuan\s+(\d)\b/g),
  ].map((m) => Number(m[1]));
  return nums.length ? Math.max(...nums) : 0;
}

/** How many findings are written: the plan's outline, none forced, up to
 * `MAKS_TEMUAN` (the run is sized for that; a longer outline is cut there
 * and the summary says so). */
export function jumlahTemuan(plan: string): number {
  return Math.min(MAKS_TEMUAN, Math.max(1, temuanDiRencana(plan) || 6));
}

/** The most follow-up text sent with a sheet call (the engine sends each
 * asked text up to 12,000 characters; here all of them together are also
 * capped, because they travel uncached). */
export const MINTA_TOTAL = 30_000;

/**
 * The full texts the plan asked for, cut with a visible note. `full` is
 * the pack's, already cut at 12,000 characters (`FULL_CHARS`);
 * `fullLength` is each text's length before that, so a source the pack
 * cut gets the note too and never reads as whole (Astra on #287, point 2).
 */
export function teksDiminta(
  plan: string,
  pack: Pick<MeasuredEvidencePack, "full" | "fullLength">,
): string {
  const { full, fullLength } = pack;
  const asked = nomorDiminta(plan)
    // Review 296-N3: only the pack's own passages. A MINTA line that names
    // "constructor" or "__proto__" must not reach an inherited member.
    .filter((x) => Object.hasOwn(full, x) && typeof full[x] === "string")
    .slice(0, RECIPE_LIMITS.followUps);
  const parts: string[] = [];
  let total = 0;
  for (const id of asked) {
    const room = MINTA_TOTAL - total;
    if (room < 500) {
      parts.push(
        `=== ${id} === (tidak dimuat: batas panjang lampiran teks utuh tercapai. Ini batas kode, bukan sumber yang terpotong.)`,
      );
      continue;
    }
    const whole = full[id].slice(0, 12_000);
    const text = whole.slice(0, room);
    const sumber = Math.max(full[id].length, fullLength[id] ?? 0);
    parts.push(
      `=== ${id} (teks utuh) ===\n${text}${text.length < sumber ? "\n(Teks dipotong di sini oleh kode. Sumbernya sendiri lebih panjang; jangan menulis bahwa sumbernya terpotong.)" : ""}`,
    );
    total += text.length;
  }
  return parts.join("\n\n");
}

/** Findings written per call. */
export const TEMUAN_PER_PANGGILAN = 3;

export type Bagian = {
  langkah: string;
  /** The full texts the plan asked for go with this call (uncached). */
  teksUtuh: boolean;
  /** Visible characters expected. */
  kira: number;
  tugas: string;
};

const BENTUK_TEMUAN =
  "dengan bentuk di kerangka lembar (judul kalimat aktif; **Yang kami lihat.** butir fakta, tiap butir diakhiri nomor bukti dalam kurung siku; **Penilaian kami.**; **Artinya bagi klinik Anda.**)";

/** The findings calls: as many as the plan's outline needs, three
 * findings a call (a finding is about 2,400 characters). */
export function bagianTemuan(n: number): Bagian[] {
  const out: Bagian[] = [];
  for (let from = 1; from <= n; from += TEMUAN_PER_PANGGILAN) {
    const to = Math.min(n, from + TEMUAN_PER_PANGGILAN - 1);
    const range =
      from === to ? `Temuan ${from}` : `Temuan ${from} sampai Temuan ${to}`;
    out.push({
      langkah: `temuan-${out.length + 1}`,
      teksUtuh: true,
      kira: 300 + 2_400 * (to - from + 1),
      tugas:
        from === 1
          ? `Langkah 2. Kerangka Anda berisi ${n} temuan. Tulis judul "## 8. Temuan", satu atau dua kalimat pengantar, lalu ${range} dari kerangka Anda, ${BENTUK_TEMUAN}. Kerangka adalah daftar pertanyaan, bukan kesimpulan: tulis yang Anda lihat di bukti, juga bila itu berbeda dari dugaan di rencana. Tulis ${range} saja.`
          : `Langkah 2 (lanjutan). Lanjutkan bagian 8 dengan ${range} dari kerangka Anda, dengan bentuk yang sama, tanpa mengulang temuan sebelumnya. Tulis ${range} saja.`,
    });
  }
  return out;
}

/**
 * What follows the findings, in the order it is written. The summary
 * (`cerita`: title, main story, strongest conjecture, the answer to the
 * owner's decision) comes LAST, with the findings, the comparison, the
 * three jobs and the asked full texts in front of it, as on 5 December;
 * it is put at the front when the sheet is assembled. `kira`: from the
 * sheet of 5 December for this clinic.
 */
export const BAGIAN_SESUDAH_TEMUAN: Bagian[] = [
  {
    langkah: "pembanding",
    teksUtuh: false,
    kira: 4_600,
    tugas:
      'Langkah 3. Tulis dua bagian, dalam Markdown, dari halaman dan profil di paket bukti. Keduanya berisi yang terlihat; penilaian diawali "Penilaian kami".\n\nPertama, "## 4. Klinik yang kami periksa": butir tentang klinik ini seperti tertulis di halaman situsnya yang kami baca. Sebut nama yang dipakai di situs (dan bentuk nama lain bila ada), badan usaha, jumlah cabang, dan cabang yang kami periksa dengan alamatnya. Lalu yang ditulis situs tentang dirinya, dikutip persis, misalnya sejak kapan melayani, dokter dan jadwalnya, jam buka. Untuk hal yang tidak ada, tulis "tidak tercantum di halaman yang kami baca". Rating, jumlah ulasan, dan jam dari profil Google sudah ditulis kode; jangan diulang.\n\nKedua, "## 7. Siapa yang disebut": satu paragraf simpulan tentang siapa yang paling sering disebut untuk pertanyaan tanpa nama, dengan hitungan dari tabel buku fakta. Lalu dua sampai empat butir pilar. Lalu "**Pembanding yang halamannya kami baca.**": pilih SATU atau DUA pembanding yang paling membantu keputusan pemilik klinik, bukan semua pesaing. Untuk tiap pembanding, tulis apa yang tertulis di halamannya, dengan kutipan persis dan nomor bukti, dan apa bedanya dengan halaman klinik ini. Sebut juga satu contoh yang melemahkan pola bila ada. Ikuti aturan 8 dan 9 untuk cuplikan yang dipotong dan untuk hal yang "tidak tertulis". Jangan menulis tabel hitungan: kode memasangnya. Tulis dua bagian itu saja.',
  },
  {
    langkah: "saran",
    teksUtuh: false,
    kira: 5_200,
    tugas:
      'Langkah 4. Tulis bagian "## 9. Tiga hal yang perlu dikerjakan": satu atau dua kalimat pengantar, lalu "### Hal 1. …", "### Hal 2. …", dan "### Hal 3. …", berurutan menurut yang paling dulu dikerjakan. Rujuk temuan dengan nomornya. Di "Mengapa pertama" dan seterusnya, pisahkan yang terlihat dari penilaian kami, dan sebut bukti yang melemahkan alasan itu bila ada. Tanpa perkiraan lama pengerjaan. Tulis bagian itu saja.',
  },
  {
    langkah: "tutup",
    teksUtuh: false,
    kira: 3_200,
    tugas:
      'Langkah 5. Tulis dua bagian: "## 10. Cek ulang" (tabel pertanyaan, hasil hari ini, kalau hasilnya …; hasil hari ini memakai hitungan dari tabel buku fakta) dan "## 11. Hal-hal yang belum menjadi prioritas" (butir dengan alasan; berkas saran dari kode yang tidak Anda jadikan salah satu dari tiga hal disebut di sini dengan alasannya). Tulis dua bagian itu saja.',
  },
  {
    langkah: "cerita",
    teksUtuh: true,
    kira: 4_300,
    tugas:
      'Langkah 6 (terakhir). Semua temuan, pembanding, dan tiga hal sudah Anda tulis di atas, dan teks utuh yang Anda minta ada di atas. Sekarang tulis ringkasannya, dalam Markdown, hanya dari yang sudah tertulis itu.\n\nPertama, satu baris yang diawali "Judul laporan:" berisi simpulan seluruh laporan dalam kalimat aktif yang menyebut kota.\n\nKedua, bagian "## 2. Cerita utama": dua sampai empat paragraf pendek.\n- Paragraf pertama menjawab keputusan yang sedang ditimbang pengelola klinik (lihat masukan pengelola di paket bukti), sejalan dengan Hal 1 di bagian 9, dengan alasannya. Bila pengelola tidak menimbang keputusan apa pun, paragraf pertama menyebut hal pertama yang perlu dikerjakan dan alasannya.\n- Lalu posisi klinik di mata AI dan dugaan terkuat mengapa begitu, ditulis singkat sebagai dugaan kami.\n- Bukti yang melemahkan dugaan itu atau alasan Hal 1 ditulis paling banyak dua kalimat, dengan gaya "Satu hal melemahkan dugaan ini. …".\n- Alasan ditulis sebelum angka. Jangan membuka paragraf dengan perbandingan angka; paling banyak satu atau dua angka per paragraf.\n\nTutup bagian itu dengan baris "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**" lalu tiga butir bernomor 1, 2, 3. Tiap butir menyalin persis judul Hal 1, Hal 2, dan Hal 3 dari bagian 9, dalam urutan yang sama, diikuti satu kalimat alasannya.\n\nKetiga, satu baris terakhir dengan format persis "Gambar tiruan: G-…", berisi nomor bukti satu jawaban Ringkasan AI Google di paket bukti yang paling memperlihatkan cerita utama. Kode memasang jawaban itu sebagai gambar tiruan di laporan.\n\nJangan menambah temuan, angka, atau saran yang belum ada di atas.',
  },
];

/** Every part the investigator writes for a plan, in call order. */
export function bagianLembar(plan: string): Bagian[] {
  return [...bagianTemuan(jumlahTemuan(plan)), ...BAGIAN_SESUDAH_TEMUAN];
}

/** A short running outline of what is written so far, made by code: the
 * title line, the first three sentences of the story, and every finding
 * and job with its number, so numbering and story carry through. */
export function garisBesar(parts: string[]): string {
  const all = parts.join("\n\n");
  const title = /^Judul laporan:\s*(.+)$/m.exec(all)?.[1]?.trim();
  const story =
    /##\s*2\.\s*Cerita utama\s*\n+([\s\S]*?)(?=\n#{2,4}\s|\s*$)/.exec(all)?.[1];
  const sentences = (story ?? "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[\p{Lu}"“])/u)
    .slice(0, 3)
    .join(" ");
  const heads = [...all.matchAll(/^###\s+((?:Temuan|Hal)\s+\d+\..*)$/gm)].map(
    (m) => `- ${m[1].trim()}`,
  );
  const o = ["Garis besar yang sudah Anda tulis (disusun kode):"];
  o.push(...heads);
  if (title) o.push(`- Judul laporan: ${title}`);
  if (sentences) o.push(`- Cerita utama: ${sentences}`);
  return o.length > 1 ? o.join("\n") : "";
}

export function promptLembar(input: {
  plan: string;
  /** Null: this part is written without the asked full texts. */
  diminta: string | null;
  sebelumnya: string[];
  tugas: string;
}): string {
  const outline = garisBesar(input.sebelumnya);
  const before = input.sebelumnya.length
    ? `Bagian lembar yang sudah Anda tulis:\n\n${input.sebelumnya.join("\n\n")}\n\n${outline ? `${outline}\n\n` : ""}`
    : "";
  const asked =
    input.diminta === null
      ? ""
      : `Teks utuh yang Anda minta:\n${input.diminta || "(tidak ada)"}\n\n`;
  return `Rencana penyelidikan Anda dari langkah 1 (daftar pertanyaan dan kerangka, bukan kesimpulan):\n${input.plan}\n\n${asked}${before}${input.tugas}`;
}

export function promptKoreksi(input: {
  bagian: string;
  tanda: Tanda[];
}): string {
  return `Bagian lembar yang Anda tulis:\n\n${input.bagian}\n\nPemeriksaan kode mencocokkan setiap hitungan "x dari y" di lembar dengan tabel buku fakta, dan menandai kalimat berikut:\n${JSON.stringify(
    input.tanda.map((t) => ({ kalimat: t.kalimat, alasan: t.alasan })),
    null,
    1,
  )}\n\nPeriksa tiap tanda terhadap TABEL BUKU FAKTA. Betulkan hanya kalimat yang ditandai: pakai angka tabel dengan kata kerja yang cocok dengan yang dihitung, atau tulis kalimatnya tanpa angka. Jangan mengubah kalimat lain dan jangan menambah isi. Tanda yang keliru dibiarkan. Setiap "lama" disalin persis dari lembar di atas dan muncul tepat sekali. Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari lembar","baru":"teks pengganti"}]}`;
}

/** What the report may say about cause and effect (writer and editor). */
export const TANPA_JANJI_SEBAB =
  "Tulis apa yang dilakukan AI dan apa yang tertulis di halaman. Jangan menulis bahwa mengubah halaman akan membuat AI menyebut klinik atau mendatangkan pasien.";
/** What code writes around the seven sections (writer and editor: the
 * editor once had none of it and was allowed to fix "shape", review 108b
 * B1). */
const KOTAK_KODE =
  'Laporan ini berisi tujuh bagian bernomor 1 sampai 7. Jangan menulis bagian 8, daftar isi, kotak "Cara kerja audit ini", atau lampiran: kode memasang kotak "Cara kerja audit ini" sesudah pembuka laporan dan sebelum bagian 1, dan "Lampiran. Pertanyaan dan jawaban lengkap, per putaran" di akhir.';
const TABEL_KODE = `${KOTAK_KODE} Baris berisi [[tabel:pertanyaan]], [[tabel:merek]], [[tabel:situs]], atau [[tabel:profil]] disalin persis pada tempatnya, sendirian di barisnya: kode memasang tabelnya, jadi jangan menulis tabel itu sendiri.`;

/** Outside sources (the founder, 8 December 2026: "kasih URL di footnote
 * akhir poin ini"): the address the sheet gives becomes a Markdown
 * footnote at the end of its point. Code keeps them whole and numbers
 * them in the assembly (`pisahCatatanKaki`). */
export const CATATAN_KAKI =
  'Bila lembar menulis alamat lengkap sebuah sumber di luar situs klinik (misalnya artikel berita atau direktori bisnis online), jadikan alamat itu catatan kaki Markdown di akhir poinnya: tanda "[^1]" langsung sesudah tanda baca penutup poin itu, dan baris "[^1]: https://…" di akhir bagian yang Anda tulis. Salin alamatnya persis dari lembar, dan pakai nomor yang belum dipakai di bagian yang sudah ditulis. Bila lembar tidak menulis alamatnya, sebut nama sumbernya saja, tanpa catatan kaki.';

/**
 * The gold example as this recipe shows it: without its section 8
 * ("Cara kerja dan batasnya"); here code writes that part as the box
 * "Cara kerja audit ini" in front and one appendix at the end, and the
 * report has seven sections. What the writing rules forbid and the example
 * still shows is shown the way the rules say (`EMAS_SESUAI_ATURAN`, as
 * `goldForWriter` does for a few phrases; the approved file is left as it
 * is): the data line under the title becomes "Audit <tanggal>", the role
 * line under each job ("Dikerjakan admin situs …") goes, "Tiga pekerjaan,
 * berurutan" becomes "Tiga hal yang perlu dikerjakan, sesuai
 * prioritasnya", and the pairs of `EMAS_SESUAI_ATURAN` apply.
 */
export function emasTujuhBagian(): string {
  let text = emasDasar();
  for (const [lama, baru] of EMAS_SESUAI_ATURAN)
    text = text.split(lama).join(baru);
  return `${text.trimEnd()}\n\n(Bagian 8 contoh emas, "Cara kerja dan batasnya", tidak ditampilkan: di laporan ini kotak "Cara kerja audit ini" dipasang kode sesudah pembuka dan sebelum bagian 1, dan satu lampiran, "Lampiran. Pertanyaan dan jawaban lengkap, per putaran", dipasang kode di akhir.)\n`;
}

/** The gold example up to its section 7, with the founder's head and
 * closing line and without role lines, before `EMAS_SESUAI_ATURAN`. */
export function emasDasar(): string {
  const gold = goldForWriter(GOLD_EXAMPLE);
  const at = gold.search(/^## 8\. Cara kerja dan batasnya/m);
  return (at >= 0 ? gold.slice(0, at) : gold)
    .replace(/^8\. Cara kerja dan batasnya\n/m, "")
    .replace(
      /^Diperiksa (\d{1,2} \p{L}+ \d{4}) ·[^\n]*$/mu,
      (_m, tanggal: string) => `Audit ${tanggal}`,
    )
    .replace(/^_Dikerjakan\b[^\n]*_[ \t]*\n(?:[ \t]*\n)?/gm, "")
    .replace(
      /^\*\*Tiga pekerjaan, berurutan\*\*/m,
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya**",
    )
    .replace(/\n---\s*$/, "");
}

/** The writer's text, as `recipe-report.ts` builds it (L3), with the
 * seven-section gold example. */
export function dasarPenulis(writerSheet: string): string {
  return `${RULES_TEXT}\n\n=== lembar-temuan.md ===\n\n${writerSheet}\n\n=== contoh-emas.md ===\n\n${emasTujuhBagian()}`;
}

/** The writer's calls. `kira`: the visible characters expected, from the
 * report of 5 December for this clinic without its code-made parts. */
export const BAGIAN_NASKAH = [
  {
    langkah: "naskah-1",
    kira: 8_500,
    tugas:
      'Tulis bagian pertama laporan saja: judul; satu baris pendek "Audit <tanggal>" di bawah judul, dengan tanggal jawaban AI diambil seperti tertulis di data laporan di lembar; pembuka "Laporan ini menjawab empat hal.", lalu keempat hal itu, satu per baris, masing-masing dibuka dengan **Pertama**, **Kedua**, **Ketiga**, dan **Keempat**; bagian 1 (Jawaban singkat); dan bagian 2 (Posisi klinik Anda). Angka jumlah pertanyaan dan jawaban tidak ditulis di baris "Audit <tanggal>": kotak "Cara kerja audit ini" yang dipasang kode sesudah pembuka sudah memuatnya. Bagian 1 ditutup seperti di contoh emas dengan tiga hal yang perlu dikerjakan, sesuai prioritasnya ("Pertama, …", "Kedua, …", "Ketiga, …"), memakai judul dan urutan Hal 1, Hal 2, dan Hal 3 dari lembar. Berhenti sesudah bagian 2.',
  },
  {
    langkah: "naskah-2",
    kira: 11_500,
    tugas:
      "Lanjutkan laporan di bawah tanpa mengulanginya. Tulis pembuka bagian 3 (Mengapa hasilnya seperti ini) dan Temuan 1 sampai Temuan 4. Berhenti sesudah Temuan 4.",
  },
  {
    langkah: "naskah-3",
    kira: 12_000,
    tugas:
      'Lanjutkan laporan di bawah tanpa mengulanginya. Tulis sisa bagian 3: Temuan 5 sampai temuan terakhir di lembar. Berhenti sesudah temuan terakhir. Kalau lembar tidak punya temuan sesudah Temuan 4, jawab hanya dengan satu baris: "(tidak ada temuan lagi)".',
  },
  {
    langkah: "naskah-4",
    kira: 8_500,
    tugas:
      "Lanjutkan laporan di bawah tanpa mengulanginya. Tulis bagian 4 (Siapa yang disebut) dan bagian 5 (Apa kata AI tentang klinik Anda). Berhenti sesudah bagian 5.",
  },
  {
    langkah: "naskah-5",
    kira: 9_500,
    tugas:
      'Lanjutkan laporan di bawah tanpa mengulanginya. Tulis bagian 6 (Bagaimana meningkatkan posisi klinik Anda di mata AI, dengan cek ulang) dan bagian 7 (Hal-hal yang belum menjadi prioritas). Di bagian 6, tiap hal diberi judul "### Hal 1. …", "### Hal 2. …", "### Hal 3. …" dengan judul dari lembar. Berhenti sesudah bagian 7.',
  },
] as const;

export function tugasPenulis(tugas: string, sudah: string): string {
  return `${tugas}\n${EMAS_MENANG}\n${TANPA_JANJI_SEBAB}\n${TABEL_KODE}\n${CATATAN_KAKI}${sudah ? `\n\n=== BAGIAN YANG SUDAH DITULIS ===\n\n${sudah}` : ""}`;
}

export const SISTEM_PENYUNTING = `Anda penyunting laporan klinik Nuave. Aturan menulis:\n\n${aturanPenyunting()}`;

/** The editor's request, as the E5 L5 (no model checker's flags: there
 * is none in this recipe), for one half of the report. */
export function promptPenyunting(input: {
  writerSheet: string;
  draft: string;
  /** The part of the draft this call edits. */
  bagian: string;
  ke: number;
  dari: number;
  hasDecision: boolean;
}): string {
  const flags = codeCheck(input.writerSheet, input.bagian);
  return `CONTOH EMAS (laporan klinik lain, nama rekaan; acuan untuk hal yang tidak diatur aturan menulis, bukan sumber fakta):\n\n${emasTujuhBagian()}\n\nLEMBAR TEMUAN (sumber fakta):\n\n${input.writerSheet}\n\n${input.dari > 1 ? `LAPORAN UTUH (hanya untuk dibaca; jangan menyunting bagian di luar paruh ${input.ke}):\n\n${input.draft}\n\n` : ""}LAPORAN, paruh ${input.ke} dari ${input.dari} (hanya paruh ini yang Anda sunting):\n\n${input.bagian}\n\nTanda dari pemeriksaan kode:\n${JSON.stringify(flags)}\n\n${pindaiPenyunting()}\n\nAnda bekerja pada prosa, kepatuhan pada aturan menulis, dan kesesuaian dengan lembar. Anda tidak memegang halaman sumber atau jawaban AI, jadi jangan mencoba mencocokkan fakta ke sumbernya atau menghitung ulang: fakta yang tidak ada di lembar dihapus, yang ada di lembar dibiarkan. Baca paruh laporan di atas dengan pemindaian akhir. Perbaiki setiap tanda yang benar dan setiap pelanggaran aturan yang Anda temukan, tanpa menambah fakta yang tidak ada di lembar. ${EMAS_MENANG} Setiap pelanggaran aturan menulis boleh Anda betulkan, termasuk pelanggaran bentuk; yang tidak diatur aturan menulis dan sudah mengikuti contoh emas jangan diubah. ${KOTAK_KODE} ${TANPA_JANJI_SEBAB} Selaraskan istilah dan nada paruh ini dengan seluruh laporan: satu nama untuk satu hal, dan nada yang sama dari bagian 1 sampai bagian 7. Baris [[tabel:…]], judul bagian, dan catatan kaki (tanda [^1] dan baris "[^1]: alamat") jangan diubah atau dihapus. ${input.hasDecision ? "" : "Pengelola klinik tidak menanyakan keputusan apa pun; jangan menambah bagian jawaban atas keputusan. "}Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari laporan, cukup panjang supaya unik","baru":"teks pengganti"}]}. Paling banyak 20 pasangan.`;
}

/** The writing rules as the editor gets them: without the two points of
 * the final scan that ask for the source pages and a recount by evidence
 * number (14 and 16). The editor holds neither; it works on the prose,
 * on the rules, and on agreement with the sheet. */
export function aturanPenyunting(): string {
  const at = RULES_TEXT.indexOf("## 12. Pemindaian akhir");
  const out: string[] = [];
  let skip = false;
  for (const line of RULES_TEXT.slice(at).split("\n")) {
    const n = /^(\d+)\.\s/.exec(line)?.[1];
    if (n) skip = n === "14" || n === "16";
    if (!skip) out.push(line);
  }
  return `${RULES_TEXT.slice(0, at)}${out.join("\n").trimEnd()}\n`;
}

/** The final scan as the editor gets it (`aturanPenyunting`). */
export function pindaiPenyunting(): string {
  const t = aturanPenyunting();
  return t.slice(t.indexOf("## 12. Pemindaian akhir")).trimEnd();
}

/** The draft in two halves at a section heading: sections 1 to 3, and
 * the rest. A draft with no such heading is one half. */
export function paruhDraf(draft: string): string[] {
  const at = draft.search(/^##\s+4\./m);
  return at > 0 ? [draft.slice(0, at), draft.slice(at)] : [draft];
}

// ---- The requests of each call ---------------------------------------

/** What a call sends: its step, role and texts (the call settings,
 * allowance and time limit, are `biaya.ts`'s). */
export type IsiPanggilan = Pick<
  Panggilan,
  "langkah" | "peran" | "system" | "cached" | "user"
>;

/** An investigator call: its system text, the material in the cache
 * (`bahanPenyelidik(k).cached`), and the step's request. */
export function panggilanPenyelidik(
  langkah: string,
  cached: string,
  user: string,
): IsiPanggilan {
  return {
    langkah,
    peran: "penyelidik",
    system: SISTEM_PENYELIDIK,
    cached,
    user,
  };
}

/** A writer call: the rules, the sheet as the writer gets it, the gold
 * example, then the task with the parts already written (`sudah`: the
 * earlier answers, each trimmed, joined by a blank line). */
export function panggilanPenulis(
  langkah: string,
  writerSheet: string,
  tugas: string,
  sudah: string,
): IsiPanggilan {
  return {
    langkah,
    peran: "penulis",
    user: `${dasarPenulis(writerSheet)}\n\n=== TUGAS ===\n${tugasPenulis(tugas, sudah)}`,
  };
}

/** An editor call on half `ke` of the draft (`sunting-1`, `sunting-2`). */
export function panggilanPenyunting(
  input: Parameters<typeof promptPenyunting>[0],
): IsiPanggilan {
  return {
    langkah: `sunting-${input.ke}`,
    peran: "penyunting",
    system: SISTEM_PENYUNTING,
    user: promptPenyunting(input),
  };
}

/** A call's texts as the runner writes them to `prompt/NN-<langkah>.txt`. */
export function teksPrompt(p: Pick<Panggilan, "system" | "cached" | "user">) {
  return `=== SYSTEM ===\n${p.system ?? "(tidak ada)"}\n\n=== BAHAN (tembolok) ===\n${p.cached ?? "(tidak ada)"}\n\n=== USER ===\n${p.user}`;
}

/** A call's fingerprint, as the runner keys a saved answer by it: the
 * first 16 hex characters of the SHA-256 of its three texts. */
export async function sidikPanggilan(
  p: Pick<Panggilan, "system" | "cached" | "user">,
): Promise<string> {
  return (
    await sha256Hex(`${p.system ?? ""}\u0000${p.cached ?? ""}\u0000${p.user}`)
  ).slice(0, 16);
}
