import { describe, expect, it } from "vitest";

import { clinicArea } from "./areas";
import { intakeAnswersText, readIntakeAnswers } from "./intake";
import { frozenQuestions } from "./questions";
import { regionHolds } from "./region";

// The M3 cases (experiments/laporan-konsultan/m3-damessa/README.md).
describe("regionHolds (Spec 031)", () => {
  const pusat = clinicArea("jakarta-pusat")!;
  const depok = clinicArea("depok")!;
  it("holds Damessa ordered for Jakarta Pusat: a branch list with nothing there", () => {
    const siteMap = ["margonda", "kemang", "pondok-bambu", "bintaro"].map(
      (s) => `https://damessa.id/lokasi/${s}`,
    );
    expect(regionHolds({ area: pusat, siteMap, pages: [] }).hold).toBe(true);
  });
  it("lets Orange through for Depok: a page address names a Depok place", () => {
    const siteMap = [
      "https://orangedentalhouse.com/cabang/orange-dental-jatibening",
      "https://orangedentalhouse.com/cabang/orange-dental-rawamangun",
      "https://orangedentalhouse.com/grand-opening-promo-orange-dental-sawangan",
    ];
    expect(regionHolds({ area: depok, siteMap, pages: [] }).hold).toBe(false);
  });
  it("lets a site with no branch list through (Nirmala)", () => {
    expect(
      regionHolds({
        area: depok,
        siteMap: ["https://nirmaladental.com/kontak"],
        pages: [],
      }).hold,
    ).toBe(false);
  });
  it("lets a branch page whose text names the area through", () => {
    const siteMap = ["https://x.id/lokasi/a", "https://x.id/lokasi/b"];
    const pages = [
      { url: "https://x.id/lokasi/a", text: "Jl. Kramat Raya, Senen, Jakarta" },
    ];
    expect(regionHolds({ area: pusat, siteMap, pages }).hold).toBe(false);
  });
});

describe("frozenQuestions (Spec 031 D1b)", () => {
  it("fills the area, the name and two service slots", () => {
    const q = frozenQuestions({
      name: "Nirmala Dental",
      area: "Depok",
      services: ["Behel"],
    });
    expect(q).toHaveLength(18);
    expect(q.find((x) => x.code === "H1")?.text).toBe(
      "biaya scaling gigi di Depok",
    );
    expect(q.find((x) => x.code === "L1")?.text).toBe(
      "klinik gigi Depok yang ada promo behel",
    );
    expect(q.find((x) => x.code === "L2")?.text).toBe(
      "klinik scaling yang bagus di Depok",
    );
    expect(q.filter((x) => x.named).map((x) => x.code)).toEqual([
      "N1",
      "N2",
      "N3",
      "N4",
    ]);
  });
  it("uses scaling and behel when no service is given", () => {
    const q = frozenQuestions({ name: "A", area: "Bekasi" });
    expect(q.find((x) => x.code === "L1")?.text).toContain("promo scaling");
    expect(q.find((x) => x.code === "L2")?.text).toContain("klinik behel");
  });
});

describe("intake answers (Spec 031 ISIAN A)", () => {
  it("keeps at most two known services and a known decision, and cuts a long note", () => {
    const a = readIntakeAnswers({
      services: ["Behel", "Behel", "Sulap", "Scaling", "Implan"],
      decision: { choice: "Memasang iklan", note: "x".repeat(400) },
    });
    expect(a?.services).toEqual(["Behel", "Scaling"]);
    expect(a?.decision?.note).toHaveLength(300);
    expect(
      readIntakeAnswers({ services: [], decision: { choice: "lain" } }),
    ).toBeUndefined();
  });
  it("writes the lines the investigator reads", () => {
    expect(
      intakeAnswersText(
        {
          services: ["Behel"],
          decision: { choice: "Memasang iklan", note: "perlu?" },
        },
        "Depok",
      ),
    ).toBe(
      'Bagian A (formulir pesanan):\n- Layanan yang ingin lebih sering ditemukan calon pasien di Depok: Behel.\n- Yang sedang dipertimbangkan: Memasang iklan. Catatan: "perlu?"',
    );
    expect(intakeAnswersText(undefined, "Depok")).toBe("");
  });
});
