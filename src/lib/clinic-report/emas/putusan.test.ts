// @vitest-environment node
/**
 * Gold recipe port, PR 7b, items 1 and 2: the founder's verdict on a
 * version, and the fact checker's flags, which the server sends only once
 * a verdict on that version exists. The real review route and runner on a
 * local SQLite D1. No model or provider is called.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MailMessage, MailSender } from "../../orders/mail";

const mocks = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  mail: { sender: null as unknown as MailSender },
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));
vi.mock("../../orders/mail", async (original) => ({
  ...(await original<typeof import("../../orders/mail")>()),
  fakeMailSender: () => (message: MailMessage) => mocks.mail.sender(message),
  resendMailSender: () => (message: MailMessage) => mocks.mail.sender(message),
}));

import { POST as reviewPOST } from "../../../app/api/clinic-orders/review/route";
import { tidakTerbit, tulisUlang } from "./baca.test-helper";
import type { PerluDilihat } from "./kartu";
import { dibuka, putus, siapKirim } from "./kirim.test-helper";
import { ASAL, bukaMesin, type Mesin } from "./mesin.test-helper";
import { cekUntukSimpan } from "./percobaan";
import {
  catatPutusan,
  JENIS_PUTUSAN,
  PANJANG_CATATAN,
  putusanVersi,
  riwayatPutusan,
} from "./putusan";

vi.setConfig({ testTimeout: 90_000 });

let m: Mesin;
afterEach(() => m?.tutup());

async function buka(
  ...a: Parameters<typeof dibuka> extends [unknown, ...infer R] ? R : never
) {
  const w = await dibuka(mocks, ...a);
  m = w.m;
  return w;
}

const baris = (id: string) =>
  m.rows<{ item: string; body: string }>(
    "SELECT item, body FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid",
    id,
    JENIS_PUTUSAN,
  );

describe("the founder's verdict on a version", () => {
  it.each(["synthetic", "live"] as const)(
    "%s: the first verdict is kept, a change is recorded beside it, and the current one is the last",
    async (mode) => {
      const { id, versi } = await buka(mode);
      const awal = (await m.kartu(id))!.card;
      expect(awal.emas!.putusan).toBeNull();
      const pertama = (await putus(
        m,
        id,
        versi,
        "belum",
        "  Angka di bagian 2 perlu saya cek.  ",
      ))!;
      expect(pertama.result).toBe("putusan_dicatat");
      expect(pertama.card.emas!.putusan).toEqual({
        sekarang: {
          putusan: "belum",
          catatan: "Angka di bagian 2 perlu saya cek.",
          at: expect.stringMatching(/^2026-12-12T/),
        },
        pertama: null,
      });
      const kedua = (await putus(m, id, versi, "layak"))!;
      expect(kedua.result).toBe("putusan_dicatat");
      expect(kedua.card.emas!.putusan).toMatchObject({
        sekarang: { putusan: "layak", catatan: null },
        pertama: {
          putusan: "belum",
          catatan: "Angka di bagian 2 perlu saya cek.",
        },
      });
      const ketiga = (await putus(m, id, versi, "belum", "Belum."))!;
      expect(ketiga.card.emas!.putusan).toMatchObject({
        sekarang: { putusan: "belum", catatan: "Belum." },
        // Still the very first, not the one before.
        pertama: {
          putusan: "belum",
          catatan: "Angka di bagian 2 perlu saya cek.",
        },
      });
      // Three rows, none written over another: the first under the
      // version, each change in the next place.
      const rows = baris(id);
      expect(rows.map((r) => r.item)).toEqual([
        versi,
        `${versi} 000001`,
        `${versi} 000002`,
      ]);
      expect(rows.map((r) => JSON.parse(r.body).putusan)).toEqual([
        "belum",
        "layak",
        "belum",
      ]);
      expect(JSON.parse(rows[0].body)).toEqual({
        versi,
        putusan: "belum",
        catatan: "Angka di bagian 2 perlu saya cek.",
        at: pertama.card.emas!.putusan!.sekarang.at,
      });
      expect(await putusanVersi(m.db, id, versi)).toMatchObject({
        jumlah: 3,
        pertama: { putusan: "belum" },
        sekarang: { putusan: "belum", catatan: "Belum." },
      });
      // A verdict releases, publishes and sends nothing.
      await tidakTerbit(m, id);
      expect(m.cetak).toEqual([]);
      const o = (await m.order(id))!;
      expect(o.state).toBe("reporting");
      expect(o.release_reason).toBe("report_done");
    },
  );

  it("is for one version only: a new version has none, and the old one's stays where it was", async () => {
    const { id, versi } = await buka();
    expect((await putus(m, id, versi, "layak"))!.result).toBe(
      "putusan_dicatat",
    );
    // Only the appendix changes: another version.
    await tulisUlang(m, id, (l) => {
      l.lampiran.teks = `${l.lampiran.teks}\n\nSatu baris lagi.`;
    });
    // Before the card is opened again there is no version to judge.
    expect((await putus(m, id, versi, "belum"))!.result).toBe("belum_ada");
    const baru = (await m.kartu(id))!.card;
    const versiBaru = baru.emas!.baca!.versi!;
    expect(versiBaru).not.toBe(versi);
    expect(baru.emas!.putusan).toBeNull();
    expect("perluDilihat" in baru.emas!).toBe(false);
    // The old version can no longer be judged; the new one can.
    expect((await putus(m, id, versi, "belum"))!.result).toBe("versi_berubah");
    expect((await putus(m, id, versiBaru, "belum"))!.result).toBe(
      "putusan_dicatat",
    );
    expect(baris(id).map((r) => r.item)).toEqual([versi, versiBaru]);
    expect(
      (await riwayatPutusan(m.db, id, versi)).map((p) => p.putusan),
    ).toEqual(["layak"]);
    expect(
      (await riwayatPutusan(m.db, id, versiBaru)).map((p) => p.putusan),
    ).toEqual(["belum"]);
  });

  it("needs the version the card showed, a known verdict and a note that is one: anything else records nothing", async () => {
    const { id, versi } = await buka();
    for (const v of [undefined, null, "", "f".repeat(64), versi.slice(0, 16)])
      expect((await putus(m, id, v, "layak"))!.result).toBe("versi_berubah");
    for (const p of [undefined, null, "", "ya", "LAYAK", true, 1])
      expect((await putus(m, id, versi, p))!.result).toBe("putusan_gagal");
    for (const c of [7, ["a"], { a: 1 }, "x".repeat(PANJANG_CATATAN + 1)])
      expect((await putus(m, id, versi, "layak", c))!.result).toBe(
        "putusan_gagal",
      );
    expect(baris(id)).toEqual([]);
    // A note of exactly the longest length is kept whole; an empty one is
    // no note.
    const panjang = "x".repeat(PANJANG_CATATAN);
    expect(
      (await putus(m, id, versi, "belum", panjang))!.card.emas!.putusan!
        .sekarang.catatan,
    ).toBe(panjang);
    expect(
      (await putus(m, id, versi, "belum", "   "))!.card.emas!.putusan!.sekarang
        .catatan,
    ).toBeNull();
    // Without the test code, or with another: the neutral answer, and
    // nothing recorded.
    const sebelum = baris(id).length;
    for (const kode of [undefined, "x".repeat(30)]) {
      const r = await reviewPOST(
        new Request(`${ASAL}/api/clinic-orders/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            test_pass_code: kode,
            order_number: await m.nomor(id),
            action: "putusan",
            version: versi,
            putusan: "layak",
          }),
        }),
      );
      expect(r.ok).toBe(false);
    }
    expect(baris(id)).toHaveLength(sebelum);
  });

  it("only while the order waits with its finished report: not in the workshop, not once closed, and the write itself refuses", async () => {
    const { id, versi } = await buka();
    expect((await m.kartu(id, "bengkel"))!.result).toBe("bengkel");
    expect((await putus(m, id, versi, "layak"))!.result).toBe("not_waiting");
    // The write below the route refuses by itself.
    expect(
      await catatPutusan(m.db, {
        orderId: id,
        versi,
        putusan: "layak",
        catatan: null,
        now: m.now(),
      }),
    ).toBe(false);
    expect((await m.kartu(id, "tutup"))!.result).toBe("closed");
    expect((await putus(m, id, versi, "layak"))!.result).toBe("not_waiting");
    expect(baris(id)).toEqual([]);
  });

  it("the write refuses a version that is not frozen, another recipe, and an order with a version released", async () => {
    const { id, versi } = await buka();
    const tulis = (v: string) =>
      catatPutusan(m.db, {
        orderId: id,
        versi: v,
        putusan: "layak",
        catatan: null,
        now: m.now(),
      });
    expect(await tulis("f".repeat(64))).toBe(false);
    expect(await tulis("bukan versi")).toBe(false);
    expect(await tulis(`${versi} 000001`)).toBe(false);
    const asli = (await m.order(id))!.intake_json!;
    m.rows(
      "UPDATE orders SET intake_json = ? WHERE id = ?",
      asli.replace('"recipe":"emas"', '"recipe":"fakta"'),
      id,
    );
    expect(await tulis(versi)).toBe(false);
    m.rows("UPDATE orders SET intake_json = ? WHERE id = ?", asli, id);
    m.rows("UPDATE orders SET release_version = ? WHERE id = ?", versi, id);
    expect(await tulis(versi)).toBe(false);
    m.rows("UPDATE orders SET release_version = NULL WHERE id = ?", id);
    expect(baris(id)).toEqual([]);
    expect(await tulis(versi)).toBe(true);
    expect(baris(id).map((r) => r.item)).toEqual([versi]);
  });

  it("a fakta order has no such action: the neutral answer, as for an action it does not know", async () => {
    m = bukaMesin(mocks);
    const response = await m.pesan({ recipe: "fakta" });
    const id = ((await response.json()) as { order_id: string }).order_id;
    const s = m.runner({ fakta: true });
    await m.jalan(s.d, id);
    const takDikenal = await m.tinjau(id, "aksi-yang-tidak-ada");
    const r = await m.tinjau(id, "putusan", {
      version: "f".repeat(64),
      putusan: "layak",
    });
    expect(r.status).toBe(takDikenal.status);
    expect(await r.text()).toBe(await takDikenal.text());
    expect(
      m.rows("SELECT item FROM clinic_records WHERE kind = ?", JENIS_PUTUSAN),
    ).toEqual([]);
  });

  it("cannot be changed once the version is released", async () => {
    const { id, versi } = await siapKirim(mocks).then((w) => {
      m = w.m;
      return w;
    });
    expect((await m.kartu(id, "kirim", { version: versi }))!.result).toBe(
      "sent",
    );
    for (const p of ["belum", "layak"])
      expect((await putus(m, id, versi, p))!.result).toBe("not_waiting");
    expect(baris(id).map((r) => JSON.parse(r.body).putusan)).toEqual(["layak"]);
  });
});

describe("the fact checker's flags, only after the verdict", () => {
  const RAHASIA = "tanda-rahasia-7b";
  const UTUH = {
    tanda: [
      {
        jenis: "hitungan-nilai",
        baris: 12,
        kalimat: `${RAHASIA} disebut 5 dari 18 kali`,
        alasan: `${RAHASIA} buku fakta mencatat 4 dari 18`,
      },
      {
        jenis: "kutipan-tidak-ada",
        baris: 40,
        kalimat: `${RAHASIA} kutipan menurut kode`,
        alasan: "pencarian kode tidak menemukannya; kode menghitung 0",
      },
      {
        jenis: "hitungan-nilai",
        baris: 51,
        kalimat: `${RAHASIA} kedua`,
        alasan: "berbeda",
      },
      {
        jenis: "jenis-yang-belum-dikenal",
        baris: 60,
        kalimat: `${RAHASIA} lain`,
        alasan: "lain",
      },
    ],
    takTercek: [
      { baris: 70, kalimat: `${RAHASIA} tak tercek`, alasan: "tanpa ukuran" },
    ],
    ketiadaanTakTercek: [
      { baris: 80, kalimat: `${RAHASIA} ketiadaan`, alasan: "tanpa halaman" },
    ],
    ringkas: {
      kalimat: 120,
      hitungan: 30,
      hitunganLewatCatatan: 2,
      hitunganCocok: 27,
      kutipan: 9,
      kutipanCocok: 8,
      nilai: 6,
      nilaiCocok: 6,
      ketiadaan: 3,
      alamat: 4,
      alamatCocok: 4,
    },
  };

  const tulisCek = (id: string, cek: unknown, dipotong: boolean) =>
    tulisUlang(m, id, (l) => {
      l.cek = { build: l.cek.build, dipotong, cek };
    });

  it("before the verdict no card answer has a key for them; after it the list is there, by kind, with what could not be checked", async () => {
    const { id, versi } = await buka();
    await tulisCek(id, UTUH, false);
    // The flags are no part of the version: it is the same one.
    const sebelum = (await m.kartu(id))!.card;
    expect(sebelum.emas!.baca!.versi).toBe(versi);
    expect("perluDilihat" in sebelum.emas!).toBe(false);
    expect(JSON.stringify(sebelum)).not.toContain(RAHASIA);
    // Any verdict opens them, "belum" too.
    const r = (await putus(m, id, versi, "belum"))!;
    const daftar = r.card.emas!.perluDilihat as PerluDilihat;
    expect(daftar).toEqual({
      dipotong: false,
      jumlah: { tanda: 4, takTercek: 1, ketiadaanTakTercek: 1 },
      tampil: 4,
      diperiksa:
        'Diperiksa: 120 kalimat; 30 hitungan "x dari y" (27 cocok, 2 lewat catatan sumber); 9 kutipan (8 cocok); 6 harga, jam, rating, atau jumlah ulasan (6 cocok); 3 klaim ketiadaan; 4 alamat situs (4 cocok).',
      kelompok: [
        {
          judul: "Hitungan berbeda dari buku fakta",
          tanda: [
            {
              baris: 12,
              kalimat: `${RAHASIA} disebut 5 dari 18 kali`,
              alasan: `${RAHASIA} buku fakta mencatat 4 dari 18`,
            },
            { baris: 51, kalimat: `${RAHASIA} kedua`, alasan: "berbeda" },
          ],
        },
        {
          judul: "Kutipan tidak ditemukan di bukti",
          tanda: [
            {
              baris: 40,
              // The report's sentence is quoted as it is; in the
              // checker's reason "kode" is "mesin", as the card says it.
              kalimat: `${RAHASIA} kutipan menurut kode`,
              alasan: "pencarian mesin tidak menemukannya; mesin menghitung 0",
            },
          ],
        },
        {
          judul: "Tanda lain",
          tanda: [{ baris: 60, kalimat: `${RAHASIA} lain`, alasan: "lain" }],
        },
      ],
      takTercek: [
        { baris: 70, kalimat: `${RAHASIA} tak tercek`, alasan: "tanpa ukuran" },
      ],
      ketiadaanTakTercek: [
        { baris: 80, kalimat: `${RAHASIA} ketiadaan`, alasan: "tanpa halaman" },
      ],
    });
    // Every later card answer carries the same list.
    expect((await m.kartu(id))!.card.emas!.perluDilihat).toEqual(daftar);
    expect(
      (await m.kartu(id, "baca", { dokumen: "laporan", version: versi }))!.card
        .emas!.perluDilihat,
    ).toEqual(daftar);
    // The flags hold nothing and change nothing: the report is as it was,
    // and Kirim's gate does not name them.
    expect((await m.kartu(id))!.card.emas!.baca!.versi).toBe(versi);
    expect((await m.kartu(id))!.card.emas!.kirim!.kurang.join(" ")).not.toMatch(
      /tanda|perlu dilihat/i,
    );
  });

  it("flags saved cut: the list says so, with the counts of all and the flags that were kept", async () => {
    const { id, versi } = await buka();
    // The real cutter, on flags too long for one row.
    const banyak = {
      ...UTUH,
      tanda: Array.from({ length: 4000 }, (_, i) => ({
        jenis: i % 2 ? "ketiadaan" : "profil",
        baris: i + 1,
        kalimat: `${RAHASIA} ${"kata ".repeat(120)}${i}`,
        alasan: "alasan",
      })),
    };
    const build = m.record<{ build: string }>(id, "e-cek")!.build;
    const potong = cekUntukSimpan(build, banyak);
    expect(potong.dipotong).toBe(true);
    await tulisCek(id, potong.cek, true);
    expect("perluDilihat" in (await m.kartu(id))!.card.emas!).toBe(false);
    const d = (await putus(m, id, versi, "layak"))!.card.emas!
      .perluDilihat as PerluDilihat;
    const disimpan = (potong.cek as { tanda: unknown[] }).tanda.length;
    expect(disimpan).toBeGreaterThan(0);
    expect(disimpan).toBeLessThan(4000);
    expect(d).toMatchObject({
      dipotong: true,
      jumlah: { tanda: 4000, takTercek: 1, ketiadaanTakTercek: 1 },
      tampil: disimpan,
      // A cut record keeps no sentence that could not be checked.
      takTercek: [],
      ketiadaanTakTercek: [],
    });
    expect(d.diperiksa).toMatch(/^Diperiksa: 120 kalimat;/);
    expect(d.kelompok.map((k) => k.judul)).toEqual([
      "Profil Google bertentangan dengan catatan",
      'Klaim "tidak tertulis" yang dibantah pencarian',
    ]);
    expect(d.kelompok.reduce((n, k) => n + k.tanda.length, 0)).toBe(disimpan);
  });

  it("a flags record that holds no list: said as such after the verdict, never an error", async () => {
    const { id, versi } = await buka();
    await tulisCek(id, "bukan daftar", false);
    const r = (await putus(m, id, versi, "layak"))!;
    expect(r.result).toBe("putusan_dicatat");
    expect("perluDilihat" in r.card.emas!).toBe(true);
    expect(r.card.emas!.perluDilihat).toBeNull();
  });

  // The reviewer's stronger test (review of #293, 293-N6): two different
  // flag records give the very same answers before the verdict.
  it("before the verdict, two different flag records give byte-equal answers, error answers included", async () => {
    const { id, versi } = await buka();
    const jawaban = async () => {
      const out: string[] = [];
      for (const [action, extra] of [
        ["view", {}],
        ["baca", { dokumen: "laporan", version: versi }],
        ["baca", { dokumen: "lampiran", version: "x" }],
        ["bukti", { version: "x" }],
        ["unduh", { dokumen: "laporan", version: "x" }],
        ["kirim", { version: versi }],
        ["kirim", {}],
        ["putusan", { version: "x", putusan: "layak" }],
        ["putusan", { version: versi, putusan: "mungkin" }],
        ["cetak", {}],
        ["setujui", { version: versi, nomor: 1 }],
        ["aksi-yang-tidak-ada", {}],
      ] as const)
        out.push(await (await m.tinjau(id, action, extra)).text());
      return out;
    };
    await tulisCek(id, UTUH, false);
    const a = await jawaban();
    await tulisCek(
      id,
      {
        jumlah: { tanda: 9, takTercek: 8, ketiadaanTakTercek: 7 },
        ringkas: { kalimat: 1 },
        tanda: [{ jenis: "profil", baris: 1, kalimat: "lain", alasan: "x" }],
      },
      true,
    );
    const b = await jawaban();
    expect(b).toEqual(a);
    expect(a.join("\n")).toContain('"kirim_belum"');
    expect(a.join("\n")).toContain('"putusan_gagal"');
    expect(a.join("\n")).not.toContain("perluDilihat");
    // After the verdict they differ, as they should.
    await putus(m, id, versi, "belum");
    expect(await (await m.tinjau(id, "view")).text()).toContain(
      '"perluDilihat":{"dipotong":true',
    );
  });
});
