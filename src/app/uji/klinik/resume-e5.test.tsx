// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as clinicOrderPOST } from "@/app/api/clinic-orders/route";
import { CLINIC_AREAS } from "@/lib/clinic-report/areas";
import { stoppedE5Order } from "@/lib/clinic-report/e5-order.test-helper";
import { getRecord } from "@/lib/clinic-report/records";
import { getOrder } from "@/lib/orders/store";
import { openFileD1 } from "@/lib/spending/sqlite-d1.test-helper";
import ClinicTestPage from "./page";

// PR 5 of the gold recipe port (Yasir, 11 December 2026; Astra's review of
// #286, point 2): the form offers no new E5 order, but keeps its own small
// control to carry a stopped E5 order on. These tests fill the real form and
// send what it sends to the real order route, so a form that stops sending
// `resume_order` fails here even while the route still takes it.

const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const EMAIL = "owner@example.com";
const allow = { limit: async () => ({ success: true }) };
const CLOSED =
  "Resep E5 tidak lagi menerima pesanan baru. Pilih jenis laporan lain.";

let dir: string;
let d1: ReturnType<typeof openFileD1>;
/** Every body the form sent to `/api/clinic-orders`. */
let sent: Record<string, unknown>[];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-resume-e5-form-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  sent = [];
  mocks.getCloudflareContext.mockReturnValue({
    env: { SPEND_DB: d1.db, ORDER_CREATE_CALLER_RATE_LIMITER: allow },
  });
  // The form's request goes to the real route; nothing else may leave.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      if (input !== "/api/clinic-orders")
        throw new Error("no network in this test");
      sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return clinicOrderPOST(
        new Request("https://nuave.test/api/clinic-orders", init),
      );
    }),
  );
  vi.stubEnv("NUAVE_NEW_AUDIT_ENABLED", "true");
  vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
  vi.stubEnv("NUAVE_ENVIRONMENT", "production");
  vi.stubEnv("NUAVE_TEST_PASS_CODE", TEST_CODE);
  vi.stubEnv("NUAVE_ORDER_SPEND_LIMIT_USD", "");
  vi.stubEnv("NUAVE_DAILY_SPEND_LIMIT_USD", "");
});
afterEach(() => {
  cleanup();
  d1.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mocks.getCloudflareContext.mockReset();
});

function stubLive() {
  vi.stubEnv("NUAVE_AUDIT_MODE", "live");
  vi.stubEnv("NUAVE_PROVIDER", "openai");
  vi.stubEnv("OPENAI_API_KEY", "offline-test-key");
  vi.stubEnv("CHEAPERINFERENCE_API_KEY", "offline-test-key");
  vi.stubEnv("RESEND_API_KEY", "offline-test-resend-key");
  vi.stubEnv("NUAVE_MAIL_FROM", "Nuave <laporan@nuave.test>");
  vi.stubEnv("MIDTRANS_SERVER_KEY", "offline-test-midtrans-key");
  vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
  vi.stubEnv("NUAVE_FOUNDER_ALERT_EMAIL", "founder@nuave.test");
  vi.stubEnv("NUAVE_ORDER_EMAIL_ALLOWLIST", EMAIL);
}

const orderIds = async () =>
  (
    await d1.db
      .prepare("SELECT id FROM orders WHERE 1 = ?1")
      .bind(1)
      .all<{ id: string }>()
  ).results.map((r) => r.id);

/** The fields every order needs. A carried-on order takes its clinic from
 * the old order, so these clinic fields are not the old order's. */
async function fillOrder(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Kode uji"), TEST_CODE);
  await user.type(screen.getByLabelText("Situs klinik"), "https://lain.test/");
  await user.type(screen.getByLabelText("Nama klinik"), "Klinik Lain");
  await user.type(screen.getByLabelText("Email penerima laporan"), EMAIL);
}

async function carryOn(
  user: ReturnType<typeof userEvent.setup>,
  number: string,
) {
  await user.click(
    screen.getByRole("checkbox", {
      name: "Lanjutkan pesanan E5 yang berhenti",
    }),
  );
  await user.type(screen.getByLabelText(/Nomor pesanan E5/), number);
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Buat laporan" }));

describe("/uji/klinik carries a stopped E5 order on (PR 5)", () => {
  it.each(["synthetic", "live"] as const)(
    "sends recipe e5 with resume_order, and the route carries the order on (%s)",
    async (mode) => {
      if (mode === "live") stubLive();
      const old = await stoppedE5Order(d1.db, {
        email: EMAIL,
        now: new Date(),
        mode,
        answers: { services: ["Behel"] },
      });
      const user = userEvent.setup();
      render(ClinicTestPage());
      await fillOrder(user);
      await carryOn(user, old.number);
      await submit(user);

      expect(
        await screen.findByText("Laporan sedang dibuat"),
      ).toBeInTheDocument();
      expect(sent).toEqual([
        {
          test_pass_code: TEST_CODE,
          website: "https://lain.test/",
          name: "Klinik Lain",
          area: CLINIC_AREAS[0].key,
          email: EMAIL,
          recipe: "e5",
          resume_order: old.number,
          answers: { services: [] },
        },
      ]);
      const ids = await orderIds();
      expect(ids).toHaveLength(2);
      const carried = (await getOrder(
        d1.db,
        ids.find((id) => id !== old.id)!,
      ))!;
      // The old order's intake exactly (clinic, area, answers, recipe E5),
      // and its saved work.
      expect(carried.intake_json).toBe(old.order.intake_json);
      expect(await getRecord(d1.db, carried.id, "r-l1-plan")).toEqual({
        text: "Rencana yang sudah dibayar.",
      });
    },
  );

  it("sends no other recipe and no stored order number with it", async () => {
    const old = await stoppedE5Order(d1.db, { email: EMAIL, now: new Date() });
    const user = userEvent.setup();
    render(ClinicTestPage());
    await fillOrder(user);
    await user.selectOptions(screen.getByLabelText("Jenis laporan"), "fakta");
    await user.type(
      screen.getByLabelText(/Jalankan dari pesanan tersimpan/),
      "NV-ABCDEF",
    );
    await carryOn(user, old.number);
    expect(screen.getByLabelText("Jenis laporan")).toBeDisabled();
    expect(
      screen.queryByLabelText(/Jalankan dari pesanan tersimpan/),
    ).toBeNull();
    await submit(user);

    expect(
      await screen.findByText("Laporan sedang dibuat"),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ recipe: "e5", resume_order: old.number });
    expect(sent[0]).not.toHaveProperty("from_order");
  });

  it("still gets a fresh E5 order refused: no order number means no order", async () => {
    const user = userEvent.setup();
    render(ClinicTestPage());
    await fillOrder(user);
    // Spaces pass the browser's required check; the form sends them trimmed.
    await carryOn(user, "   ");
    await submit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(CLOSED);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ recipe: "e5", resume_order: "" });
    expect(await orderIds()).toEqual([]);
  });

  it("gives the neutral refusal for a number that is not a stopped E5 order of this email", async () => {
    const other = await stoppedE5Order(d1.db, {
      email: "lain@example.com",
      now: new Date(),
    });
    const user = userEvent.setup();
    render(ClinicTestPage());
    await fillOrder(user);
    await carryOn(user, other.number);
    await submit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Audit tidak tersedia saat ini.",
    );
    expect(await orderIds()).toEqual([other.id]);
  });

  it("sends neither recipe e5 nor resume_order once the control is unticked", async () => {
    const user = userEvent.setup();
    render(ClinicTestPage());
    await fillOrder(user);
    await carryOn(user, "NV-ABCDEF");
    await user.click(
      screen.getByRole("checkbox", {
        name: "Lanjutkan pesanan E5 yang berhenti",
      }),
    );
    expect(screen.queryByLabelText(/Nomor pesanan E5/)).toBeNull();
    expect(screen.getByLabelText("Jenis laporan")).toBeEnabled();
    await submit(user);

    expect(
      await screen.findByText("Laporan sedang dibuat"),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty("recipe");
    expect(sent[0]).not.toHaveProperty("resume_order");
  });
});
