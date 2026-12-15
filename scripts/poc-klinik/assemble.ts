import {
  cekFakta,
  perluDilihat,
  type HasilCek,
  type KasusCek,
} from "../../src/lib/clinic-report/cek-fakta";
import type { CasePack, EvidenceStore } from "./case-pack";

export function renderKotakCaraKerja(pack: CasePack): string {
  const s = pack.summaryCounts;
  const tanggal = pack.askedDates.join(" dan ") || "-";
  const bentuk = pack.ownNameForms.join(", ");
  return [
    "> **Cara kerja audit ini**",
    ">",
    `> Untuk mengetahui bagaimana ${pack.clinic.name} disebut oleh AI, kami menyiapkan ${s.questionsTotal} pertanyaan berbahasa Indonesia (${s.questionsUnnamed} tanpa menyebut nama klinik dan ${s.questionsNamed} menyebut nama klinik) yang diajukan berulang ke ChatGPT dan Google pada ${tanggal}.`,
    ">",
    `> - **ChatGPT:** untuk pertanyaan tanpa nama klinik, ${pack.clinic.name} disebut pada ${s.chatgptUnnamedOwn} jawaban; untuk pertanyaan yang menyebut nama klinik, disebut pada ${s.chatgptNamedOwn} jawaban.`,
    `> - **Ringkasan AI Google:** kotak jawaban AI di atas hasil Google tidak selalu muncul. Untuk pertanyaan tanpa nama, Ringkasan AI Google muncul pada ${s.googleUnnamedShown} pencarian dan menyebut klinik Anda pada ${s.googleUnnamedOwn}; untuk pertanyaan bernama, muncul ${s.googleNamedShown} dan menyebut klinik Anda pada ${s.googleNamedOwn}.`,
    "> - **Cara menghitung:** Klinik dihitung \"disebut\" bila namanya muncul di isi jawaban AI, termasuk nama yang ditulis sebagai tautan di dalam kalimat jawaban. Label sumber yang berdiri sendiri, misalnya di baris \"Sumber\" atau sesudah kalimat selesai, tidak dihitung. Alamat situs juga tidak dihitung.",
    `> - **Bentuk nama yang dihitung:** ${bentuk}.`,
    "> - **Batasan laporan ini:** Jawaban AI diambil pada tanggal audit dan bisa berubah dari hari ke hari. Tidak ada pihak yang bisa menjamin hasil yang pasti dalam jawaban AI, termasuk rekomendasi kami.",
  ].join("\n");
}

function escapeCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\n+/g, " ").trim();
}

export function renderTabelPertanyaan(pack: CasePack): string {
  const lines = [
    "| Kode | Jenis | Pertanyaan | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const q of pack.questions) {
    const jenis = q.named ? "Menyebut nama" : "Tanpa nama";
    const cg = q.chatgptOwn.includes("dari")
      ? `${q.chatgptOwn} jawaban`
      : q.chatgptOwn;
    const gg = q.googleOwn.includes("dari")
      ? `${q.googleOwn} jawaban`
      : q.googleOwn;
    lines.push(
      `| ${q.code} | ${jenis} | ${escapeCell(q.text)} | ${escapeCell(cg)} | ${escapeCell(gg)} |`,
    );
  }
  lines.push("");
  lines.push("*Ringkasan AI Google tidak selalu muncul.");
  return lines.join("\n");
}

export function renderTabelMerek(pack: CasePack): string {
  const lines = [
    "| Merek | Jawaban ChatGPT tanpa nama | Pertanyaan yang memunculkan | Ringkasan AI Google tanpa nama |",
    "| --- | ---: | ---: | ---: |",
  ];
  for (const b of pack.brands) {
    lines.push(
      `| ${escapeCell(b.brand)} | ${b.chatgptUnnamed} dari ${b.chatgptUnnamedDenom} | ${b.chatgptQuestions} dari ${pack.summaryCounts.questionsUnnamed} | ${b.googleUnnamedDenom === 0 ? "Ringkasan tidak muncul" : `${b.googleUnnamed} dari ${b.googleUnnamedDenom}`} |`,
    );
  }
  return lines.join("\n");
}

export function renderTabelSitus(pack: CasePack): string {
  const lines = [
    "| Situs dikutip | Jawaban ChatGPT tanpa nama | Ringkasan AI Google tanpa nama |",
    "| --- | ---: | ---: |",
  ];
  for (const s of pack.sites.slice(0, 15)) {
    lines.push(
      `| ${escapeCell(s.host)} | ${s.chatgptAnswers} dari ${s.chatgptDenom} | ${s.googleDenom === 0 ? "Ringkasan tidak muncul" : `${s.googleAnswers} dari ${s.googleDenom}`} |`,
    );
  }
  return lines.join("\n");
}

export function renderTabelProfil(pack: CasePack): string {
  if (!pack.profiles.length) {
    return "Tidak ada data profil Google tersimpan untuk pesanan ini.";
  }
  const lines = [
    "| ID | Klinik | Status | Rating | Ulasan |",
    "| --- | --- | --- | ---: | ---: |",
  ];
  for (const p of pack.profiles) {
    const rating =
      p.rating !== null && p.rating !== undefined
        ? String(p.rating).replace(".", ",")
        : "-";
    const reviews =
      p.reviews !== null && p.reviews !== undefined ? String(p.reviews) : "-";
    lines.push(
      `| ${p.id} | ${escapeCell(p.name)}${p.own ? " (klinik Anda)" : ""} | ${p.status} | ${rating} | ${reviews} |`,
    );
  }
  return lines.join("\n");
}

function sampleOwnQuotes(
  pack: CasePack,
  store: EvidenceStore,
  limit = 5,
): Array<{ id: string; label: string; quote: string }> {
  const out: Array<{ id: string; label: string; quote: string }> = [];
  const patterns = pack.ownNameForms
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);
  for (const item of Object.values(store)) {
    if (out.length >= limit) break;
    if (item.kind !== "chatgpt" && item.kind !== "google") continue;
    if (item.status !== "terambil" || !item.text.trim()) continue;
    const lower = item.text.toLowerCase();
    const hit = patterns.find((p) => lower.includes(p));
    if (!hit) continue;
    const sentences = item.text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 25 && s.toLowerCase().includes(hit));
    if (!sentences.length) continue;
    const quote = sentences[0].slice(0, 220).trim();
    out.push({ id: item.id, label: item.label, quote });
  }
  return out;
}

export function buildLaporanDasar(pack: CasePack, store: EvidenceStore): string {
  const tanggal = pack.askedDates[0] ?? "-";
  const quotes = sampleOwnQuotes(pack, store, 5);
  const quoteLines = quotes.length
    ? quotes.map((q) => `> "${q.quote}"\n> — ${q.label} (${q.id})`).join("\n\n")
    : "Belum ditemukan kutipan langsung yang menyebut nama klinik pada jawaban yang terambil.";

  return [
    `# Laporan Dasar AI Visibility · ${pack.clinic.name} · ${pack.clinic.area}`,
    "",
    `Audit ${tanggal}`,
    "",
    renderKotakCaraKerja(pack),
    "",
    "## 1. Hasil per pertanyaan",
    "",
    renderTabelPertanyaan(pack),
    "",
    "## 2. Merek yang paling sering disebut",
    "",
    renderTabelMerek(pack),
    "",
    "## 3. Situs yang paling sering dikutip AI",
    "",
    renderTabelSitus(pack),
    "",
    "## 4. Ringkasan profil Google",
    "",
    renderTabelProfil(pack),
    "",
    "## 5. Cuplikan kutipan asli tentang klinik Anda",
    "",
    quoteLines,
    "",
  ].join("\n");
}

export function buildLampiran(pack: CasePack, store: EvidenceStore): string {
  const lines: string[] = [
    `# Lampiran Pertanyaan dan Jawaban Lengkap · ${pack.clinic.name}`,
    "",
    `Audit ${pack.askedDates.join(" dan ") || "-"}`,
    "",
  ];
  const byEngine: Array<{ prefix: "C" | "G"; title: string }> = [
    { prefix: "C", title: "## ChatGPT" },
    { prefix: "G", title: "## Ringkasan AI Google" },
  ];
  for (const eng of byEngine) {
    lines.push(eng.title, "");
    for (let round = 1; round <= 5; round++) {
      const roundRows: string[] = [];
      for (const q of pack.questions) {
        const id = `${eng.prefix}-${q.code}-${round}`;
        const item = store[id];
        if (!item) continue;
        const body =
          item.status === "terambil"
            ? item.text.trim()
            : `(${item.status === "tidak_muncul" ? "Ringkasan AI Google tidak muncul" : "Gagal terambil"})`;
        roundRows.push(`#### ${id} · ${q.text}\n\n${body}\n`);
      }
      if (roundRows.length) {
        lines.push(`### Putaran ${round}`, "", ...roundRows);
      }
    }
  }
  return lines.join("\n");
}

export function assembleFinalReport(input: {
  pack: CasePack;
  cekKasus: KasusCek;
  modelMarkdown: string;
  fallbackNote?: string;
}): {
  laporanAkhir: string;
  perluDilihatMd: string;
  hasilCek: HasilCek;
} {
  const { pack, cekKasus } = input;
  const tables: Record<string, { title: string; md: string }> = {
    "[[tabel:pertanyaan]]": {
      title: "### Tabel hasil per pertanyaan",
      md: renderTabelPertanyaan(pack),
    },
    "[[tabel:merek]]": {
      title: "### Tabel merek yang disebut AI",
      md: renderTabelMerek(pack),
    },
    "[[tabel:situs]]": {
      title: "### Tabel situs yang dikutip AI",
      md: renderTabelSitus(pack),
    },
    "[[tabel:profil]]": {
      title: "### Tabel profil Google",
      md: renderTabelProfil(pack),
    },
  };

  let text = input.modelMarkdown.trim();
  const missingTables: string[] = [];
  for (const [marker, tbl] of Object.entries(tables)) {
    if (text.includes(marker)) {
      text = text.replaceAll(marker, tbl.md);
    } else {
      missingTables.push(`${tbl.title}\n\n${tbl.md}`);
    }
  }

  // Ensure front box is present right after title/date if not already included
  if (!text.includes("Cara kerja audit ini")) {
    const kotak = renderKotakCaraKerja(pack);
    const firstBreak = text.indexOf("\n\n");
    text =
      firstBreak >= 0
        ? `${text.slice(0, firstBreak)}\n\n${kotak}${text.slice(firstBreak)}`
        : `${text}\n\n${kotak}`;
  }

  if (missingTables.length) {
    text = `${text}\n\n## Data tabel hasil audit\n\n${missingTables.join("\n\n")}`;
  }

  if (input.fallbackNote) {
    text = `> Catatan penyusunan: ${input.fallbackNote}\n\n${text}`;
  }

  const laporanAkhir = `${text.trim()}\n`;
  const hasilCek = cekFakta({ laporan: laporanAkhir, kasus: cekKasus });
  const judul = `${pack.clinic.name} · ${pack.clinic.area}`;
  const perluDilihatMd = perluDilihat(hasilCek, judul);

  return { laporanAkhir, perluDilihatMd, hasilCek };
}
