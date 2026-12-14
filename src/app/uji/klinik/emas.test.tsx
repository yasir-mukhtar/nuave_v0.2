// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClinicTestPage from "./page";

// Gold recipe port, PR 6b-2: the founder's test page offers the gold recipe
// ("emas") only while the switch NUAVE_RESEP_EMAS is exactly "on", and the
// form then asks for it as a new order of its own.

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const recipeOptions = () =>
  Array.from(
    (screen.getByLabelText("Jenis laporan") as HTMLSelectElement).options,
  ).map((o) => o.value);

describe("/uji/klinik and the gold recipe", () => {
  it.each(["live", "synthetic"])(
    "does not offer it in %s mode while the switch is off or anything but 'on'",
    (mode) => {
      vi.stubEnv("NUAVE_AUDIT_MODE", mode);
      // A space or a line break around the two letters is off too.
      for (const value of [
        "",
        "true",
        "ON",
        "1",
        "off",
        " on",
        "on ",
        "on\n",
      ]) {
        vi.stubEnv("NUAVE_RESEP_EMAS", value);
        render(ClinicTestPage());
        expect(recipeOptions()).not.toContain("emas");
        expect(screen.queryByText("Resep emas")).toBeNull();
        cleanup();
      }
    },
  );

  it.each([
    ["live", ["", "emas"]],
    ["synthetic", ["", "fakta", "emas"]],
  ])("offers it in %s mode with the switch on", async (mode, options) => {
    vi.stubEnv("NUAVE_AUDIT_MODE", mode);
    vi.stubEnv("NUAVE_RESEP_EMAS", "on");
    render(ClinicTestPage());
    expect(recipeOptions()).toEqual(options);
    // What the founder must know before ordering shows once it is chosen.
    expect(screen.queryByText(/Batas biaya resep emas USD 10/)).toBeNull();
    await userEvent.selectOptions(
      screen.getByLabelText("Jenis laporan"),
      "emas",
    );
    const note = screen.getByText(/Batas biaya resep emas USD 10/);
    expect(note).toHaveTextContent("Lanjutkan tidak menaikkannya");
    expect(note).toHaveTextContent("Laporan menunggu Anda tinjau.");
    // PR 8: the report can be sent from the review card since PR 7b, so
    // the sentence that said it could not is gone.
    expect(note).not.toHaveTextContent("belum bisa dikirim");
    // It is never an order from a stored one.
    expect(screen.queryByLabelText(/pesanan tersimpan/)).toBeNull();
  });

  it("sends recipe emas as a new order, with no stored or carried-on order number, and says the report is not sent", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
    vi.stubEnv("NUAVE_RESEP_EMAS", "on");
    const sent: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        sent.push(JSON.parse(init.body));
        return new Response(
          JSON.stringify({ order_id: "x", state: "running" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    render(ClinicTestPage());
    await userEvent.type(screen.getByLabelText("Kode uji"), "kode-uji");
    await userEvent.type(
      screen.getByLabelText("Situs klinik"),
      "nirmaladental.test",
    );
    await userEvent.type(screen.getByLabelText("Nama klinik"), "Nirmala");
    await userEvent.type(
      screen.getByLabelText("Email penerima laporan"),
      "owner@example.com",
    );
    // A stored order number typed under fakta is not carried into emas.
    await userEvent.selectOptions(
      screen.getByLabelText("Jenis laporan"),
      "fakta",
    );
    await userEvent.type(
      screen.getByLabelText(/Jalankan dari pesanan tersimpan/),
      "NV-AAAAAA",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("Jenis laporan"),
      "emas",
    );
    await userEvent.click(screen.getByRole("button", { name: "Buat laporan" }));
    expect(
      await screen.findByText(/Laporan resep emas tidak dikirim ke penerima/),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      recipe: "emas",
      test_pass_code: "kode-uji",
    });
    expect(sent[0]).not.toHaveProperty("from_order");
    expect(sent[0]).not.toHaveProperty("resume_order");
  });

  it("shows the server's named refusal as it is", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
    vi.stubEnv("NUAVE_RESEP_EMAS", "on");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error:
                "Email ini tidak ada di daftar izin, jadi pesanan resep emas tidak dibuat.",
              code: "EMAS_EMAIL",
            }),
            { status: 403, headers: { "content-type": "application/json" } },
          ),
      ),
    );
    render(ClinicTestPage());
    await userEvent.type(screen.getByLabelText("Kode uji"), "kode-uji");
    await userEvent.type(screen.getByLabelText("Situs klinik"), "a.test");
    await userEvent.type(screen.getByLabelText("Nama klinik"), "A");
    await userEvent.type(
      screen.getByLabelText("Email penerima laporan"),
      "lain@example.com",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("Jenis laporan"),
      "emas",
    );
    await userEvent.click(screen.getByRole("button", { name: "Buat laporan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email ini tidak ada di daftar izin, jadi pesanan resep emas tidak dibuat.",
    );
  });
});
