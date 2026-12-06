// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClinicTestPage from "./page";

// Spec 032 (70-rencana-bangun-antrean.md, decision 2; Astra, pemantauan 3):
// the fakta recipe and "run from a stored order" stay off the live test form
// until AC-06 passes.

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const recipeOptions = () =>
  Array.from(
    (screen.getByLabelText("Jenis laporan") as HTMLSelectElement).options,
  ).map((o) => o.value);

describe("/uji/klinik", () => {
  it("does not offer fakta or a stored order in live mode", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    render(ClinicTestPage());
    expect(recipeOptions()).toEqual(["", "e5"]);
    expect(screen.queryByText(/Resep fakta/)).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Jenis laporan"), "e5");
    expect(screen.queryByText(/pesanan tersimpan/)).toBeNull();
  });

  it("offers fakta and a stored order in synthetic mode", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
    render(ClinicTestPage());
    expect(recipeOptions()).toEqual(["", "e5", "fakta"]);
    expect(screen.queryByText(/pesanan tersimpan/)).toBeNull();
    await userEvent.selectOptions(
      screen.getByLabelText("Jenis laporan"),
      "fakta",
    );
    expect(
      screen.getByLabelText(/Jalankan dari pesanan tersimpan/),
    ).toBeInTheDocument();
  });
});
