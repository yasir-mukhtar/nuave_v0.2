// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
        /Lanjutkan tidak menaik/,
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

  it("no approval is offered for a wait on anything else, nor without the builds", async () => {
    await open(
      card({
        reason: "emas_build_beda",
        emas: { tunggu: null, laporan: null },
      }),
    );
    expect(screen.queryByText("Versi mesin baru")).toBeNull();
  });

  it("a finished report: its title and status, and that it cannot be read or sent from the card yet", async () => {
    const done = card({
      reason: "report_done",
      emas: {
        tunggu: null,
        laporan: {
          judul: "Nirmala Dental jarang disebut ChatGPT di Depok",
          status: "SIAP DIBACA",
        },
      },
    });
    await open(done, [{ result: "emas_belum_kirim", card: done }]);
    expect(
      screen.getByText("Nirmala Dental jarang disebut ChatGPT di Depok"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Status rakitan: SIAP DIBACA."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/belum bisa dibaca atau dikirim dari kartu ini/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Belum ada laporan.")).toBeNull();
    expect(screen.getByRole("button", { name: "Kirim" })).toBeDisabled();
    expect(screen.queryByText("Lihat laporan lengkap")).toBeNull();
  });
});
