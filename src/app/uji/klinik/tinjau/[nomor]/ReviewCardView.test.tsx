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
