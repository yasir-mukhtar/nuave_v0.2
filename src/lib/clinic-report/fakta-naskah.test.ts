// Spec 032 R-05, R-06, R-07 (PR E4, Astra `84-astra-e4.md`) on synthetic
// snippets: the priority rule (no search that shows new work, no priority;
// the one exception is a measured opening-hours mismatch), the writer's
// draft against its sheet, and the reader's verdicts with their passages.
// The same rules on the real Nirmala case: `scripts/clinic-replay/naskah.spec.ts`.
import { describe, expect, it } from "vitest";

import type { SearchIndex } from "./evidence-table";
import type { FactBook } from "./fact-book";
import {
  jsonObject,
  kelayakanPrioritas,
  parseBagian,
  sintesisPrompt,
  UnreadableSheetError,
  type HasilLembar,
  type SaranHasil,
} from "./fakta-lembar";
import {
  hapusHal,
  hapusKlaim,
  naskahInput,
  parsePembaca,
  pasanganLengkap,
  periksaNaskah,
  terapkanPutusan,
} from "./fakta-naskah";
import { bacaJam, selisihJam } from "./jam-buka";

const ev = (id: string, label: string, text: string) => ({
  id,
  kind: (id.startsWith("C")
    ? "chatgpt"
    : id.startsWith("P")
      ? "profil"
      : "halaman") as "chatgpt" | "profil" | "halaman",
  label,
  status: "terambil" as const,
  text,
  numbers: [],
});
const book: FactBook = {
  facts: {
    "chatgpt.P1.sendiri": { x: 1, y: 5, ids: ["C-P1-2"] },
    "chatgpt.P2.sendiri": { x: 3, y: 5, ids: ["C-P2-1"] },
    "chatgpt.A2.sendiri": { x: 1, y: 5, ids: ["C-A2-3"] },
  },
  evidence: {
    "H-2": ev(
      "H-2",
      "halaman situs klinik.test/behel",
      "Cek Harga Pasang Behel. drg. Yudi, Sp.Ort Dokter Gigi Spesialis Orthodontist. Senin–Jumat 08.00–21.00",
    ),
    "P-1": ev("P-1", "profil Google klinik", "senin 09.00–20.00"),
    "C-P1-2": ev(
      "C-P1-2",
      "ChatGPT",
      "Cocok untuk konsultasi behel dengan dokter spesialis.",
    ),
  },
};
const index = {
  kind: "search-index",
  docs: [
    { ...book.evidence["H-2"], url: "https://klinik.test/behel" },
    { ...book.evidence["P-1"] },
    {
      ...ev(
        "H-1",
        "beranda klinik.test",
        "Diskon 10% untuk Pelajar & Mahasiswa",
      ),
      url: "https://klinik.test/",
      gambar: {
        teks: "Promo: diskon 10% untuk pelajar, berlaku untuk semua perawatan gigi",
        jumlah: 1,
        numbers: [],
      },
    },
  ],
} as unknown as SearchIndex;

function saran(over: Partial<SaranHasil>): SaranHasil {
  return {
    nomor: 1,
    sasaran: "Halaman behel",
    sasaranBukti: ["H-2"],
    sasaranIds: ["H-2"],
    perubahan: "Tulis harga.",
    jenisPerubahan: "tambah",
    temuan: [1],
    status: "tidak-ditemukan",
    prioritas: null,
    alasan: [],
    keadaan: {
      teks: "",
      tampil: "",
      jenis: "ketiadaan",
      kutipan: [],
      cari: [],
    },
    dekat: [],
    jejak: [],
    dasarDibuang: [],
    ...over,
  };
}
const cari = (frasa: string, extra: object = {}) => ({
  frasa,
  tempat: "halaman situs klinik.test/behel",
  dicari: 1,
  ditemukan: [],
  diSitus: [],
  diLuar: [],
  dilewati: [],
  belumPasti: [],
  tidakDiManaPun: false,
  ...extra,
});

describe("opening hours read from a quote (jam-buka.ts)", () => {
  it("reads day ranges and single days, each with the hours after it", () => {
    const j = bacaJam("Senin–Jumat 08.00–21.00 · Sabtu 08.00–18.00");
    expect(j.get(1)).toEqual({ buka: 480, tutup: 1260 });
    expect(j.get(5)).toEqual({ buka: 480, tutup: 1260 });
    expect(j.get(6)).toEqual({ buka: 480, tutup: 1080 });
    expect(j.has(7)).toBe(false);
  });
  it("measures a mismatch only between two sources on the same day", () => {
    expect(
      selisihJam(
        { id: "H-2", teks: "Senin–Jumat 08.00–21.00" },
        { id: "P-1", teks: "Senin 09.00–20.00" },
      ),
    ).toEqual({
      hari: "Senin",
      a: { id: "H-2", jam: "08.00–21.00" },
      b: { id: "P-1", jam: "09.00–20.00" },
    });
    // Same hours, no shared day, one source, or no hours: nothing measured.
    expect(
      selisihJam(
        { id: "H-2", teks: "Senin 08.00–21.00" },
        { id: "P-1", teks: "Senin 08:00 - 21:00" },
      ),
    ).toBeNull();
    expect(
      selisihJam(
        { id: "H-2", teks: "Sabtu 08.00–18.00" },
        { id: "P-1", teks: "Senin 09.00–20.00" },
      ),
    ).toBeNull();
    expect(
      selisihJam(
        { id: "H-2", teks: "Senin 08.00–21.00" },
        { id: "H-2", teks: "Senin 09.00–20.00" },
      ),
    ).toBeNull();
    expect(
      selisihJam(
        { id: "H-2", teks: "Cek Harga Pasang Behel" },
        { id: "P-1", teks: "Klinik gigi di Depok" },
      ),
    ).toBeNull();
  });
});

describe("the priority rule (Astra, point 3)", () => {
  it("a price search code read in the target is proof; an empty phrase search, an unsure state or an 'ubah' label is not", () => {
    expect(
      kelayakanPrioritas(
        saran({
          keadaan: {
            teks: "",
            tampil: "",
            jenis: "ketiadaan",
            kutipan: [],
            cari: [cari("harga:*")],
          },
        }),
      ).layak,
    ).toBe(true);
    const phrase = kelayakanPrioritas(
      saran({
        keadaan: {
          teks: "",
          tampil: "",
          jenis: "ketiadaan",
          kutipan: [],
          cari: [cari("nama dokter ortodonti")],
        },
      }),
    );
    expect(phrase.layak).toBe(false);
    expect(phrase.alasan).toContain("frasa persis tidak ditemukan bukan bukti");
    const ubah = kelayakanPrioritas(
      saran({
        status: "belum-pasti",
        jenisPerubahan: "ubah",
        keadaan: {
          teks: "",
          tampil: "",
          jenis: "kutipan",
          kutipan: [
            { id: "H-2", sumber: "", teks: "Cek Harga Pasang Behel" },
            { id: "P-1", sumber: "", teks: "senin 09.00–20.00" },
          ],
          cari: [],
        },
      }),
    );
    // Two quotes are not a measured mismatch unless code read one.
    expect(ubah.layak).toBe(false);
    // An unsure price search (a failed or image-only page) is not proof.
    expect(
      kelayakanPrioritas(
        saran({
          status: "belum-pasti",
          keadaan: {
            teks: "",
            tampil: "",
            jenis: "ketiadaan",
            kutipan: [],
            cari: [cari("harga:*", { belumPasti: ["H-2 gagal diambil"] })],
          },
        }),
      ).layak,
    ).toBe(false);
  });
  it("a measured mismatch between the site and the profile is the one exception, whatever the verb", () => {
    for (const perubahan of [
      "Samakan jam buka.",
      "Cantumkan jam yang benar.",
      "Perbarui profil Google.",
    ]) {
      const k = kelayakanPrioritas(
        saran({
          status: "belum-pasti",
          jenisPerubahan: "ubah",
          perubahan,
          selisih: {
            hari: "Senin",
            a: { id: "H-2", jam: "08.00–21.00" },
            b: { id: "P-1", jam: "09.00–20.00" },
          },
        }),
      );
      expect(k.layak).toBe(true);
      expect(k.alasan).toContain("konfirmasi jam yang benar, lalu samakan");
    }
  });
  it("the synthesis sees the real status of each suggestion (outside review)", () => {
    const text = sintesisPrompt({
      rencanaText: "{}",
      temuan: "",
      saran: [
        saran({ nomor: 1, kelayakan: { layak: true, alasan: "" } }),
        saran({
          nomor: 2,
          status: "belum-pasti",
          kelayakan: { layak: false, alasan: "" },
        }),
      ],
    });
    expect(text).toContain(
      "S1 [dicari kode di sasaran: tidak ditemukan; tambah; boleh menjadi prioritas]",
    );
    expect(text).toContain(
      "S2 [belum dapat dipastikan; tambah; tidak boleh menjadi prioritas]",
    );
  });
});

describe("model answers with missing fields or trailing text (outside review)", () => {
  it("reads the first whole JSON object, even with a '}' in the text after it or inside a string", () => {
    expect(
      jsonObject('Berikut: {"a": "x } y", "b": {"c": 1}} Catatan: {lainnya}'),
    ).toEqual({ a: "x } y", b: { c: 1 } });
    expect(() => jsonObject('{"a": 1')).toThrow(UnreadableSheetError);
  });
  it("an L1 item with a missing or wrongly typed field is marked, never read as '' or 0", () => {
    const b = parseBagian(
      JSON.stringify({
        temuan: [{ judul: "Tanpa nomor", lihat: [{ jenis: "hitungan" }] }],
        saran: [
          {
            nomor: "2",
            sasaran: "x",
            perubahan: "y",
            jenis_perubahan: "tambah",
            temuan: [1, "tiga"],
            keadaan_sekarang: {},
          },
        ],
      }),
    );
    expect(b.temuan[0].kurang).toEqual(["nomor"]);
    expect(b.temuan[0].lihat[0].kurang).toEqual(["teks"]);
    expect(b.saran[0].kurang).toEqual(["nomor", "temuan"]);
  });
  it("a reader's verdict or pair with a missing field is rejected and shown", () => {
    const j = parsePembaca(
      '{"saran": [{"nomor": 1, "putusan": "buang", "bukti": "H-2"}], "pasangan": [{"lama": "a"}]} selesai }',
    );
    expect(j.saran[0].kurang).toEqual(["petikan", "perlu_dilakukan"]);
    const v = terapkanPutusan([saran({ prioritas: 1 })], j.saran, index);
    expect(v.putusan[0]).toMatchObject({ diterapkan: false });
    expect(v.putusan[0].catatan).toContain("petikan, perlu_dilakukan");
    expect(v.saran[0].prioritas).toBe(1);
    expect(pasanganLengkap(j)).toEqual({
      pairs: [],
      rusak: [
        { lama: "a", baru: "", alasan: ["Kolom tidak ada atau kosong: baru."] },
      ],
    });
    expect(() => parsePembaca('{"saran": []}')).toThrow(UnreadableSheetError);
  });
});

describe("the reader's verdicts (R-07, PR E4)", () => {
  const list = () => [
    saran({
      nomor: 1,
      prioritas: 1,
      kelayakan: { layak: true, alasan: "harga" },
    }),
    saran({
      nomor: 4,
      kelayakan: { layak: false, alasan: "tidak ada pencarian" },
    }),
    saran({
      nomor: 5,
      sasaranBukti: ["H-1"],
      sasaranIds: ["H-1"],
      kelayakan: { layak: false, alasan: "tidak ada pencarian" },
    }),
  ];
  it("a passage in the target applies; in alt text it is marked; outside the target or not there it is rejected; pertahankan never makes a priority", () => {
    const r = terapkanPutusan(
      list(),
      [
        {
          nomor: 4,
          putusan: "buang",
          bukti: "H-2",
          petikan: "Sp.Ort Dokter Gigi Spesialis Orthodontist",
          perlu_dilakukan: "",
        },
        {
          nomor: 5,
          putusan: "pertahankan",
          bukti: "H-1",
          petikan: "berlaku untuk semua perawatan gigi",
          perlu_dilakukan: "",
        },
        {
          nomor: 1,
          putusan: "turunkan",
          bukti: "C-P1-2",
          petikan: "Cocok untuk konsultasi behel dengan dokter spesialis.",
          perlu_dilakukan: "",
        },
        {
          nomor: 1,
          putusan: "turunkan",
          bukti: "H-2",
          petikan: "Harga mulai Rp5.000.000",
          perlu_dilakukan: "",
        },
      ],
      index,
    );
    expect(
      r.putusan.map((v) => [v.nomor, v.diterapkan, v.dariGambar ?? false]),
    ).toEqual([
      [4, true, false],
      [5, false, true],
      [1, false, false],
      [1, false, false],
    ]);
    expect(r.putusan[1].catatan).toContain(
      "pertahankan tidak menjadikan saran ini prioritas",
    );
    expect(r.putusan[2].catatan).toContain("bukan bagian dari sasaran");
    expect(r.putusan[3].catatan).toBe(
      "Putusan kedua untuk S1; hanya yang pertama dipakai.",
    );
    expect(r.saran.map((s) => s.prioritas)).toEqual([1, null, null]);
    expect(r.turun).toEqual([]);
  });
  it("turunkan with a passage from the target moves a priority out; code removes its Hal and renumbers", () => {
    const r = terapkanPutusan(
      [
        saran({
          nomor: 1,
          prioritas: 1,
          kelayakan: { layak: true, alasan: "" },
        }),
        saran({
          nomor: 3,
          prioritas: 2,
          kelayakan: { layak: true, alasan: "" },
        }),
      ],
      [
        {
          nomor: 1,
          putusan: "turunkan",
          bukti: "H-2",
          petikan: "Cek Harga Pasang Behel",
          perlu_dilakukan: "Periksa dulu.",
        },
      ],
      index,
    );
    expect(r.saran.map((s) => s.prioritas)).toEqual([null, 1]);
    expect(r.turun).toEqual([1]);
    const draft = [
      "## 6. Bagaimana meningkatkan",
      "",
      "### Hal 1. Harga",
      "",
      "Teks harga. [[klaim:S1]]",
      "",
      "### Hal 2. Jam",
      "",
      "Teks jam. [[klaim:S3]]",
      "",
      "## 7. Belum prioritas",
    ].join("\n");
    const h = hapusHal(draft, r.turun);
    expect(h.dihapus).toEqual(["Hal 1. Harga"]);
    expect(hapusKlaim(h.text)).toBe(
      "## 6. Bagaimana meningkatkan\n\n### Hal 1. Jam\n\nTeks jam.\n\n## 7. Belum prioritas",
    );
  });
});

describe("the writer's draft against its sheet (R-06, PR E4)", () => {
  const hasil = {
    text: "",
    dropped: [],
    dugaan: [],
    dikembalikan: 0,
    rujukan: { total: 0, dikenal: 0 },
    klaim: [
      {
        id: "T1.1",
        temuan: 1,
        jenis: "hitungan",
        teks: "ChatGPT menyebut klinik di {{chatgpt.P2.sendiri}} jawaban ortodonti, dan situs Anda dikutip.",
      },
      {
        id: "T2.1",
        temuan: 2,
        jenis: "kutipan",
        teks: 'ChatGPT menulis {{kutip:C-P1-2:"Cocok untuk konsultasi behel dengan dokter spesialis."}}',
      },
      {
        id: "T4.8",
        temuan: 4,
        jenis: "hitungan",
        teks: "Untuk cicilan, klinik hadir di {{chatgpt.A2.sendiri}} jawaban.",
      },
    ],
    judulTemuan: { 1: "Ortodonti", 2: "Behel", 4: "Cicilan" },
    saran: [
      saran({
        nomor: 1,
        prioritas: 1,
        keadaan: {
          teks: 'Halaman menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
          tampil: "",
          jenis: "ketiadaan",
          kutipan: [],
          cari: [],
        },
        kelayakan: { layak: true, alasan: "harga" },
      }),
      saran({ nomor: 2, kelayakan: { layak: false, alasan: "frasa saja" } }),
    ],
  } as unknown as HasilLembar;
  const input = naskahInput(hasil, book);
  const ok = [
    "## 3. Mengapa",
    "",
    "ChatGPT menyebut klinik di {{chatgpt.P2.sendiri}} jawaban ortodonti, dan situs Anda dikutip. [[klaim:T1.1]]",
    "",
    'ChatGPT menulis {{kutip:C-P1-2:"Cocok untuk konsultasi behel dengan dokter spesialis."}} [[klaim:T2.1]]',
    "",
    "### Hal 1. Tulis harga",
    "",
    'Halaman menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}. [[klaim:S1]]',
  ].join("\n");

  it("lists claims by number, priorities apart, and no raw evidence", () => {
    expect(input.text).toContain("[T1.1] (hitungan)");
    expect(input.text).toContain("## Saran yang boleh menjadi prioritas");
    expect(input.text).toContain("[S1] Prioritas 1.");
    expect(input.text).toContain("Mengapa bukan prioritas: frasa saja");
    expect(input.text).not.toContain("Sp.Ort");
    expect(periksaNaskah(ok, input, book).masalah).toEqual([]);
  });

  it.each([
    [
      "an unknown reference",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "{{chatgpt.P9.sendiri}} jawaban ortodonti",
      "Rujukan chatgpt.P9.sendiri tidak ada di lembar",
    ],
    [
      "a valid key of another finding",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "{{chatgpt.A2.sendiri}} jawaban ortodonti",
      "Rujukan chatgpt.A2.sendiri milik klaim T4.8",
    ],
    [
      "a quote moved to another source",
      '{{kutip:H-2:"Cek Harga Pasang Behel"}}',
      '{{kutip:C-P1-2:"Cek Harga Pasang Behel"}}',
      "Kutipan dipindah ke sumber lain: lembar H-2 (klaim S1)",
    ],
    [
      "a typed count",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "3 dari 5 jawaban ortodonti",
      "Hitungan diketik",
    ],
    [
      "a factual paragraph without a claim number",
      " [[klaim:T2.1]]",
      "",
      "Paragraf faktual tanpa nomor klaim",
    ],
    [
      "a claim the sheet does not have",
      "[[klaim:T1.1]]",
      "[[klaim:T1.1,T7.3]]",
      "Klaim T7.3 tidak ada di lembar",
    ],
    [
      "a non-priority suggestion written as Hal",
      "[[klaim:S1]]",
      "[[klaim:S1,S2]]",
      "Saran S2 bukan prioritas di lembar",
    ],
  ])("holds %s", (_name, lama, baru, pesan) => {
    expect(ok.split(lama).length).toBe(2);
    const r = periksaNaskah(ok.replace(lama, baru), input, book);
    expect(r.masalah.join(" | ")).toContain(pesan);
  });

  it('"dikutip" → "menyebabkan" with the same reference is not held: the word goes to the reader and the card', () => {
    const r = periksaNaskah(
      ok.replace(
        "dan situs Anda dikutip.",
        "karena situs Anda menyebabkan rekomendasi itu.",
      ),
      input,
      book,
    );
    expect(r.masalah).toEqual([]);
    expect(r.kataBaru.flatMap((k) => k.kata)).toContain("menyebabkan");
  });
});
