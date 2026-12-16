import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { clinicArea } from "../../src/lib/clinic-report/areas";
import { clinicIntakeJson } from "../../src/lib/clinic-report/intake";
import { assembleReportHtml, buildLaporanDasarHtml, computeRecheckDates } from "./assemble";
import { createBlindPackage, normalizeForBlindRead } from "./blind";
import {
  buildCaseArtifacts,
  MAX_CASE_PACK_BYTES,
  stripRepeatedNavigation,
} from "./case-pack";
import { validateCardReport } from "./guard";
import {
  OPUS_MODEL,
  PreSendError,
  UncertainCallError,
  type ModelClient,
} from "./models";
import {
  convertPageJsonToNdjson,
  CutRecordError,
  sanitizeOrderJsonText,
} from "./prepare";
import {
  MAX_EVIDENCE_IDS,
  sliceEvidenceForStep2,
  type CardReportJson,
} from "./prompts";
import {
  createMemoryR2Client,
  createR2Client,
  LEDGER_KEY,
  readLedgerStrict,
  updateLedgerEntry,
  type MemoryR2Client,
} from "./r2";
import { runPocOrder, STEP1_MAX_TOKENS, STEP2_MAX_TOKENS } from "./runner";

const originalFetch = globalThis.fetch;
const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

beforeAll(() => {
  globalThis.fetch = vi.fn(async () => {
    throw new Error("Network fetch diblokir pada uji offline poc.spec.ts.");
  }) as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function wrapWrangler(results: unknown[]): string {
  return JSON.stringify([{ results, success: true }]);
}

/** Synthetic clinic export fixture (zero real clinic data). */
function writeSyntheticExport(
  exportDir: string,
  opts: {
    orderId: string;
    pageCount: number;
    pageHtmlChars: number;
    withRecipePages?: boolean;
    withCutRow?: boolean;
  },
): void {
  mkdirSync(exportDir, { recursive: true });
  const now = "2026-12-05T03:00:00Z";
  const website = "https://klinik-sintetis.example";

  writeFileSync(
    join(exportDir, "order.json"),
    wrapWrangler([
      {
        id: opts.orderId,
        business_name: "Klinik Gigi Sintetis",
        website,
        started_at: now,
        email: "rahasia-pembeli@contoh.invalid",
        link_hash: "tok-rahasia-123",
        paid_amount_idr: 249000,
        intake_json: clinicIntakeJson({
          name: "Klinik Gigi Sintetis",
          website,
          area: clinicArea("bogor")!,
          recipe: "emas",
          answers: {
            services: ["Behel", "Scaling"],
            decision: {
              choice: "Memasang iklan",
              note: "Perlu pasang iklan atau lengkapi halaman behel dulu?",
            },
          },
        }),
      },
    ]),
    "utf8",
  );

  writeFileSync(
    join(exportDir, "questions.json"),
    wrapWrangler([
      {
        item: "all",
        created_at: now,
        body: JSON.stringify({
          questions: [
            { code: "H1", text: "biaya scaling gigi di Kota Contoh", named: false },
            { code: "P1", text: "tempat pasang behel di Kota Contoh", named: false },
            { code: "N1", text: "harga behel di Klinik Gigi Sintetis", named: true },
            { code: "N2", text: "jam buka Klinik Gigi Sintetis", named: true },
          ],
        }),
      },
    ]),
    "utf8",
  );

  const cgLongLead =
    "Berikut gambaran umum perawatan gigi di Kota Contoh bagi calon pasien yang sedang membandingkan biaya layanan sebelum berkunjung ke klinik terdekat. ".repeat(
      3,
    );
  const cgH1Body = [
    cgLongLead,
    "| Klinik | Tarif Scaling |",
    "| --- | --- |",
    "| Klinik Hemat Contoh | Rp250.000 |",
    "| Klinik Gigi Sintetis | Rp720.000 |",
    "Untuk pilihan terjangkau, rekomendasi utama adalah Klinik Hemat Contoh (Rp250.000).",
  ].join("\n");

  const cgN1Body =
    "Biaya pasang behel di Klinik Gigi Sintetis dikutip mulai Rp11.500.000 menurut portal berita lokal.";
  const cgN2Body =
    "Ada perbedaan jadwal antara website resmi (08.00–21.00) dan Google Maps (09.00–20.00). Sebaiknya konfirmasi sebelum datang.";
  const cgP1Body =
    "Saya akan prioritaskan klinik dengan dokter spesialis ortodonti dan rincian cicilan terbuka. Klinik Pesaing Utama menyediakan cicilan lewat Kartu Bank Contoh dan PayLater Contoh.";

  writeFileSync(
    join(exportDir, "ask-chatgpt.json"),
    wrapWrangler([
      {
        item: "H1-1",
        created_at: now,
        body: JSON.stringify({
          result: {
            markdown: cgH1Body,
            sources: [{ url: "https://pesaing-hemat.example/scaling" }],
          },
        }),
      },
      {
        item: "P1-1",
        created_at: now,
        body: JSON.stringify({
          result: {
            markdown: cgP1Body,
            sources: [{ url: "https://pesaing-utama.example/behel" }],
          },
        }),
      },
      {
        item: "N1-1",
        created_at: now,
        body: JSON.stringify({
          result: {
            markdown: cgN1Body,
            sources: [{ url: "https://portal-berita.example/daftar-behel" }],
          },
        }),
      },
      {
        item: "N2-1",
        created_at: now,
        body: JSON.stringify({
          result: {
            markdown: cgN2Body,
            sources: [{ url: `${website}/kontak` }],
          },
        }),
      },
    ]),
    "utf8",
  );

  writeFileSync(
    join(exportDir, "ask-google.json"),
    wrapWrangler([
      {
        item: "H1-1",
        created_at: now,
        body: JSON.stringify({
          result: {
            items: [
              {
                type: "ai_overview",
                markdown: "Daftar tarif scaling: Klinik Hemat Contoh Rp250.000 dan Klinik Gigi Sintetis Rp720.000.",
                references: [],
              },
            ],
          },
        }),
      },
      { item: "P1-1", created_at: now, body: JSON.stringify({ result: { items: [] } }) },
      {
        item: "N1-1",
        created_at: now,
        body: JSON.stringify({
          result: {
            items: [
              {
                type: "ai_overview",
                markdown:
                  "Estimasi biaya pasang behel di Klinik Gigi Sintetis mulai dari Rp11.500.000, sementara RS Pembanding Contoh mulai Rp6.200.000.",
                references: [{ url: "https://portal-berita.example/daftar-behel" }],
              },
            ],
          },
        }),
      },
      { item: "N2-1", created_at: now, body: JSON.stringify({ result: { items: [] } }) },
    ]),
    "utf8",
  );

  writeFileSync(
    join(exportDir, "brands.json"),
    wrapWrangler([
      {
        item: "all",
        created_at: now,
        body: JSON.stringify({
          own: "\\bKlinik Gigi Sintetis\\b",
          brands: [
            { brand: "Klinik Gigi Sintetis", pattern: "\\bKlinik Gigi Sintetis\\b" },
            { brand: "Klinik Hemat Contoh", pattern: "\\bKlinik Hemat Contoh\\b" },
            { brand: "Klinik Pesaing Utama", pattern: "\\bKlinik Pesaing Utama\\b" },
          ],
        }),
      },
    ]),
    "utf8",
  );

  writeFileSync(
    join(exportDir, "profiles.json"),
    wrapWrangler([
      {
        item: "all",
        created_at: now,
        body: JSON.stringify([
          {
            name: "Klinik Gigi Sintetis",
            own: true,
            profile: {
              title: "Klinik Gigi Sintetis",
              category: "Klinik Gigi",
              address: "Jl. Contoh No. 1, Kota Contoh",
              description: "Klinik gigi keluarga di Kota Contoh dengan layanan tambal dan cabut gigi.",
              rating: { value: 4.8, votes_count: 185 },
              work_time: {
                work_hours: {
                  timetable: {
                    monday: [{ open: { hour: 9, minute: 0 }, close: { hour: 20, minute: 0 } }],
                    sunday: [],
                  },
                },
              },
            },
          },
          {
            name: "Klinik Pesaing Utama",
            own: false,
            profile: {
              title: "Klinik Pesaing Utama",
              category: "Klinik Gigi",
              rating: { value: 4.9, votes_count: 1420 },
            },
          },
        ]),
      },
    ]),
    "utf8",
  );

  writeFileSync(
    join(exportDir, "site-map.json"),
    wrapWrangler([
      {
        item: "all",
        created_at: now,
        body: JSON.stringify({
          pages: [
            `${website}/`,
            `${website}/layanan/pasang-behel`,
            `${website}/blog/tips-behel`,
            `${website}/dokter/drg-budi`,
          ],
        }),
      },
    ]),
    "utf8",
  );

  if (opts.withRecipePages !== false) {
    const nav = "Beranda\nTentang Kami\nLayanan\nHubungi Kami\n";
    const newsPrefix = "Daftar harga perawatan gigi di berbagai kota lainnya. ".repeat(140);
    const newsPage =
      `Terbit 12 Oktober 2023\nPortal Berita Contoh merangkum tarif perawatan gigi.\n${newsPrefix}\n` +
      `Wilayah Kota Contoh: Klinik Gigi Sintetis mulai dari Rp11.500.000, sedangkan Klinik Hemat Contoh mulai Rp3.100.000.\n`;
    const ownBehelPage = `${nav}Pasang Behel Klinik Gigi Sintetis buka Senin sampai Jumat 08.00–21.00. Hubungi kami untuk konsultasi perawatan behel di Kota Contoh. `.repeat(
      4,
    );
    const ownScalingPage = `${nav}Layanan scaling gigi Klinik Gigi Sintetis di Kota Contoh buka 08.00–21.00. Hubungi resepsionis untuk info jadwal dokter. `.repeat(
      4,
    );
    const compBehelPage =
      "Klinik Pesaing Utama Kota Contoh. Angka tersebut kisaran, bukan harga pasti: biaya akhir bergantung pada kondisi gigi saat pemeriksaan. Tersedia cicilan melalui Kartu Bank Contoh dan PayLater Contoh. ".repeat(
        3,
      );

    writeFileSync(
      join(exportDir, "recipe-pages.json"),
      wrapWrangler([
        {
          item: "all",
          created_at: now,
          body: JSON.stringify({
            urls: [
              `${website}/layanan/pasang-behel`,
              `${website}/layanan/scaling`,
              "https://portal-berita.example/daftar-behel",
              "https://pesaing-utama.example/behel",
            ],
          }),
        },
      ]),
      "utf8",
    );
    writeFileSync(
      join(exportDir, "recipe-page.json"),
      wrapWrangler([
        { item: `${website}/layanan/pasang-behel`, created_at: now, body: JSON.stringify({ markdown: ownBehelPage }) },
        { item: `${website}/layanan/scaling`, created_at: now, body: JSON.stringify({ markdown: ownScalingPage }) },
        { item: "https://portal-berita.example/daftar-behel", created_at: now, body: JSON.stringify({ markdown: newsPage }) },
        { item: "https://pesaing-utama.example/behel", created_at: now, body: JSON.stringify({ markdown: compBehelPage }) },
      ]),
      "utf8",
    );
  }

  const htmlPad = `<div class="decor">${"<!-- padding html -->".repeat(Math.max(1, Math.ceil(opts.pageHtmlChars / 21)))}</div>`;
  const pageRows = Array.from({ length: opts.pageCount }, (_, idx) => ({
    item: `page-${idx + 1}`,
    created_at: now,
    body:
      opts.withCutRow && idx === 0
        ? '{"cut":true,"start":"truncated"}'
        : JSON.stringify({
            url: `${website}/halaman-${idx + 1}`,
            plain: `<html><body>${htmlPad}<main><h1>Halaman ${idx + 1}</h1><p>Informasi perawatan gigi di Kota Contoh dengan tarif scaling Rp250.000 dan konsultasi dokter gigi umum serta spesialis ortodonti untuk pemasangan behel, pembersihan karang gigi, tambal gigi estetis, dan perawatan gigi anak di lingkungan yang nyaman.</p><p>Jadwal operasional klinik buka Senin sampai Jumat pukul 08.00 sampai 21.00 serta Sabtu pukul 08.00 sampai 18.00 untuk melayani seluruh pasien keluarga di wilayah Kota Contoh dan sekitarnya dengan pendaftaran mudah.</p></main></body></html>`,
          }),
  }));
  writeFileSync(join(exportDir, "page.json"), wrapWrangler(pageRows), "utf8");
}

function buildValidSyntheticReport(): CardReportJson {
  return {
    sampul: {
      judul: "ChatGPT dan Google mengenal Klinik Gigi Sintetis, tetapi info harga bukan berasal dari website klinik.",
      ringkasan:
        "Karena halaman layanan belum memuat kisaran biaya, AI mengambil tarif lama Rp11.500.000 dari portal berita lokal. Lengkapi halaman resmi agar AI punya rujukan langsung dari klinik Anda.",
      keputusan: {
        pertanyaan: "Perlu pasang iklan atau lengkapi halaman behel dulu?",
        jawaban: "Lengkapi dulu halaman behel Anda, baru pertimbangkan untuk memasang iklan.",
        alasan: "Iklan sekarang akan membawa calon pasien ke halaman yang belum menjelaskan kisaran biaya.",
      },
    },
    temuan: [
      {
        id: "harga-behel",
        labelKartu: "Harga behel yang dilihat pasien",
        judul: "Di Google, biaya pasang behel tertulis mulai Rp11.500.000 karena AI mengutip portal berita tahun 2023.",
        blok: "kutipan_jejak",
        kutipan: {
          buktiId: "G-N1-1",
          sumberJenis: "google",
          labelSumber: "Rangkuman AI Google untuk pencarian harga behel",
          kutipan:
            "Estimasi biaya pasang behel di Klinik Gigi Sintetis mulai dari Rp11.500.000, sementara RS Pembanding Contoh mulai Rp6.200.000.",
          sorot: "Rp11.500.000",
        },
        pengantar: "Halaman behel di website Anda belum mencantumkan gambaran tarif sehingga AI memakai portal berita luar.",
        jejak: [
          {
            waktu: "12 Oktober 2023",
            teks: "Portal berita online memuat daftar harga di Kota Contoh dengan tarif Klinik Gigi Sintetis mulai Rp11.500.000.",
          },
          {
            waktu: "5 Desember 2026",
            teks: "Angka Rp11.500.000 masih tampil berdampingan dengan RS Pembanding Contoh Rp6.200.000.",
          },
        ],
        bandingHarga: {
          judul: "Perbandingan tarif di kotak rangkuman AI Google",
          satuan: "rp",
          item: [
            { nama: "Klinik Gigi Sintetis", nilai: 11500000, milikKlinik: true },
            { nama: "RS Pembanding Contoh", nilai: 6200000 },
          ],
        },
      },
      {
        id: "scaling",
        labelKartu: "Kemunculan di tabel tarif",
        judul: "Muncul di tabel tarif belum menguntungkan bila klinik tercatat sebagai tarif termahal.",
        blok: "ubin_dan_batang",
        grafik: {
          judul: "Daftar tarif scaling pada jawaban ChatGPT",
          satuan: "rp",
          item: [
            { nama: "Klinik Hemat Contoh", nilai: 250000 },
            { nama: "Klinik Gigi Sintetis", nilai: 720000, milikKlinik: true },
          ],
        },
        paragraf: [
          "Pada pertanyaan biaya scaling, nama Klinik Gigi Sintetis tercatat di baris termahal Rp720.000 sementara ChatGPT merekomendasikan Klinik Hemat Contoh dengan tarif Rp250.000.",
        ],
      },
      {
        id: "jam-buka",
        labelKartu: "Perbedaan jam buka",
        judul: "Perbedaan jam buka website dan profil Google Maps membuat AI menyarankan konfirmasi dulu.",
        blok: "duel_data",
        kiri: { label: "Website Klinik", nilaiUtama: "08.00–21.00", keterangan: "Senin sampai Jumat" },
        kanan: { label: "Profil Google Maps", nilaiUtama: "09.00–20.00", keterangan: "Senin sampai Jumat" },
        kutipan: {
          buktiId: "C-N2-1",
          sumberJenis: "chatgpt",
          labelSumber: "Jawaban ChatGPT untuk jam buka",
          kutipan:
            "Ada perbedaan jadwal antara website resmi (08.00–21.00) dan Google Maps (09.00–20.00). Sebaiknya konfirmasi sebelum datang.",
        },
        paragraf: [
          "Pengaturan jam buka utama di profil Google Maps masih 09.00–20.00, padahal website Anda mencantumkan 08.00–21.00.",
        ],
        kesimpulanBawah: "Admin klinik dapat menyamakan pengaturan jam buka hari ini juga.",
        kesimpulanTenang: true,
      },
      {
        id: "cicilan",
        labelKartu: "Pesaing cicilan",
        judul: "AI mengutamakan klinik yang mencantumkan pilihan pembayaran cicilan secara terbuka.",
        blok: "kutipan_dan_banding",
        kutipanBesar: {
          buktiId: "C-P1-1",
          labelSumber: "Pertimbangan ChatGPT untuk tempat pasang behel",
          kutipan:
            "Saya akan prioritaskan klinik dengan dokter spesialis ortodonti dan rincian cicilan terbuka.",
        },
        ukuran: [
          { status: "ok", judul: "Jadwal jelas", keterangan: "Tercantum di website." },
          { status: "no", judul: "Kisaran harga", keterangan: "Belum ada di halaman behel." },
          { status: "mid", judul: "Cicilan", keterangan: "Belum menyebut pilihan cicilan." },
        ],
        tabelBanding: {
          kolom: ["Klinik", "Yang Tertulis di Website Klinik", "Yang Muncul di Jawaban ChatGPT"],
          baris: [
            {
              klinik: "Klinik Pesaing Utama",
              teksWebsite: "“Tersedia cicilan melalui Kartu Bank Contoh dan PayLater Contoh.”",
              teksAi: "Dikutip langsung beserta pilihan cicilannya.",
              buktiWebsiteId: "H-4",
            },
          ],
        },
        paragraf: ["Klinik Pesaing Utama mencantumkan jenis cicilan secara terbuka sehingga langsung dikutip AI."],
      },
    ],
    akurasi: {
      judul: "Informasi yang kosong diisi AI dari luar website klinik.",
      baris: [
        {
          infoAi: "Behel mulai Rp11.500.000",
          faktaKlinik: "Halaman behel belum memuat gambaran harga",
          status: "no",
          labelStatus: "Mengambil artikel luar",
        },
        {
          infoAi: "Rating 4,8 (185 ulasan)",
          faktaKlinik: "Sesuai dengan profil Google Maps klinik",
          status: "ok",
          labelStatus: "Sudah sesuai",
        },
      ],
    },
    prioritas: {
      judul: "Tiga langkah perbaikan yang dapat dikerjakan tim klinik sendiri.",
      langkah: [
        {
          judul: "Lengkapi halaman pasang behel dengan kisaran harga dan pilihan pembayaran cicilan",
          tag: ["Pengelola website", "1 sampai 2 hari kerja"],
          paragraf: [
            "Cantumkan kisaran biaya awal yang disertai keterangan medis singkat seperti cara Klinik Pesaing Utama.",
          ],
          kutipanPesaing: {
            buktiId: "H-4",
            sumberJenis: "site",
            labelSumber: "Keterangan di halaman website Klinik Pesaing Utama",
            kutipan:
              "Angka tersebut kisaran, bukan harga pasti: biaya akhir bergantung pada kondisi gigi saat pemeriksaan.",
          },
          kotakSiapPakai: {
            label: "Contoh kalimat siap pasang",
            teks: "Biaya pasang behel mulai <mark>Rp5.000.000</mark> dengan cicilan hingga <mark>12 bulan</mark> melalui <mark>PayLater Contoh</mark>.",
            punyaContohAngka: true,
          },
        },
        {
          judul: "Samakan jam buka di profil Google Maps dengan website",
          tag: ["Admin klinik", "10 menit"],
          paragraf: [
            "Perbarui pengaturan jam buka di profil Google Maps klinik (Profil Bisnis Google) agar seragam.",
          ],
          kotakSiapPakai: {
            label: "Contoh jam buka",
            teks: "Buka Senin sampai Jumat pukul 08.00–21.00 WIB.",
          },
        },
        {
          judul: "Tambahkan kata kunci layanan behel di deskripsi Google Maps",
          tag: ["Admin klinik", "1 hari kerja"],
          paragraf: [
            "Deskripsi profil Google Maps saat ini belum memuat layanan pasang behel.",
          ],
        },
      ],
    },
    ditunda: {
      judul: "Tiga langkah yang sebaiknya ditunda dulu.",
      butir: [
        {
          judul: "Memasang iklan Google untuk behel",
          penjelasan: "Tahan dulu sampai halaman behel memuat kisaran biaya yang jelas.",
        },
        {
          judul: "Membuat artikel blog baru",
          penjelasan: "Website sudah memiliki halaman blog yang tidak dikutip AI.",
        },
        {
          judul: "Mengejar jumlah ulasan pesaing besar",
          penjelasan: "Selisih 185 dibanding 1.420 ulasan tidak perlu dikejar terburu-buru.",
        },
      ],
    },
    cekUlang: {
      judul: "Jadwal pengecekan ulang enam minggu ke depan.",
      linimasa: [
        { waktu: "Hari ini", teks: "Samakan jam buka di profil Google Maps." },
        { waktu: "Minggu ke-1 dan ke-2", teks: "Pasang kisaran harga di website." },
        { waktu: "Minggu ke-6", teks: "Cek ulang pertanyaan utama di bawah ini.", utama: true },
        { waktu: "Setelah cek ulang", teks: "Baru pertimbangkan untuk memasang iklan." },
      ],
      baris: [
        {
          kodePertanyaan: "N1",
          jawabanSaatIni: "Tertulis mulai Rp11.500.000 di Google",
          tandaBerhasil: "AI mulai mengutip kisaran harga dari website klinik.",
        },
        {
          kodePertanyaan: "N2",
          jawabanSaatIni: "Muncul dua versi jam buka",
          tandaBerhasil: "Hanya muncul satu jadwal yang seragam.",
        },
      ],
    },
  };
}

function seedR2WithCase(
  orderId: string,
  caseDir: string,
  limitUsd = 3.0,
): MemoryR2Client {
  return createMemoryR2Client({
    [LEDGER_KEY]: JSON.stringify({ limitUsd, entries: [] }),
    [`cases/${orderId}/case-pack.json`]: readFileSync(join(caseDir, "case-pack.json"), "utf8"),
    [`cases/${orderId}/evidence-store.json`]: readFileSync(join(caseDir, "evidence-store.json"), "utf8"),
    [`cases/${orderId}/cek-kasus.json`]: readFileSync(join(caseDir, "cek-kasus.json"), "utf8"),
  });
}

describe("Tahap 1 — Bahan bukti v2, streaming 20 MB, sanitasi PII, dan sambungan pages-clean", () => {
  it("menghapus kolom PII order.json, mengonversi page.json 20 MB, menyambungkan pages-clean tanpa recipe-pages, dan mengekstrak sinyal lengkap", async () => {
    const work = makeTempDir("nuave-poc-v2-");
    const exportDir = join(work, "export");
    const outDir = join(work, "case");
    writeSyntheticExport(exportDir, {
      orderId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      pageCount: 58,
      pageHtmlChars: 370_000,
      withRecipePages: true,
    });

    const sanitized = sanitizeOrderJsonText(readFileSync(join(exportDir, "order.json"), "utf8"));
    expect(sanitized).not.toContain("rahasia-pembeli@contoh.invalid");
    expect(sanitized).not.toContain("tok-rahasia-123");
    writeFileSync(join(exportDir, "order.json"), sanitized, "utf8");

    const pageJsonBytes = readFileSync(join(exportDir, "page.json")).byteLength;
    expect(pageJsonBytes).toBeGreaterThan(20 * 1024 * 1024);

    const ndjsonPath = join(exportDir, "pages-clean.ndjson");
    const conv = await convertPageJsonToNdjson(join(exportDir, "page.json"), ndjsonPath);
    expect(conv.pages).toBe(58);

    const built = await buildCaseArtifacts({ exportDir, outDir });
    expect(built.casePackBytes).toBeLessThanOrEqual(MAX_CASE_PACK_BYTES);
    expect(built.casePack.siteMapPaths).toContain("/blog/tips-behel");
    expect(built.casePack.siteMapPaths).toContain("/dokter/drg-budi");
    expect(built.casePack.sharedPrices.some((s) => s.price.includes("11.500.000"))).toBe(true);

    // Own Google profile keeps full opening hours and description
    const ownProf = built.casePack.profiles.find((p) => p.own);
    expect(ownProf?.openingHours?.some((h) => h.includes("09.00–20.00"))).toBe(true);
    expect(ownProf?.description).toContain("keluarga");

    // Smart excerpt shows clinic row + tariff past char 240 and classifies table mention
    const h1Item = built.casePack.catalog.find((c) => c.id === "C-H1-1");
    expect(h1Item?.excerpt).toContain("720.000");
    expect(h1Item?.ownMentionContext).toBe("tabel_tarif");
    expect(built.casePack.summaryCounts.unnamedOwnTableOnlyCount).toBeGreaterThanOrEqual(1);

    // Repeated nav stripped across pages of same host
    const stripped = stripRepeatedNavigation([
      { id: "H-1", url: "https://a.example/1", text: "Beranda\nKontak\nIsi unik satu" },
      { id: "H-2", url: "https://a.example/2", text: "Beranda\nKontak\nIsi unik dua" },
    ]);
    expect(stripped.get("H-1")).not.toContain("Beranda");
    expect(stripped.get("H-1")).toContain("Isi unik satu");

    // Step 2 smart window retains head date AND city/clinic section past char 5,000
    expect(MAX_EVIDENCE_IDS).toBe(12);
    const newsSlice = sliceEvidenceForStep2(built.evidenceStore["H-3"].text, {
      area: "Kota Contoh",
      ownForms: ["Klinik Gigi Sintetis"],
      maxChars: 4_000,
    });
    expect(newsSlice.sliced).toBe(true);
    expect(newsSlice.text).toContain("12 Oktober 2023");
    expect(newsSlice.text).toContain("Rp11.500.000");

    // Clinic WITHOUT recipe-pages connects pages-clean.ndjson automatically
    const work2 = makeTempDir("nuave-poc-norecipe-");
    writeSyntheticExport(join(work2, "export"), {
      orderId: "abababababababababababababababab",
      pageCount: 4,
      pageHtmlChars: 800,
      withRecipePages: false,
    });
    await convertPageJsonToNdjson(
      join(work2, "export", "page.json"),
      join(work2, "export", "pages-clean.ndjson"),
    );
    const built2 = await buildCaseArtifacts({
      exportDir: join(work2, "export"),
      outDir: join(work2, "case"),
    });
    expect(built2.casePack.summaryCounts.recipePagesTotal).toBe(0);
    expect(built2.casePack.summaryCounts.crawledPagesAttached).toBe(4);
    expect(built2.evidenceStore["H-1"]?.status).toBe("terambil");
  });

  it("menolak tegas berkas ekspor yang memuat baris terpotong {cut:true}", async () => {
    const work = makeTempDir("nuave-poc-cut-");
    writeSyntheticExport(join(work, "export"), {
      orderId: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      pageCount: 2,
      pageHtmlChars: 500,
      withCutRow: true,
    });
    await expect(
      convertPageJsonToNdjson(
        join(work, "export", "page.json"),
        join(work, "export", "pages-clean.ndjson"),
      ),
    ).rejects.toThrow(CutRecordError);
  });
});

describe("Tahap 1 — Perakit HTML v2, blok modular, dan pengaman tanpa editor", () => {
  async function buildFixture() {
    const work = makeTempDir("nuave-poc-html-");
    const orderId = "cccccccccccccccccccccccccccccccc";
    writeSyntheticExport(join(work, "export"), {
      orderId,
      pageCount: 3,
      pageHtmlChars: 600,
    });
    await convertPageJsonToNdjson(
      join(work, "export", "page.json"),
      join(work, "export", "pages-clean.ndjson"),
    );
    const built = await buildCaseArtifacts({
      exportDir: join(work, "export"),
      outDir: join(work, "case"),
    });
    return { work, orderId, ...built };
  }

  it("merakit HTML mandiri v2 yang lolos seluruh pengaman, menghitung bar %, tanggal +6 minggu, catatan <mark>, dan laporan dasar HTML", async () => {
    const { casePack, evidenceStore, cekKasus } = await buildFixture();
    const report = buildValidSyntheticReport();
    // Also add blocks 5 & 6 (kutipan_dan_narasi & banding_batang) to verify all 6 modular card shapes
    report.temuan.push(
      {
        id: "narasi-lain",
        labelKartu: "Catatan direktori luar",
        judul: "Klinik belum muncul di daftar cicilan karena halaman layanan belum merincinya.",
        blok: "kutipan_dan_narasi",
        kutipan: {
          buktiId: "C-N1-1",
          sumberJenis: "chatgpt",
          labelSumber: "Jawaban ChatGPT",
          kutipan: "Biaya pasang behel di Klinik Gigi Sintetis dikutip mulai Rp11.500.000",
        },
        paragraf: ["Penyebutan angka luar muncul akibat halaman resmi kosong."],
        poin: ["Perbarui halaman layanan utama."],
      },
      {
        id: "banding-ulasan",
        labelKartu: "Perbandingan ulasan",
        judul: "Ulasan pesaing lebih banyak tetapi kelengkapan isi halaman tetap menentukan.",
        blok: "banding_batang",
        grafik: {
          judul: "Jumlah ulasan di profil Google Maps",
          satuan: "ulasan",
          item: [
            { nama: "Klinik Pesaing Utama", nilai: 1420 },
            { nama: "Klinik Gigi Sintetis", nilai: 185, milikKlinik: true },
          ],
        },
        paragraf: ["Klinik Pesaing Utama memiliki 1.420 ulasan dibanding 185 ulasan Klinik Gigi Sintetis."],
      },
    );

    const res = assembleReportHtml({
      pack: casePack,
      store: evidenceStore,
      cekKasus,
      report,
    });
    expect(res.ok).toBe(true);
    expect(res.validation.violations).toEqual([]);
    expect(res.html).toContain("<!DOCTYPE html>");
    expect(res.html).toContain("@media print");
    expect(res.html).toContain("16 Januari 2027"); // 5 Des 2026 + 42 hari
    expect(res.html).toContain("<mark>Rp5.000.000</mark>");
    expect(res.html).toContain("Bagian berwarna kuning hanyalah contoh");
    expect(res.html).toContain("--w:100%");
    expect(res.html).toContain("--w:53.9%"); // 6.2jt / 11.5jt
    expect(res.html).toContain("harga behel di Klinik Gigi Sintetis"); // code-owned question text

    expect(computeRecheckDates("2026-12-05T03:00:00Z").full).toBe("16 Januari 2027");
    const dasar = buildLaporanDasarHtml(casePack, evidenceStore);
    expect(dasar).toContain("Laporan Dasar Audit Jawaban AI");
    expect(dasar).toContain("Klinik Gigi Sintetis");
  });

  it("menolak tegas JSON salah (kutipan palsu, angka tanpa <mark>, em-dash, titik dua, kalimat jembatan, kamus istilah) dan membuang kartu gagal pada mode dropFailedCards", async () => {
    const { casePack, evidenceStore, cekKasus } = await buildFixture();
    const broken = buildValidSyntheticReport();
    broken.temuan[0] = {
      ...broken.temuan[0],
      judul: "Bagian sebelumnya membahas tarif — penyebabnya sederhana: situs direktori menulis Rp9.999.000.",
      ...(broken.temuan[0].blok === "kutipan_jejak"
        ? {
            kutipan: {
              ...broken.temuan[0].kutipan,
              kutipan: "Kutipan palsu yang tidak ada di bukti G-N1-1.",
            },
          }
        : {}),
    } as typeof broken.temuan[0];
    broken.prioritas.langkah[0].kotakSiapPakai = {
      label: "Contoh tanpa mark",
      teks: "Harga pasang behel mulai Rp5.000.000 cicilan 12 bulan tanpa penanda.",
    };
    broken.cekUlang.baris[0].kodePertanyaan = "KODE_TIDAK_ADA";

    const v = validateCardReport({ report: broken, pack: casePack, store: evidenceStore, cekKasus });
    expect(v.ok).toBe(false);
    const codes = new Set(v.violations.map((x) => x.code));
    expect(codes.has("gaya-em-dash")).toBe(true);
    expect(codes.has("gaya-titik-dua")).toBe(true);
    expect(codes.has("gaya-jembatan")).toBe(true);
    expect(codes.has("gaya-kamus-istilah")).toBe(true);
    expect(codes.has("kutipan-tidak-harfiah")).toBe(true);
    expect(codes.has("angka-rupiah-tidak-bersumber")).toBe(true);
    expect(codes.has("angka-contoh-tanpa-mark")).toBe(true);
    expect(codes.has("kode-pertanyaan-tidak-valid")).toBe(true);

    // Strict mode rejects completely
    const strictRes = assembleReportHtml({
      pack: casePack,
      store: evidenceStore,
      cekKasus,
      report: broken,
      dropFailedCards: false,
    });
    expect(strictRes.ok).toBe(false);
    expect(strictRes.html).toBeNull();

    // Post-repair drop mode removes failed non-core cards and renumbers remaining cards cleanly
    const droppedRes = assembleReportHtml({
      pack: casePack,
      store: evidenceStore,
      cekKasus,
      report: broken,
      dropFailedCards: true,
    });
    expect(droppedRes.ok).toBe(true);
    expect(droppedRes.droppedCardIds).toEqual(["temuan:0", "prioritas", "cekUlang"]);
    expect(droppedRes.html).toContain("<b>01</b>");
    expect(droppedRes.html).not.toContain("Rp9.999.000");
  });
});

describe("Tahap 1 — Rantai 2 langkah Opus, 1x perbaikan, kegagalan R2/putus/ETag/plafon, dan kemurnian modul", () => {
  async function prepareSmall() {
    const work = makeTempDir("nuave-poc-run-");
    const orderId = "dddddddddddddddddddddddddddddddd";
    writeSyntheticExport(join(work, "export"), {
      orderId,
      pageCount: 2,
      pageHtmlChars: 500,
    });
    await convertPageJsonToNdjson(
      join(work, "export", "page.json"),
      join(work, "export", "pages-clean.ndjson"),
    );
    await buildCaseArtifacts({
      exportDir: join(work, "export"),
      outDir: join(work, "case"),
    });
    return { orderId, caseDir: join(work, "case"), cacheRoot: join(work, "cache") };
  }

  const validPlan = JSON.stringify({
    tesis: "Harga luar muncul karena halaman layanan kosong.",
    blok_temuan: [
      { label: "Harga behel", blok: "kutipan_jejak", ringkas: "Tarif berita 2023" },
      { label: "Tabel scaling", blok: "ubin_dan_batang", ringkas: "Baris termahal" },
    ],
    calon_prioritas: ["Lengkapi halaman behel", "Samakan jam buka", "Lengkapi deskripsi Maps"],
    minta_bukti: ["G-N1-1", "C-H1-1", "C-N2-1", "C-P1-1", "H-4", "ID-PALSU-99"],
  });

  it("menolak --bayar dengan 0 panggilan bila R2 ledger 404 atau saldo global kurang", async () => {
    const { orderId, caseDir, cacheRoot } = await prepareSmall();
    let calls = 0;
    const models: ModelClient = {
      async callOpus() {
        calls += 1;
        throw new Error("must not call");
      },
    };

    const r2Missing = seedR2WithCase(orderId, caseDir);
    r2Missing.setHooks({
      onGet: (k) => (k === LEDGER_KEY ? { status: 404, body: null, etag: null } : undefined),
    });
    await expect(
      runPocOrder({ orderId, mode: "bayar", runLimitUsd: 0.75, r2: r2Missing, models, cacheRoot, skipGitCheck: true }),
    ).rejects.toThrow(/R2 ledger tidak siap/);

    const r2Low = seedR2WithCase(orderId, caseDir, 0.05);
    await expect(
      runPocOrder({ orderId, mode: "bayar", runLimitUsd: 0.75, r2: r2Low, models, cacheRoot, skipGitCheck: true }),
    ).rejects.toThrow(/Plafon global/);
    expect(calls).toBe(0);
  });

  it("menahan cadangan saat putus tanpa usage, memulihkan lintas-container, menjalankan 1x perbaikan kartu, dan membuang kartu yang tetap gagal", async () => {
    const { orderId, caseDir, cacheRoot } = await prepareSmall();
    const r2 = seedR2WithCase(orderId, caseDir, 3.0);

    let s1Calls = 0;
    let s2Calls = 0;
    let repairCalls = 0;

    // Run 1: Step 1 OK, Step 2 drops mid-stream
    const dropModels: ModelClient = {
      async callOpus(input) {
        if (input.maxTokens === STEP1_MAX_TOKENS && input.useCacheControl) {
          s1Calls += 1;
          return { text: validPlan, stopReason: "end_turn", usage: { inputTokens: 1000, outputTokens: 200 }, costUsd: 0.08, costKnown: true, durationMs: 90 };
        }
        s2Calls += 1;
        throw new UncertainCallError("Koneksi putus di tengah stream.");
      },
    };
    const out1 = await runPocOrder({
      orderId,
      mode: "bayar",
      runLimitUsd: 0.9,
      r2,
      models: dropModels,
      cacheRoot,
      skipGitCheck: true,
    });
    expect(out1.status).toBe("tertahan_ragu");
    expect(s1Calls).toBe(1);
    expect(s2Calls).toBe(1);

    // Run 2 without --ulang-langkah refuses Step 2 and does NOT re-call Step 1
    const out2 = await runPocOrder({
      orderId,
      mode: "bayar",
      runLimitUsd: 0.9,
      r2,
      models: dropModels,
      cacheRoot,
      skipGitCheck: true,
    });
    expect(out2.status).toBe("tertahan_ragu");
    expect(s1Calls).toBe(1);
    expect(s2Calls).toBe(1);

    // Wipe local cache (new container), recover Step 1 from R2, return 1 broken card that stays broken after 1 repair -> dropped cleanly
    rmSync(cacheRoot, { recursive: true, force: true });
    const partialBroken = buildValidSyntheticReport();
    partialBroken.temuan[1].judul = "Judul dengan tanda pisah — yang tetap gagal.";

    const completeModels: ModelClient = {
      async callOpus(input) {
        if (input.maxTokens === STEP1_MAX_TOKENS && input.useCacheControl) {
          throw new Error("Step 1 must be recovered from R2");
        }
        if (input.maxTokens === STEP2_MAX_TOKENS) {
          s2Calls += 1;
          return {
            text: JSON.stringify(partialBroken),
            stopReason: "end_turn",
            usage: { inputTokens: 2000, outputTokens: 1500 },
            costUsd: 0.09,
            costKnown: true,
            durationMs: 120,
          };
        }
        // Repair call (still leaves em-dash on temuan:1 to prove post-repair drop!)
        repairCalls += 1;
        return {
          text: JSON.stringify({ "temuan:1": partialBroken.temuan[1] }),
          stopReason: "end_turn",
          usage: { inputTokens: 800, outputTokens: 300 },
          costUsd: 0.02,
          costKnown: true,
          durationMs: 60,
        };
      },
    };

    const out3 = await runPocOrder({
      orderId,
      mode: "bayar",
      runLimitUsd: 1.5,
      allowRetryStep: true,
      r2,
      models: completeModels,
      cacheRoot,
      skipGitCheck: true,
    });
    expect(out3.status).toBe("selesai");
    expect(s1Calls).toBe(1);
    expect(repairCalls).toBe(1);
    expect(out3.droppedCardIds).toEqual(["temuan:1"]);
    expect(out3.warnings.some((w) => w.includes("ID-PALSU-99"))).toBe(true);
    expect(out3.laporanAkhirPath && existsSync(out3.laporanAkhirPath)).toBe(true);
    const html = readFileSync(out3.laporanAkhirPath!, "utf8");
    expect(html).not.toContain("tanda pisah —");

    // PreSendError 529 releases reservation; ETag 412 & weak ETag W/"..." normalized
    const r2Pre = seedR2WithCase(orderId, caseDir, 3.0);
    let preAttempt = 0;
    const preModels: ModelClient = {
      async callOpus() {
        preAttempt += 1;
        if (preAttempt === 1) throw new PreSendError("Overloaded 529", true, 529);
        return { text: "bukan json", stopReason: "end_turn", usage: { inputTokens: 500, outputTokens: 20 }, costUsd: 0.01, costKnown: true, durationMs: 30 };
      },
    };
    const outPre = await runPocOrder({
      orderId,
      mode: "bayar",
      runLimitUsd: 0.9,
      r2: r2Pre,
      models: preModels,
      cacheRoot: makeTempDir("nuave-poc-pre-"),
      skipGitCheck: true,
    });
    expect(outPre.status).toBe("fallback_dasar");
    const { ledger: preLed } = await readLedgerStrict(r2Pre);
    expect(preLed.entries[0].status).toBe("released");
    expect(preLed.entries[1].status).toBe("settled");

    // Weak ETag normalization + 412 retry
    const r2Etag = createMemoryR2Client({
      [LEDGER_KEY]: JSON.stringify({
        limitUsd: 3.0,
        entries: [{ id: "e1", orderId: "x", variant: "opus-v2", step: "01-rencana", model: OPUS_MODEL, status: "reserved", reservedUsd: 0.2, createdAt: "2026-12-15T00:00:00Z", updatedAt: "2026-12-15T00:00:00Z" }],
      }),
    });
    let conflicts = 0;
    r2Etag.setHooks({
      onPut(key) {
        if (key === LEDGER_KEY && conflicts < 1) {
          conflicts += 1;
          return { status: 412, etag: null };
        }
        return undefined;
      },
    });
    await updateLedgerEntry({ r2: r2Etag, entryId: "e1", status: "settled", actualUsd: 0.11 });
    expect(conflicts).toBe(1);

    let sentIfMatch = "";
    const fakeFetch = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
      const h = (init?.headers ?? {}) as Record<string, string>;
      if (init?.method === "PUT") sentIfMatch = h["if-match"] ?? "";
      return new Response("{}", { status: 200, headers: { etag: 'W/"abc"' } });
    }) as unknown as typeof fetch;
    const liveLike = createR2Client({ accountId: "a", bucket: "b", accessKeyId: "k", secretAccessKey: "s" }, fakeFetch);
    expect((await liveLike.get(LEDGER_KEY)).etag).toBe('"abc"');
    await liveLike.put(LEDGER_KEY, "{}", { ifMatch: 'W/"abc"' });
    expect(sentIfMatch).toBe('"abc"');

    // Blind packaging remains intact for founder review
    const blind = await createBlindPackage({
      r2,
      batchName: "uji-v2",
      candidates: [{ sourceLabel: "opus-v2", r2Key: `runs/${orderId}/opus-v2/laporan-akhir.html` }],
      cacheRoot,
      skipGitCheck: true,
    });
    expect(blind.outDir).toContain(join("tinjau-buta", "uji-v2"));
    expect(normalizeForBlindRead("> Catatan penyusunan: x\n\n# Judul\n\nIsi.\n\n## Lampiran. Mentah\n\nABC")).toBe("# Judul\n\nIsi.\n");
  });

  it("memastikan seluruh impor langsung dan transitif scripts/poc-klinik/*.ts bersih dari Cloudflare, Next, GLM, dan Sonnet", () => {
    const pocDir = resolve(import.meta.dirname);
    const files = readdirSync(pocDir)
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".spec.ts"))
      .map((f) => join(pocDir, f));

    const seen = new Set<string>();
    const forbiddenHits: string[] = [];

    const walk = (filePath: string) => {
      if (seen.has(filePath)) return;
      seen.add(filePath);
      const src = readFileSync(filePath, "utf8");
      const re = /(?:import|export)\s+(?:type\s+)?[\s\S]*?from\s+["']([^"']+)["']/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const spec = m[1];
        if (spec.includes("@opennextjs/cloudflare") || spec.includes("next/server")) {
          forbiddenHits.push(`${filePath} -> ${spec}`);
        } else if (spec.startsWith(".")) {
          const base = resolve(dirname(filePath), spec);
          for (const cand of [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
            if (existsSync(cand)) {
              walk(cand);
              break;
            }
          }
        }
      }
    };

    for (const f of files) {
      walk(f);
      const src = readFileSync(f, "utf8");
      expect(src).not.toContain("cheaperinference.com");
      expect(src).not.toContain("claude-sonnet");
      expect(src).not.toContain("glm-5.3-flash");
    }
    expect(forbiddenHits).toEqual([]);
  });
});
