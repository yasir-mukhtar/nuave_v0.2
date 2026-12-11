// @vitest-environment node
/**
 * PR 6a-2: every stage of one whole gold recipe run, from this module, is
 * byte for byte what the local runner at 31c9d99 gives on the same
 * answers. The order is the synthetic one ("Melati Dental",
 * `kasus-sintetis.test-helper.ts`); the answers are the made-up ones of
 * `jawaban-tiruan.test-helper.ts`, with a real request line ("MINTA:"), a
 * count on the sheet the checker flags (so the one correction is called),
 * and every case the assembly handles.
 *
 * The runner side: one paid run (`jalankanResep`) at 31c9d99 whose model
 * is a stand-in that gives each step its made-up answer (spend book and
 * answer folder temporary, nothing called); each stage written as a file:
 * the 15 prompts, the plan, the mock-up's pick, the sheet before and after
 * the correction with the checker's flags and the correction's result,
 * the sheet the writer reads, the draft and the edited draft with the
 * editor's result, the report as one text and as its body and appendix,
 * what the assembly did, READY, and the fact checker's flags. The same
 * files from the export folders of Nirmala and Orange are compared in
 * `scripts/clinic-replay/emas-rakit.spec.ts`.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import { caseFingerprint } from "../fakta-case";
import { putRecord } from "../records";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { berkasJalur, jalurBayar } from "./jalur.test-helper";
import {
  JENIS_KASUS,
  kasusDariBaris,
  kasusDariBeku,
  type KasusEmas,
} from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";

/** The SHA-256 of every stage file of the runner's run at 31c9d99. */
const SHA_PELARI_31C9D99: ReadonlyArray<readonly [string, string]> = [
  [
    "prompt/01-rencana.txt",
    "a46dea26ba184ab59c880ad290088413ed0d2ca6276aaa845d16d2fc1dc31aa4",
  ],
  [
    "prompt/02-temuan-1.txt",
    "29806d8ecddb7b3f51e011c87f37b32a2456ed0a8dd93bcf665cee6e53e0e07e",
  ],
  [
    "prompt/03-temuan-2.txt",
    "29efecefb77921bfa38f24ffad74749797f971a72395f35ead01de2837a45990",
  ],
  [
    "prompt/04-pembanding.txt",
    "9d5e58953bc08c249ecda49530c3325b54970661c14ebfa1a16241bc9de22733",
  ],
  [
    "prompt/05-saran.txt",
    "2a04f3441f683d892a465c832674b38d171e4c2a18375c7c16a572ca52588689",
  ],
  [
    "prompt/06-tutup.txt",
    "40ca771e8e9faf78969b6d15303acfe9c8b1c52f5aba31278a1ca992abbbb339",
  ],
  [
    "prompt/07-cerita.txt",
    "bf52b417e922219115fcc54ae1b1d545b7047912699df58bfe46a821521b32e4",
  ],
  [
    "prompt/08-koreksi-lembar.txt",
    "38257d0ff3355decb6fd9bbfa6595bafa795b924fc11e827ba399f3aa2a30194",
  ],
  [
    "prompt/09-naskah-1.txt",
    "ddb9e66caba496b2f92cbd3a12031dc5a28239822c4a3ae2ac77a8088bab49f3",
  ],
  [
    "prompt/10-naskah-2.txt",
    "7d63d191a5c9559e07b6740ead22ab72ef994b366cf7375b7a9eea00b61bbdb0",
  ],
  [
    "prompt/11-naskah-3.txt",
    "5ab2f53d95312cd1b3af7497fda98ef59eac67ef9711ede9192e5e89da2088fb",
  ],
  [
    "prompt/12-naskah-4.txt",
    "7d5dbb84f26aaa1be6cf6b4e2d942635d19bb556d5178fdedcce51abfeda42bf",
  ],
  [
    "prompt/13-naskah-5.txt",
    "7de3d6771f17502f48eb80225553b189cf5a5f953d4bb73a9235fa99973d5cb9",
  ],
  [
    "prompt/14-sunting-1.txt",
    "1a30e73eb221cce66804e34532be6b906a14996a747fc8f065b3db1f03ed2c7c",
  ],
  [
    "prompt/15-sunting-2.txt",
    "eda66965d975f6aa254e6fb4a6462dc8922b97b6973130e34398189a1c051f6a",
  ],
  [
    "rencana.md",
    "b5857a0a5d2605e304fc4484db842a07fbdaa1d9a937214d7068531e0bfb704d",
  ],
  [
    "gambar.json",
    "5e105dffd4e7953730e0636b43a2dafd75c7ed9e76fabd1f9ed5547b5a78fc56",
  ],
  [
    "lembar-awal.md",
    "096a05744129471a5f01d6c02b7e3fd47ef21389b4d138eff9214005cec6db02",
  ],
  [
    "tanda-lembar.json",
    "23e0792a15fc804e844972d01669d9f909186b61d7f9d862fa058f93d2c997db",
  ],
  [
    "koreksi.json",
    "c492505e78f4a3b3c4e51c96da9680b6e51257ccbf975687235cb2301477ee64",
  ],
  [
    "lembar-temuan.md",
    "91877215825be8f1f9d24a1be6f7309996c8306d4c4d8b990979fe5ec2891e75",
  ],
  [
    "lembar-penulis.md",
    "900f42cd3687870803bfde148cd75a4ee93b7fb802d03dba61cabb2248e46678",
  ],
  [
    "draf.md",
    "21970a08fd3f49a283ea1449dcb78f247f0d7c259b7bb92688b4e3ba0d5350d6",
  ],
  [
    "draf-disunting.md",
    "37c8e370d903839f909f96b04a1caa819311b466edd6142a765fb080ac007ee3",
  ],
  [
    "suntingan.json",
    "763640deac3f07e680c3b4d0a8d71157e391b5c5dff25437d9b2846ed163fdb9",
  ],
  [
    "laporan.md",
    "9fc2c25bad079ead80a8e003b7b6d3ff87a2ae76023a04d208b008ae6f1d0118",
  ],
  [
    "laporan-isi.md",
    "a1b29a30a6e9824d02346683b4a7005399fffd6013c1368171a5e21129236989",
  ],
  [
    "lampiran.md",
    "dd098535d61d4d7e172f23a2c6583a57c36001ef81cd42c363b5195b8d50441d",
  ],
  [
    "laporan.json",
    "c2792c126093c5c99b60df8d65422a8126440064e16bc43802baf73fe92b9d43",
  ],
  [
    "siap.json",
    "09722c3a5ff6ac5169950b4c594614bc98fee92be36df3abb897900d94731cca",
  ],
  [
    "perlu-dilihat.json",
    "91f5874e589a0a2063b8bb618522536999326cb19f5bee7cb1daecbec72b217d",
  ],
  [
    "perlu-dilihat.md",
    "072c2a75b37370bf7bc12d209c5f7531bd4452cdea27f6148738cf1e27f24c48",
  ],
];

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const tahap = (k: KasusEmas) => {
  const jawab = jawabanTiruan(k);
  return berkasJalur(
    jalurBayar(k, (langkah) => {
      const t = jawab[langkah];
      if (t === undefined) throw new Error(`tidak ada jawaban ${langkah}`);
      return t;
    }),
  ).map((b) => [b.nama, sha(b.teks)] as const);
};

describe("every stage equals the runner's at 31c9d99 (synthetic order, made-up answers)", () => {
  it("from the records", () => {
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      baris: barisSintetis,
    });
    expect(tahap(k)).toEqual(SHA_PELARI_31C9D99);
  });

  it("from the frozen case in D1", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nuave-emas-rakit-"));
    const d1 = openFileD1(join(dir, "rakit.sqlite"));
    try {
      for (const kind of JENIS_KASUS)
        for (const r of barisSintetis(kind))
          await d1.db
            .prepare(
              `INSERT INTO clinic_records
                 (order_id, kind, item, body, cost_usd, ms, created_at)
               VALUES (?1, ?2, ?3, ?4, 0, 0, ?5)`,
            )
            .bind(ORDER_SINTETIS, kind, r.item, r.body, r.created_at)
            .run();
      const now = new Date("2026-12-02T00:00:00.000Z");
      await putRecord(d1.db, {
        orderId: ORDER_SINTETIS,
        kind: "case-frozen",
        body: await caseFingerprint(d1.db, ORDER_SINTETIS, now),
        now,
      });
      const k = await kasusDariBeku(d1.db, {
        orderId: ORDER_SINTETIS,
        intake: INTAKE_SINTETIS,
      });
      expect(tahap(k)).toEqual(SHA_PELARI_31C9D99);
    } finally {
      d1.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
