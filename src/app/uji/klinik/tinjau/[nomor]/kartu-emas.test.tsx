// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EMAS_CAP_REASONS } from "@/lib/clinic-report/release";
import ReviewCardView from "./ReviewCardView";

// Gold recipe port, PR 6b-2: the review card of a gold recipe ("emas")
// order, kept minimal. It says why the order waits (every `emas_*` reason in
// plain Indonesian, and the text its step saved), offers the approval of a
// new build with a plain warning, and never offers a way to send the report.
// The founder is not a programmer (fix round 1 of #292): the card says
// "versi mesin" for a build and "langkah berbayar" for a paid model call.
// The server is a fetch stub.

const KODE = [
  "emas_tanpa_build",
  "emas_build_beda",
  "emas_tak_pasti",
  "emas_bukti_terpotong",
  "case_changed",
  "emas_tanpa_bentuk_nama",
  "emas_aturan_hitung",
  "emas_tanpa_lampiran",
  "emas_kasus",
  "emas_sidik_beda",
  "emas_bahan_beda",
  "emas_gagal_teknis",
  "emas_batas",
  "emas_lewat_plafon",
  "emas_terlalu_panjang",
  "emas_laporan_campur",
  "emas_laporan_beda",
  "order_refused",
  "report_held",
  "emas_salah_jalur",
  // The data steps' and the classifier's, which a gold recipe order can
  // wait on too (review 292-N8).
  "name_forms_failed",
  "questions_invalid",
  "brands_invalid",
  "clinic_step_failed",
] as const;

/** Words of the builder's that the founder's card never uses. */
const KATA_TEKNIS = /\bbuild\b|commit|panggilan|plafon|Yasir/i;

const A = "a".repeat(40);
const B = "b".repeat(40);

function card(over: Record<string, unknown> = {}) {
  return {
    orderNumber: "NV-EMAS01",
    clinic: "Nirmala Dental",
    area: "Depok",
    recipe: "emas",
    emas: { tunggu: null, laporan: null },
    state: "reporting",
    releaseStatus: "awaiting",
    reason: "emas_gagal_teknis",
    since: "2026-12-12T03:00:00.000Z",
    failureCode: null,
    synthetic: false,
    costUsd: 3.21,
    limitUsd: 10,
    extraUsd: 0,
    heldStage: null,
    version: null,
    canSend: false,
    released: false,
    report: null,
    nameForms: null,
    checks: null,
    percobaanGagal: [],
    l3Lanjut: null,
    pdf: null,
    ...over,
  };
}

/** Opens the card; `next` answers each later request with its body. */
async function open(
  first: Record<string, unknown>,
  next: Array<{ result: string; card: Record<string, unknown> }> = [],
) {
  const sent: Array<Record<string, unknown>> = [];
  const answers = [{ result: "shown", card: first }, ...next];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body));
      return new Response(
        JSON.stringify(answers[Math.min(sent.length - 1, answers.length - 1)]),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }),
  );
  render(<ReviewCardView orderNumber="NV-EMAS01" />);
  fireEvent.change(screen.getByLabelText("Kode uji"), {
    target: { value: "kode-uji" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Buka kartu" }));
  await screen.findByText(/NV-EMAS01/);
  return sent;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the review card of a gold recipe order", () => {
  it.each(KODE)(
    "says in plain Indonesian why the order waits: %s",
    async (reason) => {
      await open(card({ reason }));
      const alasan = screen.getByText("Alasan").nextElementSibling!;
      // Never the bare code, and a whole sentence.
      expect(alasan.textContent).not.toContain(reason);
      expect(alasan.textContent!.trim()).toMatch(/^[A-Z].{30,}\.$/);
      // No dash as punctuation, no colon inside the sentence (VOICE.md).
      expect(alasan.textContent).not.toMatch(/[—–:]/);
      // In the founder's words.
      expect(alasan.textContent).not.toMatch(KATA_TEKNIS);
    },
  );

  it("a failed call's text stays true after a Lanjutkan and another failure", async () => {
    await open(card({ reason: "emas_gagal_teknis" }));
    const alasan = screen.getByText("Alasan").nextElementSibling!;
    expect(alasan).toHaveTextContent(
      "Satu langkah berbayar gagal karena gangguan teknis, juga sesudah dicoba ulang. Lanjutkan menjalankan langkah itu satu kali lagi, dan biayanya dihitung lagi.",
    );
    // No count of failures: it would be wrong at the second wait.
    expect(alasan.textContent).not.toMatch(/dua kali|tiga kali|\d kali/);
  });

  it("the name classifier's wait: two tries then one per Lanjutkan for a gold recipe order; a fakta order keeps its own text", async () => {
    await open(card({ reason: "name_forms_failed" }));
    const emas = screen.getByText("Alasan").nextElementSibling!;
    expect(emas).toHaveTextContent(
      "Penggolongan bentuk nama klinik gagal karena gangguan teknis, juga sesudah dicoba ulang. Lanjutkan mencobanya satu kali lagi, dan biayanya dihitung lagi.",
    );
    expect(emas.textContent).not.toContain("tiga kali");
    cleanup();
    await open(
      card({ recipe: "fakta", emas: null, reason: "name_forms_failed" }),
    );
    expect(screen.getByText("Alasan").nextElementSibling).toHaveTextContent(
      "Penggolongan bentuk nama klinik gagal tiga kali.",
    );
  });

  it.each([
    [
      "questions_invalid",
      "Daftar pertanyaan audit tidak lolos pemeriksaan sesudah dua kali disusun, jadi pesanan berhenti.",
    ],
    [
      "brands_invalid",
      "Daftar nama klinik lain di jawaban AI tidak lolos pemeriksaan sesudah dua kali disusun, jadi pesanan berhenti.",
    ],
  ])(
    "%s reads as a sentence, on a gold recipe card and on a fakta card",
    async (reason, text) => {
      for (const over of [{}, { recipe: "fakta", emas: null }]) {
        await open(card({ reason, state: "running", ...over }));
        expect(screen.getByText("Alasan").nextElementSibling).toHaveTextContent(
          text,
        );
        cleanup();
      }
    },
  );

  it("shows the text the step saved with the wait", async () => {
    await open(
      card({
        emas: {
          tunggu: {
            at: "2026-12-12T03:00:00.000Z",
            code: "emas_gagal_teknis",
            alasan:
              "temuan-1: gangguan teknis 2 kali (TimeoutError: waktu habis)",
            langkah: "temuan-1",
            build: null,
          },
          laporan: null,
        },
      }),
    );
    expect(
      screen.getByText("Catatan mesin").nextElementSibling,
    ).toHaveTextContent(
      "temuan-1: gangguan teknis 2 kali (TimeoutError: waktu habis)",
    );
    expect(screen.getByText("Belum ada laporan.")).toBeInTheDocument();
    // Lanjutkan is offered; Kirim is not.
    expect(screen.getByRole("button", { name: "Lanjutkan" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Kirim" })).toBeDisabled();
    expect(screen.queryByText("Versi mesin baru")).toBeNull();
  });

  it("a wait at a budget gate shows the gate's numbers, as its step saved them", async () => {
    const alasan =
      "Sisa batas biaya pesanan ini USD 6.12. Menyusun laporan butuh USD 7.67, yaitu penggolongan bentuk nama, satu kali jalan normal, dan satu kali ulang. Karena itu, tidak ada langkah berbayar resep yang dijalankan.";
    await open(
      card({
        reason: "budget_short",
        state: "running",
        costUsd: 3.88,
        emas: {
          tunggu: {
            at: "x",
            code: "budget_short",
            alasan,
            langkah: null,
            build: null,
          },
          laporan: null,
        },
      }),
    );
    expect(
      screen.getByText("Catatan mesin").nextElementSibling,
    ).toHaveTextContent(alasan);
    // Amounts on the card all read alike: USD with two decimals.
    expect(screen.getByText(/dari batas USD 10.00/)).toHaveTextContent(
      "USD 3.88 dari batas USD 10.00",
    );
    expect(screen.getByRole("button", { name: "Lanjutkan" })).toBeDisabled();
  });

  it.each([...EMAS_CAP_REASONS])(
    "at the USD 10 cap (%s): says Lanjutkan does not raise it, and does not offer Lanjutkan",
    async (reason) => {
      await open(card({ reason, costUsd: 9.4 }));
      expect(screen.getByText("Alasan").nextElementSibling).toHaveTextContent(
        // PR 6b-3: at a budget gate the card says more: the order cannot
        // finish, and the cap cannot be raised at all.
        reason === "budget_short"
          ? "Sisa batas biaya tidak cukup untuk menyusun laporan. Pesanan ini diperkirakan tidak bisa selesai di dalam batas USD 10. Yang tersisa adalah Ke bengkel atau Tutup."
          : /Lanjutkan tidak menaik/,
      );
      expect(screen.getByText(/dari batas USD 10.00/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Lanjutkan" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Ke bengkel" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Tutup" })).toBeEnabled();
    },
  );

  it("a fakta order at its limit still offers Lanjutkan", async () => {
    await open(card({ recipe: "fakta", emas: null, reason: "order_limit" }));
    expect(screen.getByRole("button", { name: "Lanjutkan" })).toBeEnabled();
    expect(screen.getByText("Alasan").nextElementSibling).not.toHaveTextContent(
      /resep emas/,
    );
  });

  it("a new build: both builds, a plain warning that every call is made and paid again, and an approval that names the build and the wait shown", async () => {
    const waiting = card({
      reason: "emas_build_beda",
      emas: {
        tunggu: {
          at: "2026-12-12T03:00:00.000Z",
          code: "emas_build_beda",
          alasan:
            "Pesanan ini diterima di versi mesin aaaaaaa, tetapi mesin sekarang berjalan di versi bbbbbbb. Pesanan hanya berlanjut di versi asalnya, atau di versi baru yang Anda setujui.",
          langkah: null,
          build: { asal: A, berjalan: B },
        },
        laporan: null,
      },
    });
    const sent = await open(waiting, [
      {
        result: "build_approved",
        card: card({ releaseStatus: null, reason: null, since: null }),
      },
    ]);
    expect(screen.getByText("Alasan").nextElementSibling).toHaveTextContent(
      "Mesin diperbarui sesudah pesanan ini diterima. Pesanan hanya berlanjut di versi mesin asalnya, atau di versi baru yang Anda setujui.",
    );
    const box = screen.getByText("Versi mesin baru").parentElement!;
    expect(box).toHaveTextContent("diterima di versi mesin aaaaaaa.");
    expect(box).toHaveTextContent("berjalan di versi bbbbbbb.");
    // The warning keeps its meaning: every paid step is made and paid
    // again, saved answers are not used, and the USD 10 limit still holds.
    expect(box).toHaveTextContent(
      "Kalau Anda menyetujui versi baru, semua langkah berbayar dijalankan lagi dari awal dan dibayar lagi. Jawaban yang sudah tersimpan tidak dipakai. Batas USD 10 tetap berlaku, jadi pesanan bisa berhenti lagi di batas itu.",
    );
    // Nothing on the whole card says "build" or "panggilan model".
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
    fireEvent.click(
      screen.getByRole("button", { name: "Setujui versi baru dan lanjutkan" }),
    );
    expect(
      await screen.findByText(
        "Versi mesin baru disetujui. Pesanan berjalan lagi, dan semua langkah berbayar dijalankan lagi dari awal.",
      ),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
    expect(sent.at(-1)).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "setujui_build",
      build: B,
      since: "2026-12-12T03:00:00.000Z",
    });
    // Once approved, the approval is no longer offered.
    expect(screen.queryByText("Versi mesin baru")).toBeNull();
  });

  it.each([
    [
      "build_changed",
      "Versi mesin yang berjalan sudah berubah sejak kartu ini dibuka, jadi tidak ada yang disetujui. Tekan Lanjutkan agar mesin memeriksa versi yang sekarang.",
    ],
    ["not_waiting", /tidak sedang menunggu Anda/],
  ])("a stale approval says so: %s", async (result, text) => {
    const waiting = card({
      reason: "emas_build_beda",
      emas: {
        tunggu: {
          at: "x",
          code: "emas_build_beda",
          alasan: "x",
          langkah: null,
          build: { asal: A, berjalan: B },
        },
        laporan: null,
      },
    });
    await open(waiting, [{ result, card: waiting }]);
    fireEvent.click(
      screen.getByRole("button", { name: "Setujui versi baru dan lanjutkan" }),
    );
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  // PR 6b-3 (292b-N1): an approval the order cannot pay for.
  const menungguVersi = (setujuVersi: Record<string, unknown> | null) =>
    card({
      reason: "emas_build_beda",
      costUsd: 4.12,
      emas: {
        tunggu: {
          at: "2026-12-12T03:00:00.000Z",
          code: "emas_build_beda",
          alasan: "x",
          langkah: null,
          build: { asal: A, berjalan: B },
        },
        laporan: null,
        setujuVersi,
      },
    });

  it("a new build the order cannot pay for: both amounts and the reason before any click, the approval closed, and what is left to do", async () => {
    const waiting = menungguVersi({
      needUsd: 7.795224,
      roomUsd: 5.8812,
      cukup: false,
      dariBahan: true,
    });
    const sent = await open(waiting, [
      { result: "build_kurang", card: waiting },
    ]);
    const box = screen.getByText("Versi mesin baru").parentElement!;
    // The need is rounded up and what is left rounded down.
    expect(box).toHaveTextContent(
      "Menjalankan semuanya lagi butuh kira-kira USD 7.80, dihitung dari bahan pesanan ini. Sisa batas biaya pesanan ini USD 5.88.",
    );
    expect(box).toHaveTextContent(
      "Sisa itu tidak cukup, jadi versi baru tidak bisa disetujui untuk pesanan ini. Kalau disetujui, pesanan akan berhenti untuk seterusnya sebelum ada laporan. Pesanan ini hanya bisa berlanjut di versi mesin asalnya. Kembalikan mesin ke versi aaaaaaa, lalu tekan Lanjutkan. Kalau itu tidak mungkin, pilih Ke bengkel atau Tutup.",
    );
    expect(
      screen.getByRole("button", { name: "Setujui versi baru dan lanjutkan" }),
    ).toBeDisabled();
    // The other ways stay open.
    for (const nama of ["Lanjutkan", "Ke bengkel", "Tutup"])
      expect(screen.getByRole("button", { name: nama })).toBeEnabled();
    expect(sent).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  it("a new build with enough left: both amounts, and the approval open; a refusal by the server says so in plain words", async () => {
    const waiting = menungguVersi({
      needUsd: 7.54,
      roomUsd: 8.8,
      cukup: true,
      dariBahan: false,
    });
    // The room shrank between the card and the click: the server refuses.
    await open(waiting, [{ result: "build_kurang", card: waiting }]);
    const box = screen.getByText("Versi mesin baru").parentElement!;
    expect(box).toHaveTextContent(
      "Menjalankan semuanya lagi butuh USD 7.54. Sisa batas biaya pesanan ini USD 8.80.",
    );
    expect(box).not.toHaveTextContent("Sisa itu tidak cukup");
    fireEvent.click(
      screen.getByRole("button", { name: "Setujui versi baru dan lanjutkan" }),
    );
    expect(
      await screen.findByText(
        "Versi baru tidak disetujui, dan pesanan tetap menunggu seperti sebelumnya. Sisa batas biaya pesanan ini tidak cukup untuk menjalankan semua langkah berbayar lagi dari awal. Kedua angkanya ada di kotak Versi mesin baru.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Versi mesin baru")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  // Review 294b-N1.
  it("a new build whose cost estimate cannot be read: said so in plain words, no amounts, the approval closed, and Tutup still sent", async () => {
    const waiting = {
      ...menungguVersi(null),
    };
    (waiting.emas as Record<string, unknown>).setujuVersiTakTerbaca = true;
    const sent = await open(waiting, [
      {
        result: "closed",
        card: card({ state: "failed", releaseStatus: null }),
      },
    ]);
    const box = screen.getByText("Versi mesin baru").parentElement!;
    expect(box).toHaveTextContent(
      "Perkiraan biaya untuk versi baru belum bisa dibaca saat ini, jadi versi baru belum bisa disetujui. Coba buka kartu ini lagi nanti.",
    );
    expect(box).not.toHaveTextContent("Menjalankan semuanya lagi butuh");
    expect(
      screen.getByRole("button", { name: "Setujui versi baru dan lanjutkan" }),
    ).toBeDisabled();
    for (const nama of ["Lanjutkan", "Ke bengkel", "Tutup"])
      expect(screen.getByRole("button", { name: nama })).toBeEnabled();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ action: "tutup" }));
  });

  it("no approval is offered for a wait on anything else, nor without the builds", async () => {
    await open(
      card({
        reason: "emas_build_beda",
        emas: { tunggu: null, laporan: null },
      }),
    );
    expect(screen.queryByText("Versi mesin baru")).toBeNull();
  });

  it("report records that do not belong together: said so, and nothing to read", async () => {
    await open(
      card({
        reason: "emas_laporan_beda",
        emas: {
          tunggu: null,
          laporan: {
            judul: "Nirmala Dental jarang disebut ChatGPT di Depok",
            status: "SIAP DIBACA",
          },
          baca: null,
          tidakCocok: "catatan laporan dari versi mesin yang berbeda: a, b",
          langkah: [],
          biaya: BIAYA,
        },
      }),
    );
    expect(
      screen.getByText(/tidak cocok satu sama lain .* tidak bisa dibaca/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Baca / })).toBeNull();
    expect(screen.queryByText("Belum ada laporan.")).toBeNull();
  });
});

// Gold recipe port, PR 7a: a finished report on the card, for reading.

const VERSI = "7b0a4ddea3e4".padEnd(64, "0");
const BIAYA = {
  ditagihUsd: 4.5635,
  ditahanUsd: 0.2569,
  resepUsd: 4.8204,
  lainUsd: 0,
  lainJumlah: 0,
};
const LANGKAH = [
  {
    langkah: "rencana",
    peran: "penyelidik",
    percobaan: 1,
    versiMesin: A,
    hasil: "selesai",
    ms: 107_300,
    lewat192: false,
    biayaUsd: 1.239,
    ditagih: true,
  },
  {
    langkah: "naskah-1",
    peran: "penulis",
    percobaan: 1,
    versiMesin: A,
    hasil: "selesai",
    ms: 201_000,
    lewat192: true,
    biayaUsd: 0.052,
    ditagih: false,
  },
];

/** What Kirim still needs when nothing was printed or judged. */
const KURANG = [
  "PDF laporan versi ini belum dicetak.",
  "PDF lampiran versi ini belum dicetak.",
  "Putusan Anda untuk versi ini belum ada.",
];

function selesai(
  baca: Record<string, unknown> = {},
  over = {},
  emasLain: Record<string, unknown> = {},
) {
  return card({
    reason: "report_done",
    emas: {
      tunggu: null,
      laporan: {
        judul: "Nirmala Dental jarang disebut ChatGPT di Depok",
        status: "SIAP DIBACA",
      },
      baca: {
        siap: true,
        status: "Siap dibaca",
        dilewati: [],
        alasan: [],
        peringatan: [],
        catatan: [],
        versi: VERSI,
        masalahVersi: [],
        versiMesin: A,
        pdf: { laporan: null, lampiran: null },
        lampiranUtuh: true,
        ...baca,
      },
      tidakCocok: null,
      langkah: LANGKAH,
      biaya: BIAYA,
      // PR 7b: no verdict yet, so the server sends no flags, and Kirim is
      // closed.
      putusan: null,
      kirim: { bisa: false, kurang: KURANG },
      ...emasLain,
    },
    ...over,
  });
}

const DOKUMEN = {
  laporan: {
    kind: "clinic-v2",
    version: VERSI,
    title: "Nirmala Dental jarang disebut ChatGPT di Depok",
    markdown:
      "# Nirmala Dental jarang disebut ChatGPT di Depok\n\nAudit 5 Desember 2026\n\n## Cara kerja audit ini\n\n- Kami bertanya 18 pertanyaan.\n\n## 1. Jawaban singkat\n\nIsi bagian satu.",
    overview: null,
    appendix: { sha256: "b".repeat(64) },
  },
  lampiran: {
    kind: "clinic-v2-lampiran",
    version: VERSI,
    title: "Nirmala Dental jarang disebut ChatGPT di Depok",
    markdown:
      "## Lampiran. Pertanyaan dan jawaban lengkap, per putaran\n\n**Pertanyaan:** klinik gigi bagus di Depok\n\nJawaban.",
  },
};

describe("a finished gold recipe report on the card", () => {
  it("shows the status, the version, both documents and the paid steps, in the founder's words; before the verdict Kirim is closed and no flag is shown", async () => {
    await open(selesai());
    expect(
      screen.getByText("Nirmala Dental jarang disebut ChatGPT di Depok"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Laporan ini siap dibaca.").className,
    ).not.toContain("text-destructive");
    expect(
      screen.getByText(
        /Versi laporan 7b0a4ddea3e4, dirakit oleh versi mesin aaaaaaa\./,
      ),
    ).toBeInTheDocument();
    for (const nama of [
      "Baca laporan",
      "Baca lampiran",
      "Unduh PDF laporan",
      "Unduh PDF lampiran",
      "Cetak dan periksa kedua PDF",
    ])
      expect(screen.getByRole("button", { name: nama })).toBeEnabled();
    expect(screen.getByText("PDF laporan belum dicetak.")).toBeInTheDocument();
    expect(screen.getByText("PDF lampiran belum dicetak.")).toBeInTheDocument();
    // PR 7b: the verdict is asked for, with both choices; Kirim says what
    // it still needs; and nothing of the fact checker's flags is shown.
    const putusan = document.querySelector("[data-putusan]")!;
    expect(putusan).toHaveTextContent("Putusan Anda untuk versi ini");
    expect(putusan).toHaveTextContent(
      "Belum ada putusan. Baca laporan dan lampirannya dulu, lalu pilih salah satu. Daftar perlu dilihat dari mesin baru tampil sesudah Anda memberi putusan.",
    );
    for (const nama of ["Layak kirim", "Belum"])
      expect(screen.getByRole("button", { name: nama })).toBeEnabled();
    const kirim = document.querySelector("[data-kirim]")!;
    expect(kirim).toHaveTextContent(
      "Laporan ini belum bisa dikirim. Yang masih kurang",
    );
    for (const k of KURANG) expect(kirim).toHaveTextContent(k);
    expect(screen.queryByText(/^Perlu dilihat/)).toBeNull();
    expect(screen.getByRole("button", { name: "Kirim" })).toBeDisabled();
    expect(screen.queryByText("Belum ada laporan.")).toBeNull();
    // The old card's own way of reading a report is a fakta card's.
    expect(screen.queryByText("Lihat laporan lengkap")).toBeNull();
    // The paid steps, with the ledger's amounts: billed or held.
    fireEvent.click(screen.getByText("Langkah berbayar (2)"));
    expect(
      await screen.findByText(
        "penyelidik · rencana (percobaan 1): selesai, 107,3 detik, USD 1.2390 ditagih",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "penulis · naskah-1 (percobaan 1): selesai, 201 detik, lebih dari 192 detik, USD 0.0520 ditahan (batas atas, penyedia tidak mengirim tagihan)",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Ditagih penyedia USD 4\.5635\. Ditahan di batas atas/),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  it("a held report: the reasons, still readable, and no PDF", async () => {
    await open(
      selesai(
        {
          siap: false,
          status: "Ditahan mesin",
          alasan: [
            "Bagian 7 tidak ada.",
            "Tabel merek buatan mesin tidak ada.",
          ],
          versi: null,
        },
        { reason: "report_held" },
      ),
    );
    expect(screen.getByText("Laporan ini ditahan mesin.")).toBeInTheDocument();
    expect(
      screen.getByText(/Mesin menahan laporan ini karena belum lengkap/),
    ).toBeInTheDocument();
    expect(screen.getByText("Bagian 7 tidak ada.")).toBeInTheDocument();
    expect(
      screen.getByText("Tabel merek buatan mesin tidak ada."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baca laporan" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Baca lampiran" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Unduh PDF/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Cetak dan periksa kedua PDF" }),
    ).toBeNull();
    expect(screen.getByText(/Versi laporan belum ada/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  // PR 6b-3 (the founder, 12 December 2026): an extra step skipped for the
  // USD 10 cap is said with the status, and such a report is not a result
  // of the clinic test.
  it("a step skipped for the cap: said with the status, with the counts nobody corrected, and that the report is not a result of the clinic test", async () => {
    await open(
      selesai({
        status: "Siap dibaca, tanpa koreksi lembar temuan",
        dilewati: ["tanpa koreksi lembar temuan"],
        lewatBiaya: [
          "Koreksi lembar temuan dilewati karena pengulangannya tidak muat lagi di batas USD 10. Mesin sudah menandai 3 hitungan di lembar temuan, dan hitungan itu tidak dikoreksi.",
        ],
        bukanHasilUji: true,
      }),
    );
    const status = screen.getByText(
      "Laporan ini siap dibaca, tanpa koreksi lembar temuan.",
    );
    expect(status.className).toContain("text-destructive");
    // Right after the status, before the warnings and the documents.
    const sesudah = status.nextElementSibling!;
    expect(sesudah.className).toContain("text-destructive");
    expect(sesudah).toHaveTextContent(
      "Koreksi lembar temuan dilewati karena pengulangannya tidak muat lagi di batas USD 10. Mesin sudah menandai 3 hitungan di lembar temuan, dan hitungan itu tidak dikoreksi.Karena itu, laporan ini tidak dihitung sebagai hasil uji klinik.",
    );
    expect(
      sesudah.compareDocumentPosition(
        screen.getByText("Dua dokumen, seperti yang dilihat klinik"),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  it("no step skipped for the cap: the card does not speak of the clinic test", async () => {
    await open(selesai());
    expect(
      screen.queryByText(/tidak dihitung sebagai hasil uji klinik/),
    ).toBeNull();
  });

  it("the warnings, what stops a version, and the proofs' results", async () => {
    await open(
      selesai({
        status: "Siap dibaca, tanpa penyunting dan tanpa koreksi lembar temuan",
        dilewati: ["tanpa penyunting", "tanpa koreksi lembar temuan"],
        peringatan: [
          "Penyunting tidak berjalan. Yang Anda baca adalah naskah penulis apa adanya.",
          "1 langkah berbayar berjalan lebih dari 192 detik, yaitu naskah-1 (percobaan 1). Batas waktunya 240 detik.",
        ],
        catatan: [
          'Baris "Audit 5 Desember 2026" di bawah judul dipasang mesin.',
        ],
        pdf: {
          laporan: {
            ok: true,
            problems: [],
            pages: 25,
            printedAt: "2026-12-12T03:10:00.000Z",
            catatan: [],
            gagalCetak: false,
          },
          lampiran: {
            ok: false,
            problems: ["PDF tidak bisa dibuka."],
            pages: 0,
            printedAt: "2026-12-12T03:11:00.000Z",
            catatan: [],
            gagalCetak: false,
          },
        },
      }),
    );
    // A skipped extra step is part of the status, and stands out.
    const status = screen.getByText(
      "Laporan ini siap dibaca, tanpa penyunting dan tanpa koreksi lembar temuan.",
    );
    expect(status.className).toContain("text-destructive");
    expect(screen.getByText("Perlu Anda ketahui")).toBeInTheDocument();
    expect(screen.getByText(/Penyunting tidak berjalan\./)).toBeInTheDocument();
    expect(
      screen.getByText(
        /^PDF laporan bisa dibuka di pembaca PDF, 25 halaman, dicetak /,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /^PDF lampiran tidak bisa dibuka di pembaca PDF \(dicetak .*\)\.$/,
      ),
    ).toBeInTheDocument();
    // One proof failed: the retry is offered.
    expect(
      screen.getByRole("button", { name: "Cetak dan periksa kedua PDF" }),
    ).toBeEnabled();
    fireEvent.click(screen.getByText("Catatan rakitan (1)"));
    expect(await screen.findByText(/dipasang mesin/)).toBeInTheDocument();
    cleanup();
    vi.unstubAllGlobals();
    await open(
      selesai({
        versi: null,
        masalahVersi: [
          "Isi laporan terlalu panjang untuk disimpan utuh sebagai satu versi.",
        ],
      }),
    );
    expect(
      screen.getByText("Laporan ini belum bisa disiapkan"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/terlalu panjang untuk disimpan utuh/),
    ).toBeInTheDocument();
    // With no version there is nothing to read or print.
    expect(screen.getByRole("button", { name: "Baca laporan" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Unduh PDF/ })).toBeNull();
  });

  it("both proofs passed: no retry is offered", async () => {
    const ok = {
      ok: true,
      problems: [],
      pages: 3,
      printedAt: "2026-12-12T03:10:00.000Z",
    };
    await open(selesai({ pdf: { laporan: ok, lampiran: ok } }));
    expect(
      screen.queryByRole("button", { name: "Cetak dan periksa kedua PDF" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Unduh PDF laporan" }),
    ).toBeEnabled();
  });

  it("Baca laporan opens the report as a clinic would see it, with the version the card shows; the way to the appendix is a button; Kembali ke kartu closes it", async () => {
    const done = selesai();
    const sent = await open(done, [
      { result: "dokumen", card: done, dokumen: DOKUMEN.laporan } as never,
      { result: "dokumen", card: done, dokumen: DOKUMEN.lampiran } as never,
      { result: "dokumen", card: done, dokumen: DOKUMEN.laporan } as never,
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Baca laporan" }));
    // The same component the clinic's page uses: the box as an aside.
    await waitFor(() =>
      expect(document.querySelector("aside[data-front-box]")).not.toBeNull(),
    );
    expect(sent.at(-1)).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "baca",
      dokumen: "laporan",
      version: VERSI,
    });
    expect(
      document.querySelector(
        '[data-pratinjau="laporan"] [data-clinic-doc="laporan"]',
      ),
    ).not.toBeNull();
    expect(
      screen.getByText(
        /Pratinjau untuk Anda\. NV-EMAS01 belum dikirim ke klinik\./,
      ),
    ).toBeInTheDocument();
    // No link anywhere: the preview has no customer address.
    expect(document.querySelector("a")).toBeNull();
    // To the appendix and back, by buttons.
    fireEvent.click(
      screen.getAllByRole("button", { name: "Buka lampiran" })[0],
    );
    await waitFor(() =>
      expect(document.querySelector("h5[data-question]")).not.toBeNull(),
    );
    expect(sent.at(-1)).toMatchObject({ action: "baca", dokumen: "lampiran" });
    fireEvent.click(
      screen.getAllByRole("button", { name: "Kembali ke laporan" })[0],
    );
    await waitFor(() =>
      expect(document.querySelector("aside[data-front-box]")).not.toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Kembali ke kartu" }));
    expect(document.querySelector("[data-pratinjau]")).toBeNull();
    expect(screen.getByRole("button", { name: "Baca laporan" })).toBeEnabled();
  });

  it("a document that cannot be read shows the reason on the card, not a preview", async () => {
    const done = selesai();
    await open(done, [{ result: "versi_berubah", card: done }]);
    fireEvent.click(screen.getByRole("button", { name: "Baca lampiran" }));
    expect(
      await screen.findByText(/Versi laporan berubah sejak kartu dibuka\./),
    ).toBeInTheDocument();
    expect(document.querySelector("[data-pratinjau]")).toBeNull();
  });

  it("Cetak dan periksa kedua PDF names the version; Unduh PDF saves the file and loads the card again", async () => {
    const done = selesai();
    const ok = {
      ok: true,
      problems: [],
      pages: 3,
      printedAt: "2026-12-12T03:10:00.000Z",
    };
    const lolos = selesai({ pdf: { laporan: ok, lampiran: ok } });
    const sent = await open(done, [{ result: "bukti_lolos", card: lolos }]);
    fireEvent.click(
      screen.getByRole("button", { name: "Cetak dan periksa kedua PDF" }),
    );
    expect(
      await screen.findByText(
        "Kedua PDF versi ini sudah dicetak dan bisa dibuka di pembaca PDF.",
      ),
    ).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "bukti",
      version: VERSI,
    });
    // The download: a PDF answer is saved under the server's file name.
    const dibuat = vi.fn(() => "blob:pdf");
    vi.stubGlobal("URL", { createObjectURL: dibuat, revokeObjectURL: vi.fn() });
    const diklik: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      diklik.push(this.download);
    });
    const unduhan: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        const body = JSON.parse(init.body) as Record<string, unknown>;
        unduhan.push(body);
        return body.action === "unduh"
          ? new Response("%PDF-1.7", {
              status: 200,
              headers: {
                "content-type": "application/pdf",
                "Content-Disposition":
                  "attachment; filename=\"Lampiran-Nuave.pdf\"; filename*=UTF-8''Lampiran-Nuave-Nirmala-Dental.pdf",
              },
            })
          : new Response(JSON.stringify({ result: "shown", card: lolos }), {
              status: 200,
              headers: { "content-type": "application/json" },
            });
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Unduh PDF lampiran" }));
    await waitFor(() =>
      expect(diklik).toEqual(["Lampiran-Nuave-Nirmala-Dental.pdf"]),
    );
    expect(unduhan[0]).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "unduh",
      dokumen: "lampiran",
      version: VERSI,
    });
    await waitFor(() =>
      expect(unduhan.at(-1)).toMatchObject({ action: "view" }),
    );
    vi.restoreAllMocks();
  });

  it("a download that is refused says why in plain words, and saves no file", async () => {
    const done = selesai();
    await open(done, [
      { result: "unduh_tidak_terbuka", card: done },
      { result: "cetak_batas", card: done },
    ]);
    const diklik = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Unduh PDF laporan" }));
    expect(
      await screen.findByText(
        "PDF yang baru dicetak tidak bisa dibuka, jadi berkasnya tidak diberikan. Bukti cetak versi ini tidak berubah.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Unduh PDF lampiran" }));
    expect(
      await screen.findByText(
        "Batas 20 cetakan PDF per hari untuk pesanan ini sudah tercapai, jadi tidak ada yang dicetak. Coba lagi besok sesudah pukul 07.00 WIB.",
      ),
    ).toBeInTheDocument();
    expect(diklik).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("a synthetic order's steps say that nothing was charged", async () => {
    await open(
      selesai(
        {},
        {
          synthetic: true,
          emas: {
            ...(selesai().emas as object),
            langkah: LANGKAH.map((l) => ({
              ...l,
              biayaUsd: null,
              ditagih: null,
            })),
            biaya: { ...BIAYA, ditagihUsd: 0, ditahanUsd: 0, resepUsd: 0 },
          },
        },
      ),
    );
    fireEvent.click(screen.getByText("Langkah berbayar (2)"));
    expect(
      await screen.findByText(
        /Pesanan sintetis tidak memakai layanan berbayar/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "penyelidik · rencana (percobaan 1): selesai, 107,3 detik, tanpa catatan biaya",
      ),
    ).toBeInTheDocument();
  });

  it("steps of two engine versions say which made each", async () => {
    await open(
      selesai(
        {},
        {
          emas: {
            ...(selesai().emas as object),
            langkah: [LANGKAH[0], { ...LANGKAH[1], versiMesin: B }],
          },
        },
      ),
    );
    fireEvent.click(screen.getByText("Langkah berbayar (2)"));
    expect(
      await screen.findByText(/USD 1\.2390 ditagih, versi mesin aaaaaaa$/),
    ).toBeInTheDocument();
    expect(screen.getByText(/versi mesin bbbbbbb$/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  it("the result of a refused Kirim says where to look", async () => {
    const done = selesai();
    await open(done, [{ result: "kirim_belum", card: done }]);
    // Kirim is disabled; the refusal's own words are the server's answer
    // to a direct request, shown when a card relays it.
    fireEvent.click(screen.getByRole("button", { name: "Lanjutkan" }));
    expect(
      await screen.findByText(
        "Laporan ini belum bisa dikirim, jadi tidak ada yang dikirim. Yang masih kurang ada di bagian Kirim pada kartu ini.",
      ),
    ).toBeInTheDocument();
  });
});

// Gold recipe port, PR 7b: the verdict, the flags after it, and Kirim.

const LOLOS = {
  ok: true,
  problems: [],
  pages: 3,
  printedAt: "2026-12-12T03:10:00.000Z",
};
const LAYAK = {
  sekarang: {
    putusan: "layak",
    catatan: "Sudah saya baca dua kali.",
    at: "2026-12-12T04:00:00.000Z",
  },
  pertama: null,
};
const DAFTAR = {
  dipotong: false,
  jumlah: { tanda: 3, takTercek: 1, ketiadaanTakTercek: 0 },
  tampil: 3,
  diperiksa:
    'Diperiksa: 120 kalimat; 30 hitungan "x dari y" (27 cocok, 2 lewat catatan sumber); 9 kutipan (8 cocok); 6 harga, jam, rating, atau jumlah ulasan (6 cocok); 3 klaim ketiadaan; 4 alamat situs (4 cocok).',
  kelompok: [
    {
      judul: "Hitungan berbeda dari buku fakta",
      tanda: [
        {
          baris: 12,
          kalimat: "Nirmala disebut di 5 dari 18 pertanyaan.",
          alasan: "buku fakta mencatat 4 dari 18",
        },
        { baris: 51, kalimat: "Kalimat kedua.", alasan: "berbeda" },
      ],
    },
    {
      judul: "Kutipan tidak ditemukan di bukti",
      tanda: [
        { baris: 40, kalimat: "Kutipan itu.", alasan: "tidak ada di bukti" },
      ],
    },
  ],
  takTercek: [
    { baris: 70, kalimat: "Kalimat berangka.", alasan: "tanpa ukuran" },
  ],
  ketiadaanTakTercek: [],
};

describe("the verdict, the flags after it, and Kirim", () => {
  it("Layak kirim and Belum send the verdict for the version shown, with the note; the answer's card shows the verdict and, only now, the flags", async () => {
    const done = selesai();
    const diputus = selesai({}, {}, { putusan: LAYAK, perluDilihat: DAFTAR });
    const sent = await open(done, [
      { result: "putusan_dicatat", card: diputus },
    ]);
    expect(screen.queryByText(/^Perlu dilihat/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Catatan (boleh kosong)"), {
      target: { value: "Sudah saya baca dua kali." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Layak kirim" }));
    expect(
      await screen.findByText("Putusan Anda dicatat."),
    ).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "putusan",
      version: VERSI,
      putusan: "layak",
      catatan: "Sudah saya baca dua kali.",
    });
    const kotak = document.querySelector("[data-putusan]")!;
    expect(kotak).toHaveTextContent(
      /Putusan Anda sekarang "layak kirim", dicatat 12 Des 2026/,
    );
    expect(kotak).toHaveTextContent(
      'Catatan Anda waktu itu berbunyi "Sudah saya baca dua kali.".',
    );
    expect(kotak).toHaveTextContent(
      "Anda bisa mengubah putusan sampai laporan dikirim. Putusan pertama tetap tercatat.",
    );
    expect(kotak).not.toHaveTextContent("Putusan pertama Anda");
    // The flags, as a list to look at.
    const daftar = screen.getByText("Perlu dilihat (3 tanda)").parentElement!;
    expect(daftar).toHaveTextContent(
      "Daftar ini dibuat mesin sesudah laporan selesai. Tidak ada yang diubah di laporan, dan daftar ini tidak menahan laporan. Tanda berarti perlu dilihat, belum tentu salah.",
    );
    expect(daftar).toHaveTextContent(
      "Daftar ini tidak memeriksa tafsir, sebab-akibat, dan generalisasi. Daftar ini juga tidak memeriksa fakta benar di cerita yang salah, aturan hitung buku fakta sendiri, dan saran yang sudah dikerjakan klinik di tempat yang tidak dibaca mesin.",
    );
    expect(daftar).toHaveTextContent("Diperiksa: 120 kalimat;");
    expect(daftar).toHaveTextContent(
      "Kalimat berangka yang tidak bisa dicek otomatis ada 1, dan klaim ketiadaan yang tidak bisa dicek otomatis ada 0. Keduanya bukan tanda salah.",
    );
    expect(daftar).toHaveTextContent("Hitungan berbeda dari buku fakta (2)");
    expect(daftar).toHaveTextContent(
      "Baris 12. buku fakta mencatat 4 dari 18Nirmala disebut di 5 dari 18 pertanyaan.",
    );
    expect(daftar).toHaveTextContent("Kutipan tidak ditemukan di bukti (1)");
    expect(daftar).toHaveTextContent(
      "Kalimat berangka yang tidak bisa dicek otomatis (1)",
    );
    expect(daftar).not.toHaveTextContent("terpotong");
    expect(daftar).not.toHaveTextContent("Tidak ada tanda.");
    // "Belum" is sent the same way.
    fireEvent.click(screen.getByRole("button", { name: "Belum" }));
    await waitFor(() =>
      expect(sent.at(-1)).toMatchObject({
        action: "putusan",
        version: VERSI,
        putusan: "belum",
      }),
    );
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  it('a changed verdict shows the current one and the first; "belum" stands out', async () => {
    await open(
      selesai(
        {},
        {},
        {
          putusan: {
            sekarang: {
              putusan: "belum",
              catatan: null,
              at: "2026-12-12T05:00:00.000Z",
            },
            pertama: LAYAK.sekarang,
          },
          perluDilihat: {
            ...DAFTAR,
            jumlah: { ...DAFTAR.jumlah, tanda: 0 },
            tampil: 0,
            kelompok: [],
          },
          kirim: {
            bisa: false,
            kurang: ['Putusan Anda untuk versi ini masih "belum".'],
          },
        },
      ),
    );
    const sekarang = screen.getByText(/Putusan Anda sekarang "belum", dicatat/);
    expect(sekarang.parentElement!.className).toContain("text-destructive");
    expect(
      screen.getByText(/Putusan pertama Anda "layak kirim", dicatat/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Putusan Anda untuk versi ini masih "belum".'),
    ).toBeInTheDocument();
    const daftar = screen.getByText("Perlu dilihat (0 tanda)").parentElement!;
    expect(daftar).toHaveTextContent("Tidak ada tanda.");
    expect(screen.getByRole("button", { name: "Kirim" })).toBeDisabled();
  });

  it("flags saved cut say so with both counts; a list that cannot be read says so", async () => {
    const potong = {
      ...DAFTAR,
      dipotong: true,
      jumlah: { tanda: 4000, takTercek: 12, ketiadaanTakTercek: 3 },
      tampil: 3,
      takTercek: [],
    };
    const tidakTerbaca = selesai(
      {},
      {},
      { putusan: LAYAK, perluDilihat: null },
    );
    await open(selesai({}, {}, { putusan: LAYAK, perluDilihat: potong }), [
      { result: "shown", card: tidakTerbaca },
    ]);
    const daftar = screen.getByText(
      "Perlu dilihat (4000 tanda)",
    ).parentElement!;
    expect(daftar).toHaveTextContent(
      "Daftar ini tersimpan terpotong karena terlalu panjang. Yang tampil 3 dari 4000 tanda. Kalimat yang tidak bisa dicek otomatis tidak ikut tersimpan.",
    );
    expect(daftar).toHaveTextContent(
      "Kalimat berangka yang tidak bisa dicek otomatis ada 12, dan klaim ketiadaan yang tidak bisa dicek otomatis ada 3.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Lanjutkan" }));
    expect(
      await screen.findByText(
        "Daftar perlu dilihat tidak bisa dibaca dari catatan pesanan ini.",
      ),
    ).toBeInTheDocument();
  });

  it("with all three met Kirim is open and names the version shown; the answer says it was sent", async () => {
    const siap = selesai(
      { pdf: { laporan: LOLOS, lampiran: LOLOS } },
      { canSend: true },
      {
        putusan: LAYAK,
        perluDilihat: DAFTAR,
        kirim: { bisa: true, kurang: [] },
      },
    );
    const terkirim = selesai(
      { pdf: { laporan: LOLOS, lampiran: LOLOS } },
      { state: "delivered", releaseStatus: null, reason: null, since: null },
      {
        putusan: LAYAK,
        perluDilihat: DAFTAR,
        kirim: {
          bisa: false,
          kurang: ["Pesanan ini tidak sedang menunggu Anda."],
        },
      },
    );
    const sent = await open(siap, [{ result: "sent", card: terkirim }]);
    expect(document.querySelector("[data-kirim]")).toHaveTextContent(
      "Semua syarat terpenuhi. Tombol Kirim di bawah mengirim versi ini ke klinik dalam satu email, dengan tautan ke laporan dan lampirannya.",
    );
    const tombol = screen.getByRole("button", { name: "Kirim" });
    expect(tombol).toBeEnabled();
    fireEvent.click(tombol);
    expect(
      await screen.findByText(
        "Laporan terkirim. Penerima mendapat satu email dengan tautan pribadinya.",
      ),
    ).toBeInTheDocument();
    // The version sent back is the frozen one the card shows.
    expect(sent.at(-1)).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "kirim",
      version: VERSI,
    });
    // Delivered: said so, and nothing more can be judged or sent.
    expect(document.querySelector("[data-kirim]")).toHaveTextContent(
      "Laporan ini sudah terkirim ke klinik dalam satu email, dengan tautan ke laporan dan lampirannya.",
    );
    expect(document.querySelector("[data-kirim]")).not.toHaveTextContent(
      "tidak sedang menunggu",
    );
    expect(screen.queryByRole("button", { name: "Layak kirim" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Belum" })).toBeNull();
    expect(screen.getByRole("button", { name: "Kirim" })).toBeDisabled();
    expect(
      screen.getByText(/Putusan Anda sekarang "layak kirim"/),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  it("released with its email not yet accepted: said so, Kirim lagi is offered, and the verdict is closed", async () => {
    const dilepas = selesai(
      { pdf: { laporan: LOLOS, lampiran: LOLOS } },
      { released: true },
      {
        putusan: LAYAK,
        perluDilihat: DAFTAR,
        kirim: { bisa: false, kurang: [] },
      },
    );
    const sent = await open(dilepas, [
      { result: "send_pending", card: dilepas },
    ]);
    expect(document.querySelector("[data-kirim]")).toHaveTextContent(
      "Versi ini sudah dilepas, tetapi emailnya belum tercatat diterima. Tekan Kirim lagi untuk mengirim email yang sama.",
    );
    expect(screen.queryByRole("button", { name: "Layak kirim" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Kirim lagi" }));
    await waitFor(() =>
      expect(sent.at(-1)).toMatchObject({ action: "kirim", version: VERSI }),
    );
  });

  it("a held report has no verdict to give", async () => {
    await open(
      selesai(
        { siap: false, status: "Ditahan mesin", versi: null },
        { reason: "report_held" },
        { kirim: { bisa: false, kurang: ["Laporan ini ditahan mesin."] } },
      ),
    );
    expect(document.querySelector("[data-putusan]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Layak kirim" })).toBeNull();
    expect(document.querySelector("[data-kirim]")).toHaveTextContent(
      "Laporan ini belum bisa dikirim. Yang masih kurang",
    );
    expect(screen.getByRole("button", { name: "Kirim" })).toBeDisabled();
  });

  it("a fakta-only action relayed for a gold recipe order says so", async () => {
    const done = selesai();
    await open(done, [{ result: "emas_bukan_aksi", card: done }]);
    fireEvent.click(screen.getByRole("button", { name: "Lanjutkan" }));
    expect(
      await screen.findByText(
        "Tindakan itu tidak ada untuk laporan resep emas. Tidak ada yang berubah.",
      ),
    ).toBeInTheDocument();
  });
});

// PR 8 (the founder, 14 December 2026): format is a warning, a PDF passes
// when it opens, a download is no proof, and "Kirim tanpa PDF" after a
// printer failure.
describe("PR 8: nothing of format or the printer stops a paid report", () => {
  const BUKA = {
    ok: true,
    problems: [],
    pages: 25,
    printedAt: "2026-12-12T03:10:00.000Z",
    catatan: [
      "Isi PDF ini tidak diperiksa karena PDF-nya tidak punya daftar isi. Bagian dan pertanyaannya tidak bisa dicocokkan.",
    ],
    gagalCetak: false,
  };
  const GAGAL_CETAK = {
    ok: false,
    problems: ["PDF tidak bisa dicetak."],
    pages: 0,
    printedAt: "2026-12-12T03:11:00.000Z",
    catatan: [],
    gagalCetak: true,
  };

  it("format problems are a warning list before the verdict, and the report stays ready", async () => {
    await open(
      selesai({
        bentuk: [
          "Bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga.",
          "Ada tanda dalam kurung siku yang tertinggal.",
        ],
      }),
    );
    const box = document.querySelector("[data-bentuk]")!;
    expect(box).toHaveTextContent("Bentuk tulisan yang perlu Anda periksa");
    expect(box).toHaveTextContent(
      "Laporan ini tetap siap dibaca dan tetap bisa dikirim.",
    );
    expect(box).toHaveTextContent(
      "Bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga.",
    );
    expect(box).toHaveTextContent(
      "Ada tanda dalam kurung siku yang tertinggal.",
    );
    // Before the verdict: above the verdict's box.
    const putusan = document.querySelector("[data-putusan]")!;
    expect(
      box.compareDocumentPosition(putusan) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Not a hold.
    expect(screen.queryByText(/Mesin menahan laporan ini/)).toBeNull();
    expect(screen.getByText("Laporan ini siap dibaca.")).toBeInTheDocument();
    expect(box.textContent).not.toMatch(/[—–]/);
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });

  it("a PDF that opened says so, with its notes; a failed download is shown and changes no proof", async () => {
    await open(
      selesai({
        pdf: { laporan: BUKA, lampiran: BUKA },
        unduhGagal: {
          laporan: { printedAt: "2026-12-12T04:00:00.000Z", gagalCetak: false },
          lampiran: null,
        },
        tanpaPdf: { dipilih: false, at: null, boleh: false },
      }),
    );
    expect(
      screen.getByText(
        /^PDF laporan bisa dibuka di pembaca PDF, 25 halaman, dicetak /,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        /^Isi PDF ini tidak diperiksa karena PDF-nya tidak punya/,
      ),
    ).toHaveLength(2);
    expect(
      screen.getByText(
        /^Unduhan terakhir PDF laporan gagal pada .* karena PDF-nya tidak bisa dibuka\. Unduhan ini tidak mengubah bukti cetak\.$/,
      ),
    ).toBeInTheDocument();
    // Both proofs opened: no retry, nothing to choose.
    expect(
      screen.queryByRole("button", { name: "Cetak dan periksa kedua PDF" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Pilih kirim tanpa PDF" }),
    ).toBeNull();
  });

  it("after a printer failure, 'Kirim tanpa PDF' is offered, names the version, and the card says it was chosen", async () => {
    const gagal = selesai(
      {
        pdf: { laporan: GAGAL_CETAK, lampiran: GAGAL_CETAK },
        unduhGagal: { laporan: null, lampiran: null },
        tanpaPdf: { dipilih: false, at: null, boleh: true },
      },
      {},
      {
        kirim: {
          bisa: false,
          kurang: [
            "PDF laporan versi ini gagal dicetak pada percobaan terakhir.",
            "PDF lampiran versi ini gagal dicetak pada percobaan terakhir.",
            "Putusan Anda untuk versi ini belum ada.",
          ],
        },
      },
    );
    const dipilih = selesai(
      {
        pdf: { laporan: GAGAL_CETAK, lampiran: GAGAL_CETAK },
        unduhGagal: { laporan: null, lampiran: null },
        tanpaPdf: {
          dipilih: true,
          at: "2026-12-12T03:12:00.000Z",
          boleh: true,
        },
      },
      {},
      {
        kirim: {
          bisa: false,
          kurang: ["Putusan Anda untuk versi ini belum ada."],
        },
      },
    );
    const sent = await open(gagal, [
      { result: "tanpa_pdf_dicatat", card: dipilih },
    ]);
    expect(
      screen.getByText(/^PDF laporan gagal dicetak \(dicoba /),
    ).toBeInTheDocument();
    const box = document.querySelector("[data-tanpa-pdf]")!;
    expect(box).toHaveTextContent(
      "PDF versi ini tidak bisa dicetak atau dibuka. Anda bisa tetap mengirim tautan laporan dan lampirannya tanpa PDF. Putusan layak kirim tetap diperlukan.",
    );
    const sebelum = sent.length;
    fireEvent.click(
      screen.getByRole("button", { name: "Pilih kirim tanpa PDF" }),
    );
    // Review 296-N7: the first click only asks; Batal sends nothing.
    expect(sent.length).toBe(sebelum);
    expect(box).toHaveTextContent(
      "Pilihan ini tidak bisa dibatalkan untuk versi ini. Laporan belum dikirim sampai Anda menekan Kirim.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(sent.length).toBe(sebelum);
    fireEvent.click(
      screen.getByRole("button", { name: "Pilih kirim tanpa PDF" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Ya, pilih kirim tanpa PDF" }),
    );
    expect(
      await screen.findByText(
        "Pilihan kirim tanpa PDF dicatat untuk versi ini. Tombol Kirim mengirim tautan laporan dan lampirannya.",
      ),
    ).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "tanpa_pdf",
      version: VERSI,
    });
    expect(document.querySelector("[data-tanpa-pdf]")).toHaveTextContent(
      "Anda memilih kirim tanpa PDF untuk versi ini, karena PDF-nya tidak bisa dicetak atau diperiksa. Klinik tetap menerima tautan ke laporan dan lampirannya.",
    );
    expect(
      screen.queryByRole("button", { name: "Pilih kirim tanpa PDF" }),
    ).toBeNull();
    // Kirim's list no longer names the PDFs.
    expect(document.querySelector("[data-kirim]")!.textContent).not.toMatch(
      /PDF/,
    );
    expect(document.body.textContent).not.toMatch(KATA_TEKNIS);
  });
});
