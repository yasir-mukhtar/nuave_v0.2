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
