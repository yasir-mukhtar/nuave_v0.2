// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClinicTestPage from "./page";

// Spec 032 (70-rencana-bangun-antrean.md, decision 2; Astra, pemantauan 3):
// the fakta recipe and "run from a stored order" stay off the live test form
// until AC-06 passes. PR 5 of the gold recipe port (Yasir, 11 December 2026):
// the E5 recipe takes no new orders, so the form never offers a new one; a
// stopped E5 order is carried on through its own control.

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
    expect(recipeOptions()).toEqual([""]);
    expect(screen.queryByText(/Resep fakta/)).toBeNull();
    expect(screen.queryByText(/pesanan tersimpan/)).toBeNull();
  });

  it("offers fakta and a stored order in synthetic mode", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
    render(ClinicTestPage());
    expect(recipeOptions()).toEqual(["", "fakta"]);
    expect(screen.queryByText(/pesanan tersimpan/)).toBeNull();
    await userEvent.selectOptions(
      screen.getByLabelText("Jenis laporan"),
      "fakta",
    );
    expect(
      screen.getByLabelText(/Jalankan dari pesanan tersimpan/),
    ).toBeInTheDocument();
  });

  // PR E5b: the AC-07 test (a fakta order from stored data) in live mode,
  // only while the founder's switch is on.
  it("in live mode with the AC-07 switch on, offers fakta only from a stored order, its number required", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    vi.stubEnv("NUAVE_FAKTA_AC07", "on");
    render(ClinicTestPage());
    expect(recipeOptions()).toEqual(["", "fakta"]);
    expect(screen.queryByText("Resep fakta (Spec 032)")).toBeNull();
    expect(
      screen.getByText("Resep fakta dari pesanan tersimpan (uji AC-07)"),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText("Jenis laporan"),
      "fakta",
    );
    const number = screen.getByLabelText(/Nomor pesanan tersimpan/);
    expect(number).toBeRequired();
    expect(screen.getByText(/Hanya untuk uji AC-07/)).toBeInTheDocument();
    expect(screen.queryByText(/Jalankan dari pesanan tersimpan/)).toBeNull();
  });

  it("keeps fakta off the live form while the switch is anything but on", () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    vi.stubEnv("NUAVE_FAKTA_AC07", "true");
    render(ClinicTestPage());
    expect(recipeOptions()).toEqual([""]);
  });

  // Astra's review of #286, point 2: a stopped E5 order can still be carried
  // on from the form, through its own control, never as a new E5 order. The
  // body it sends and the route's answer are tested in resume-e5.test.tsx.
  it.each([
    ["live", undefined],
    ["live", "on"],
    ["synthetic", undefined],
  ])(
    "offers no new E5 order, only a separate control to carry a stopped one on (%s, AC-07 switch %s)",
    async (mode, ac07) => {
      vi.stubEnv("NUAVE_AUDIT_MODE", mode);
      if (ac07) vi.stubEnv("NUAVE_FAKTA_AC07", ac07);
      render(ClinicTestPage());
      expect(recipeOptions()).not.toContain("e5");
      expect(screen.queryByText(/Resep E5/)).toBeNull();
      const carryOn = screen.getByRole("checkbox", {
        name: "Lanjutkan pesanan E5 yang berhenti",
      });
      expect(carryOn).not.toBeChecked();
      expect(screen.queryByLabelText(/Nomor pesanan E5/)).toBeNull();

      await userEvent.click(carryOn);
      expect(screen.getByLabelText(/Nomor pesanan E5/)).toBeRequired();
      expect(screen.getByLabelText("Jenis laporan")).toBeDisabled();

      await userEvent.click(carryOn);
      expect(screen.queryByLabelText(/Nomor pesanan E5/)).toBeNull();
      expect(screen.getByLabelText("Jenis laporan")).toBeEnabled();
    },
  );
});
