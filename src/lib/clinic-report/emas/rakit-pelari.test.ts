// @vitest-environment node
/**
 * PR 6a-2: every stage of one whole gold recipe run, from this module, is
 * byte for byte what the local runner at 31c9d99 gives on the same
 * answers. The order is the synthetic one ("Melati Dental",
 * `kasus-sintetis.test-helper.ts`); the answers are the made-up ones of
 * `jawaban-tiruan.test-helper.ts`, with a real request line ("MINTA:"), a
 * count on the sheet the checker flags (so the one correction is called),
 * and every case the assembly handles; a second run adds a writer's own
 * profile table and a footnote label with two texts in two parts
 * (`jawabanTiruanLagi`).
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
 *
 * One deliberate difference: the box sentence the founder reworded on 11
 * December 2026 (`LABEL_11_DES`). The report files that hold the box are
 * pinned with his words; with the runner's old words put back, every file
 * is the runner's again.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import { jawabanTiruan, jawabanTiruanLagi } from "./jawaban-tiruan.test-helper";
import {
  berkasJalur,
  denganLabel31c9d99,
  jalurBayar,
} from "./jalur.test-helper";
import { kasusDariBaris, kasusDariBeku, type KasusEmas } from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
  simpanBeku,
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

/**
 * The runner's run at 31c9d99 on the same order with the answers of
 * `jawabanTiruanLagi` (a writer's own profile table, and one footnote
 * label with two texts in each of two parts; review 122, 288-N4): the
 * stage files that differ from the first run. Every other file is the
 * first run's.
 */
const SHA_PELARI_31C9D99_LAGI: Readonly<Record<string, string>> = {
  "prompt/11-naskah-3.txt":
    "5521babd68b8c9887721e38f35cbf916253912a167a43904c16fe4db7716120a",
  "prompt/12-naskah-4.txt":
    "eb6e270dabe923a0347532bd91d965fdb42540f032c6b67ef5438f363ba6915b",
  "prompt/13-naskah-5.txt":
    "78ced58a6c9290ce5bb76bfcd0af1cb96e4abdf6bf2b7decd3b4a8abf6fb0f38",
  "prompt/14-sunting-1.txt":
    "55031fb1a30a9e80b9d487052535b14b5f3dc9d361cea62c80c23f6d68b723c9",
  "prompt/15-sunting-2.txt":
    "359de2cb880519239baf9446d921f19aa8f2431cc7bd4e6f9c64a1a5702a0e1a",
  "draf.md": "5d45df851d84e47ae84f0ec063c408ffc70806fbf08ecd30dbd25d8d44c5d54f",
  "draf-disunting.md":
    "410d5f82ef0d5ba9d157356d1830028a8fd068725e82a2d0ca44859afad8a687",
  "laporan.md":
    "810e0f2eedef109e5abda915119d42ceead481a2b36fc2aacde1efbb0fbd719d",
  "laporan-isi.md":
    "f1075af6622dd856c3cf4e1e4d093f788a93791ccf75705a16711513b38b041d",
  "laporan.json":
    "e76776853d7e3e3fdffd792272faa1d7ef28396df4536a5ca0005cb84539817f",
  "perlu-dilihat.json":
    "b15aa2d55c849030e8dfa985bc5a80afad80ba7ec16cc00bd8fa80f7eb15050d",
  "perlu-dilihat.md":
    "77f6ebf91cd627c24b195aa6d995f844894e6c4d108d09b6473ea118fde2f14a",
};

/**
 * The files that differ from the runner's at 31c9d99 only by the box
 * sentence of 11 December 2026 (`LABEL_11_DES`): the report as one text
 * and its body. The appendix, the prompts, the sheet, the draft, READY and
 * the fact checker's flags are unchanged.
 */
const SHA_LABEL_11_DES: Readonly<Record<string, string>> = {
  "laporan.md":
    "1820ca703fb0c2c9d0e41e3dde6d26cd8ae86c2d944114af803ec48fc43ebae5",
  "laporan-isi.md":
    "0505c43cc2072d2f124a1ad4ff654ff8be3526ac6634354a18bc65a5ab3f5079",
};

/** The same two files for the run with `jawabanTiruanLagi`. */
const SHA_LABEL_11_DES_LAGI: Readonly<Record<string, string>> = {
  "laporan.md":
    "4b7549597b103ab08194109bb9d89ce7af091cf89ff999c7a573a355040907a2",
  "laporan-isi.md":
    "3a90d1f4954bee3277167b62b73f511103030f9f02ef590bd6bfa4ccd110f701",
};

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** The pins with some files' hashes replaced. */
const dengan = (
  pins: ReadonlyArray<readonly [string, string]>,
  ...ganti: Array<Readonly<Record<string, string>>>
) =>
  pins.map(
    ([nama, s]) =>
      [nama, ganti.reduce((akhir, g) => g[nama] ?? akhir, s)] as const,
  );

const tahap = (
  k: KasusEmas,
  jawaban = jawabanTiruan,
  ubah = (t: string) => t,
) => {
  const jawab = jawaban(k);
  return berkasJalur(
    jalurBayar(k, (langkah) => {
      const t = jawab[langkah];
      if (t === undefined) throw new Error(`tidak ada jawaban ${langkah}`);
      return t;
    }),
  ).map((b) => [b.nama, sha(ubah(b.teks))] as const);
};

describe("every stage equals the runner's at 31c9d99, but for the box sentence of 11 December (synthetic order, made-up answers)", () => {
  it("from the records", () => {
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      baris: barisSintetis,
    });
    expect(tahap(k)).toEqual(dengan(SHA_PELARI_31C9D99, SHA_LABEL_11_DES));
    // The runner's old words put back: every file is the runner's.
    expect(tahap(k, jawabanTiruan, denganLabel31c9d99)).toEqual(
      SHA_PELARI_31C9D99,
    );
  });

  it("with a writer's own profile table, and a footnote label with two texts in two parts (288-N4)", () => {
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      baris: barisSintetis,
    });
    expect(tahap(k, jawabanTiruanLagi)).toEqual(
      dengan(
        SHA_PELARI_31C9D99,
        SHA_PELARI_31C9D99_LAGI,
        SHA_LABEL_11_DES_LAGI,
      ),
    );
    expect(tahap(k, jawabanTiruanLagi, denganLabel31c9d99)).toEqual(
      dengan(SHA_PELARI_31C9D99, SHA_PELARI_31C9D99_LAGI),
    );
    // What those files hold, as the runner wrote it: the writer's table is
    // taken out for code's, and the draft's two equal notes both stay,
    // ahead of the assembly's own.
    const h = jalurBayar(k, (langkah) => jawabanTiruanLagi(k)[langkah]);
    const sama =
      "label catatan kaki [^5] punya 2 isi di satu bagian tulisan: tiap rujukan diikat ke isi sesudahnya";
    expect(h.catatanNaskah).toEqual([
      sama,
      sama,
      "1 rujukan catatan kaki tanpa isi di bagian tulisannya sendiri dibuang ([^2])",
    ]);
    expect(h.laporan.catatanRakit.slice(0, 3)).toEqual(h.catatanNaskah);
    expect(h.laporan.catatanRakit).toContain(
      "tabel profil buatan penulis (4 baris) dibuang: tabel kode yang dipakai",
    );
    expect(h.laporan.isi).not.toContain("Rating Google");
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("from the frozen case in D1", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nuave-emas-rakit-"));
    const d1 = openFileD1(join(dir, "rakit.sqlite"));
    try {
      await simpanBeku(d1.db);
      const k = await kasusDariBeku(d1.db, {
        orderId: ORDER_SINTETIS,
        intake: INTAKE_SINTETIS,
        startedAt: MULAI_SINTETIS,
      });
      expect(tahap(k)).toEqual(dengan(SHA_PELARI_31C9D99, SHA_LABEL_11_DES));
      expect(tahap(k, jawabanTiruan, denganLabel31c9d99)).toEqual(
        SHA_PELARI_31C9D99,
      );
    } finally {
      d1.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
