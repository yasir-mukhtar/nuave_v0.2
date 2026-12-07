// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ReviewCardView from "./ReviewCardView";

// Spec 032 PR E1: what the review card says about a name form harvest cut
// at 400 phrases, and about a frozen case that changed. The server is a
// fetch stub returning a card.

function card(dropped: number) {
  return {
    orderId: "o1",
    orderNumber: "NV-TEST01",
    clinic: "Nirmala Dental",
    area: "Depok",
    state: "running",
    releaseStatus: "awaiting",
    reason: "case_changed",
    since: null,
    failureCode: null,
    synthetic: true,
    costUsd: 0,
    limitUsd: 10,
    extraUsd: 0,
    heldStage: null,
    version: null,
    canSend: false,
    released: false,
    report: null,
    nameForms: {
      forms: ["Nirmala Dental"],
      classes: [],
      main: [],
      disputed: [],
      dropped,
    },
  };
}

async function open(dropped: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ card: card(dropped) }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    ),
  );
  render(<ReviewCardView orderNumber="NV-TEST01" />);
  fireEvent.change(screen.getByLabelText("Kode uji"), {
    target: { value: "kode-uji" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Buka kartu" }));
  await screen.findByText("Bentuk nama klinik");
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("review card (Spec 032 PR E1)", () => {
  it("says how many phrases went past the 400 cap", async () => {
    await open(3);
    expect(
      screen.getByText(/3 potongan teks lain tidak ikut digolongkan/)
        .textContent,
    ).toContain("melewati batas 400");
  });

  it("says nothing about the cap when no phrase was dropped", async () => {
    await open(0);
    expect(screen.queryByText(/melewati batas 400/)).toBeNull();
  });

  it("names a changed frozen case in plain words", async () => {
    await open(0);
    expect(
      screen.queryByText(/Data pesanan berubah sesudah dibekukan/),
    ).not.toBeNull();
  });
});

// Spec 032 PR E2: a held report's R-08 problems, the PDF and the three
// suggestions with their evidence are on the card.
describe("review card (Spec 032 PR E2)", () => {
  it("shows the R-08 problems of a held report, its PDF state, and each suggestion's evidence and lost base", async () => {
    const held = {
      ...card(0),
      reason: "report_held",
      heldStage: "R-08",
      report: {
        title: "Laporan",
        firstSection: "## Cerita",
        markdown: "# Laporan",
        overview: null,
      },
      checks: {
        passed: false,
        problems: [
          {
            text: 'Hitungan diketik di luar rujukan: "4 dari 5"',
            where: "ChatGPT menyebut Nirmala di 4 dari 5 jawaban.",
          },
        ],
        fixes: ["tanda pisah panjang → koma"],
        notes: [],
        dropped: [
          {
            bagian: "Temuan 2. Harga",
            kalimat: "Ringkasan AI Google selalu menyebut Nirmala.",
            alasan: ["Kata mutlak"],
          },
        ],
        undone: [],
        accepted: [
          {
            lama: "di {{chatgpt.P1.sendiri}} jawaban",
            baru: "di {{chatgpt.P2.sendiri}} jawaban",
            rujukanBerubah:
              "Rujukan berubah: chatgpt.P1.sendiri (1 dari 5) → chatgpt.P2.sendiri (3 dari 5)",
          },
        ],
        saran: [
          {
            judul: "Tulis harga behel",
            temuan: [2],
            rujukan: [
              { key: "chatgpt.P1.sendiri", nilai: "1 dari 5", ids: ["C-P1-1"] },
            ],
            kutipan: [
              {
                id: "H-1",
                sumber: "halaman situs nirmala.test/behel",
                teks: "Pasang behel dengan promo cicilan",
              },
            ],
            bukti: [{ id: "H-2", sumber: "halaman situs nirmala.test/promo" }],
            dasarDibuang: [
              "Temuan 2. Harga: Ringkasan AI Google selalu menyebut Nirmala.",
            ],
          },
        ],
      },
      pdf: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ card: held }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    render(<ReviewCardView orderNumber="NV-TEST01" />);
    fireEvent.change(screen.getByLabelText("Kode uji"), {
      target: { value: "kode-uji" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buka kartu" }));
    await screen.findByText("Pemeriksaan kode");
    expect(screen.getByText(/Ditahan: 1 masalah/)).toBeTruthy();
    expect(
      screen.getByText('Hitungan diketik di luar rujukan: "4 dari 5"'),
    ).toBeTruthy();
    expect(
      screen.getByText("PDF dicetak sesudah pemeriksaan kode lulus."),
    ).toBeTruthy();
    expect(screen.getByText("1. Tulis harga behel")).toBeTruthy();
    expect(screen.getByText("Dasar: Temuan 2")).toBeTruthy();
    expect(
      screen.getByText(/H-1, halaman situs nirmala.test\/behel/),
    ).toBeTruthy();
    // The page a kept sentence cites stands as evidence (H-2).
    expect(screen.getByText("halaman situs nirmala.test/promo")).toBeTruthy();
    // Dropped sentences are a warning, never evidence.
    expect(screen.getByText("Dasar saran ini dibuang")).toBeTruthy();
    // A reader pair that swapped a reference is flagged.
    expect(
      screen.getByText(/1 suntingan pembaca mengganti rujukan atau kutipan/),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /Suntingan pembaca yang diterima/ }),
    );
    expect(
      await screen.findByText(/^Rujukan berubah: chatgpt.P1.sendiri/),
    ).toBeTruthy();
    // Fixed words only under "Dibetulkan kode".
    expect(screen.getByText("Dibetulkan kode (1)")).toBeTruthy();
    expect(screen.queryByText(/tidak dibetulkan/)).toBeNull();
    expect(
      screen.getByText(/1 kalimat dari temuan dasarnya dibuang kode/),
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Kirim" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});

// Spec 032 PR E3: the investigator's suggestions with the state now and the
// evidence behind it, refused or moved out of the priorities by code.
describe("review card (Spec 032 PR E3)", () => {
  it("shows each suggestion's state now (a quote, or what code searched and where it found it) and why code refused it or left it out of the priorities", async () => {
    const lembarCard = {
      ...card(0),
      reason: "report_done",
      report: {
        title: "Laporan",
        firstSection: "## Cerita",
        markdown: "# Laporan",
        overview: null,
      },
      checks: {
        passed: true,
        problems: [],
        fixes: [],
        notes: [],
        dropped: [],
        undone: [],
        accepted: [],
        saran: [],
        lembar: {
          saran: [
            {
              nomor: 1,
              sasaran: "Halaman pasang behel",
              perubahan: "Tulis harga behel sebagai teks.",
              jenisPerubahan: "tambah",
              temuan: [3],
              status: "tidak-ditemukan",
              prioritas: 1,
              dekat: [
                {
                  id: "H-2",
                  sumber: "halaman situs nirmala.test/pasang-behel",
                  teks: "drg. Yudi Sugiarto, Sp.Ort MARS Dokter Gigi Spesialis Orthodontist",
                },
              ],
              jejak: [
                'Saran meminta hal yang sudah ada. Keadaan sekarang ditolak: "Sp.Ort" tertulis di H-2.',
              ],
              alasan: [],
              keadaan: {
                teks: 'Halaman menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
                tampil:
                  'Halaman menulis "Cek Harga Pasang Behel" (halaman situs nirmala.test/pasang-behel).',
                jenis: "kutipan",
                kutipan: [
                  {
                    id: "H-2",
                    sumber: "halaman situs nirmala.test/pasang-behel",
                    teks: "Cek Harga Pasang Behel",
                  },
                ],
                cari: [
                  {
                    frasa: "spesialis ortodonti",
                    tempat: "halaman situs nirmala.test/pasang-behel",
                    dicari: 2,
                    ditemukan: [],
                    diSitus: [],
                    diLuar: [],
                    dilewati: [],
                    belumPasti: [],
                    tidakDiManaPun: false,
                  },
                ],
              },
              dasarDibuang: [],
            },
            {
              nomor: 3,
              sasaran: "Halaman promo",
              perubahan: "Tulis apakah diskon pelajar berlaku untuk behel.",
              jenisPerubahan: "tambah",
              temuan: [3],
              status: "ditolak",
              prioritas: null,
              alasan: ["Saran meminta hal yang sudah ada."],
              keadaan: {
                teks: "Situs menulis diskon pelajar tanpa keterangan.",
                jenis: "ketiadaan",
                kutipan: [],
                cari: [
                  {
                    frasa: "berlaku untuk semua perawatan gigi",
                    tempat: "seluruh situs nirmala.test yang kami baca",
                    dicari: 20,
                    ditemukan: [
                      {
                        id: "H-1",
                        sumber: "halaman situs nirmala.test",
                        teks: "diskon 10% untuk pelajar dan mahasiswa, berlaku untuk semua perawatan gigi",
                        gambar: true,
                      },
                    ],
                    belumPasti: [],
                  },
                ],
              },
              dasarDibuang: [],
            },
            {
              nomor: 4,
              sasaran: "Halaman promo pesaing",
              perubahan: "Tambahkan harga promo behel.",
              jenisPerubahan: "tambah",
              temuan: [4],
              status: "belum-pasti",
              prioritas: null,
              alasan: [
                "Dikeluarkan dari prioritas: keadaan sekarang belum dapat dipastikan.",
              ],
              keadaan: {
                teks: "Pesaing tidak menulis harga promo.",
                jenis: "ketiadaan",
                kutipan: [],
                cari: [
                  {
                    frasa: "promo behel",
                    tempat: "halaman situs pesaing.test/promo",
                    dicari: 1,
                    ditemukan: [],
                    belumPasti: [
                      "H-19 (halaman situs pesaing.test/promo) gagal diambil",
                    ],
                  },
                ],
              },
              dasarDibuang: [],
            },
          ],
          dugaan: [
            {
              id: "T3.7",
              teks: "Dugaan kami, AI memakai direktori.",
              temuan: [3],
            },
          ],
          dikembalikan: 2,
          kembali: [
            {
              id: "S1",
              teks: "Halaman pasang behel",
              masalah: ["Saran meminta hal yang sudah ada."],
              pengganti:
                "Halaman pasang behel: belum menyebut dokter spesialis ortodonti",
            },
          ],
          rujukan: { total: 49, dikenal: 48 },
          panggilan: [
            {
              langkah: "rencana",
              percobaan: 1,
              masuk: 43226,
              keluar: 1440,
              ms: 0,
              costUsd: 0,
            },
          ],
        },
      },
      pdf: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ card: lembarCard }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    render(<ReviewCardView orderNumber="NV-TEST01" />);
    fireEvent.change(screen.getByLabelText("Kode uji"), {
      target: { value: "kode-uji" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buka kartu" }));
    await screen.findByText("Saran penyelidik dan keadaan sekarang");
    expect(
      screen.getByText(
        /Rujukan dikenal pada jawaban pertama: 48 dari 49 \(98%\)/,
      ),
    ).toBeTruthy();
    // The state now is shown filled, never with its braces.
    expect(
      screen.getByText(/Halaman menulis "Cek Harga Pasang Behel"/),
    ).toBeTruthy();
    // An "add" is never "lolos": the exact phrase was not found, and the
    // closest target passage and the first answer's hit are shown.
    expect(
      screen.getByText(/frasa persis tidak ditemukan di sasaran · prioritas 1/),
    ).toBeTruthy();
    expect(screen.getByText(/Potongan sasaran yang paling dekat/)).toBeTruthy();
    expect(screen.getByText(/Dokter Gigi Spesialis Orthodontist/)).toBeTruthy();
    expect(screen.getByText("Pencarian pada jawaban pertama")).toBeTruthy();
    expect(
      screen.getByText(/Butir yang dikembalikan ke penyelidik \(1\)/),
    ).toBeTruthy();
    // The refusal shows where the text is, and that it is an image's alt text.
    expect(screen.getByText(/ditolak kode · bukan prioritas/)).toBeTruthy();
    expect(
      screen.getByText(
        /H-1 \(halaman situs nirmala.test, teks alternatif gambar\)/,
      ),
    ).toBeTruthy();
    // The unsure one is out of the priorities, with its reason.
    expect(
      screen.getByText(/belum dapat dipastikan · bukan prioritas/),
    ).toBeTruthy();
    expect(
      screen.getByText(/Dikeluarkan dari prioritas: keadaan sekarang/),
    ).toBeTruthy();
    expect(screen.getByText(/H-19 .* gagal diambil/)).toBeTruthy();
  });
});

// Spec 032 PR E5a: what each real model call recorded, and the tries that
// gave no saved answer.
describe("review card (Spec 032 PR E5a)", () => {
  it("lists the writer and reader calls with model, tokens and cost, and the failed tries with their reason", async () => {
    const callCard = {
      ...card(0),
      reason: "report_done",
      report: {
        title: "Laporan",
        firstSection: "## Cerita",
        markdown: "# Laporan",
        overview: null,
      },
      checks: {
        passed: true,
        problems: [],
        fixes: [],
        notes: [],
        dropped: [],
        undone: [],
        accepted: [],
        saran: [],
        lembar: null,
        naskah: null,
        pembaca: null,
        peringatan: null,
        panggilanModel: [
          {
            langkah: "naskah",
            percobaan: 1,
            masuk: 13000,
            keluar: 9000,
            ms: 41000,
            costUsd: 0.012,
            model: "penulis-uji",
            tokenMasuk: 4100,
            tokenKeluar: 3000,
          },
        ],
        gagalModel: [
          {
            tahap: "L1",
            langkah: "bagian-1",
            percobaan: 1,
            alasan: "terpotong pada batas keluaran",
            terpotong: true,
            belumTerkirim: false,
            model: "penyelidik-uji",
            ms: 230000,
            costUsd: 0.4,
          },
        ],
      },
      pdf: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ card: callCard }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    render(<ReviewCardView orderNumber="NV-TEST01" />);
    fireEvent.change(screen.getByLabelText("Kode uji"), {
      target: { value: "kode-uji" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buka kartu" }));
    fireEvent.click(
      await screen.findByText(/Panggilan penulis dan pembaca \(1\)/),
    );
    expect(
      screen.getByText(
        /naskah \(percobaan 1\): .*token 4\.100 masuk \/ 3\.000 keluar, 41 detik \(17% dari batas 240 detik\), penulis-uji, USD 0\.0120/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /L1 bagian-1 \(percobaan 1\):.*terpotong pada batas keluaran.*penyelidik-uji, USD 0\.4000/,
      ),
    ).toBeTruthy();
  });
});

// Spec 032 PR E5b: time against AC-07's target, estimated costs, and never
// the raw answer.
describe("review card (Spec 032 PR E5b)", () => {
  const RAW = "JAWABAN-MENTAH-MODEL";
  async function openWith(extra: Record<string, unknown>) {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ card: { ...card(0), ...extra } }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    const view = render(<ReviewCardView orderNumber="NV-TEST01" />);
    fireEvent.change(screen.getByLabelText("Kode uji"), {
      target: { value: "kode-uji" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buka kartu" }));
    await screen.findByText("Bentuk nama klinik");
    return view;
  }
  const tries = [
    {
      tahap: "L1",
      langkah: "bagian-2",
      percobaan: 1,
      alasan: "Panggilan berhenti pada batas waktu sesudah 240 detik.",
      terpotong: false,
      belumTerkirim: false,
      waktuHabis: true,
      taksiran: true,
      lewatTarget: true,
      model: "penyelidik-uji",
      ms: 240000,
      costUsd: 0.6,
      // A raw answer that leaked into the data must still never show.
      mentah: RAW,
    },
    {
      tahap: "L1",
      langkah: "rencana",
      percobaan: 1,
      alasan: "proses berhenti sebelum jawaban tersimpan",
      terpotong: false,
      belumTerkirim: false,
      terputus: true,
      taksiran: true,
      ms: 0,
      costUsd: 0.24,
    },
  ];

  it("shows a waiting order's failed tries with time against the 240-second limit, the AC-07 flag and the estimated cost, never the raw answer", async () => {
    const view = await openWith({
      reason: "model_timeout",
      percobaanGagal: tries,
    });
    expect(
      screen.getByText(
        "Panggilan model berhenti pada batas waktu. Pesanan berhenti dan tidak mengirim ulang apa pun sendiri. Lanjutkan mengirim permintaan yang sama satu kali lagi, dan biayanya dihitung lagi. Bila berhenti lagi, pesanan menunggu lagi.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /L1 bagian-2 \(percobaan 1\): berhenti pada batas waktu, tidak dikirim ulang tanpa Lanjutkan, .*240 detik \(100% dari batas 240 detik\), melewati 80% batas waktu \(AC-07\), penyelidik-uji, taksiran USD 0\.6000 \(cadangan ditahan/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /L1 rencana \(percobaan 1\): proses berhenti sebelum jawaban tersimpan, 0 detik .*taksiran USD 0\.2400/,
      ),
    ).toBeTruthy();
    expect(view.container.textContent).not.toContain(RAW);
    expect(view.container.innerHTML).not.toContain(RAW);
  });

  it("says exactly what Lanjutkan does after a cut answer: one more try at the largest allowance, a cut part only by its halves (PR E5c, Fable PR #269 note 1)", async () => {
    await openWith({ reason: "model_cut", percobaanGagal: tries });
    const text = screen.getByText(/^Jawaban model terpotong/).textContent!;
    expect(text).toContain(
      "Lanjutkan mengirim permintaan yang terpotong itu satu kali lagi",
    );
    expect(text).toContain(
      "Bagian temuan L1 yang pernah terpotong tidak dikirim utuh lagi",
    );
    expect(text).not.toContain(
      "tidak dicoba lagi dengan batas yang lebih besar",
    );
  });

  it("an L3 cut says what Lanjutkan sends next on the ladder: dicoba ulang dengan jatah 20.000 token, never an allowance already tried", async () => {
    await openWith({
      reason: "model_cut",
      percobaanGagal: tries,
      l3Lanjut: { langkah: "naskah", jatah: 20_000 },
    });
    const text = screen.getByText(/^Naskah L3 terpotong/).textContent!;
    expect(text).toContain("naskah dicoba ulang dengan jatah 20.000 token");
    expect(text).toContain("Jatah yang sudah dicoba tidak dipakai lagi");
    expect(text).toContain("sampai 40.000 token");
    expect(text).not.toContain("batas keluaran terbesar yang sudah diizinkan");
  });

  it("an L3 rewrite timed out names the next step too; a ladder used up says Lanjutkan sends nothing more", async () => {
    const view = await openWith({
      reason: "model_timeout",
      percobaanGagal: tries,
      l3Lanjut: { langkah: "naskah-ulang", jatah: 30_000 },
    });
    expect(
      screen.getByText(/^Tulis ulang naskah L3 berhenti pada batas waktu/)
        .textContent,
    ).toContain("dicoba ulang dengan jatah 30.000 token");
    view.unmount();
    await openWith({
      reason: "model_cut",
      percobaanGagal: tries,
      l3Lanjut: { langkah: "naskah", jatah: null },
    });
    const text = screen.getByText(/^Naskah L3 terpotong/).textContent!;
    expect(text).toContain("Lanjutkan tidak mengirim apa pun lagi");
    expect(text).toContain("Pilih Ke bengkel");
    expect(text).not.toContain("dicoba ulang dengan jatah");
  });

  it("flags a saved call past 192 seconds in the report's call list, and never shows a raw answer there either", async () => {
    const view = await openWith({
      reason: "report_done",
      report: {
        title: "Laporan",
        firstSection: "## Cerita",
        markdown: "# Laporan",
        overview: null,
      },
      checks: {
        passed: true,
        problems: [],
        fixes: [],
        notes: [],
        dropped: [],
        undone: [],
        accepted: [],
        saran: [],
        lembar: null,
        naskah: null,
        pembaca: null,
        peringatan: null,
        panggilanModel: [
          {
            langkah: "pembaca",
            percobaan: 1,
            masuk: 51000,
            keluar: 9000,
            ms: 200000,
            costUsd: 0.5,
            model: "pembaca-uji",
            tokenMasuk: 17000,
            tokenKeluar: 12000,
            lewatTarget: true,
          },
        ],
        gagalModel: tries,
      },
      pdf: null,
    });
    fireEvent.click(
      await screen.findByText(/Panggilan penulis dan pembaca \(1\)/),
    );
    expect(
      screen.getByText(
        /pembaca \(percobaan 1\): .*200 detik \(83% dari batas 240 detik\), melewati 80% batas waktu \(AC-07\), pembaca-uji/,
      ),
    ).toBeTruthy();
    expect(view.container.innerHTML).not.toContain(RAW);
  });
});
