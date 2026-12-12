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
] as const;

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
    expect(screen.queryByText("Build baru")).toBeNull();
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
          alasan: `Pesanan diterima di build ${A}, tetapi build yang berjalan ${B}.`,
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
    const box = screen.getByText("Build baru").parentElement!;
    expect(box).toHaveTextContent("diterima di build aaaaaaa.");
    expect(box).toHaveTextContent("berjalan di build bbbbbbb.");
    expect(box).toHaveTextContent(
      "semua panggilan model dibuat lagi dari awal dan dibayar lagi",
    );
    expect(box).toHaveTextContent("Jawaban yang sudah tersimpan tidak dipakai");
    expect(box).toHaveTextContent("Batas USD 10 tetap berlaku");
    fireEvent.click(
      screen.getByRole("button", { name: "Setujui build baru dan lanjutkan" }),
    );
    expect(
      await screen.findByText(/Build baru disetujui. Pesanan berjalan lagi/),
    ).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({
      test_pass_code: "kode-uji",
      order_number: "NV-EMAS01",
      action: "setujui_build",
      build: B,
      since: "2026-12-12T03:00:00.000Z",
    });
    // Once approved, the approval is no longer offered.
    expect(screen.queryByText("Build baru")).toBeNull();
  });

  it.each([
    [
      "build_changed",
      /sudah berubah sejak kartu ini dibuka, jadi tidak ada yang disetujui/,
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
      screen.getByRole("button", { name: "Setujui build baru dan lanjutkan" }),
    );
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("no approval is offered for a wait on anything else, nor without the builds", async () => {
    await open(
      card({
        reason: "emas_build_beda",
        emas: { tunggu: null, laporan: null },
      }),
    );
    expect(screen.queryByText("Build baru")).toBeNull();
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
