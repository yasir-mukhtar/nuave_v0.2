"use client";

import { useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ClinicReport, { type ClinicReportJson } from "@/app/r/ClinicReport";
import { L3_JATAH } from "@/lib/clinic-report/call-table";

type ReviewData = {
  orderNumber: string;
  clinic: string;
  area: string;
  /** The stored recipe; absent on a card from before the gold recipe. */
  recipe?: "fakta" | "emas";
  /** Gold recipe port, PR 6b-2 (minimal; the full card is PR 7): the wait
   * its step saved, and the assembled report's title and status. */
  emas?: {
    tunggu: {
      at: string;
      code: string;
      alasan: string;
      langkah: string | null;
      build: { asal: string; berjalan: string } | null;
    } | null;
    laporan: { judul: string; status: string } | null;
  } | null;
  state: string;
  releaseStatus: "awaiting" | "bengkel" | null;
  reason: string | null;
  since: string | null;
  failureCode: string | null;
  synthetic: boolean;
  costUsd: number;
  limitUsd: number | null;
  extraUsd: number;
  heldStage: string | null;
  version: string | null;
  canSend: boolean;
  released: boolean;
  report: {
    title: string;
    firstSection: string;
    markdown: string;
    overview: ClinicReportJson["overview"];
  } | null;
  nameForms: NameFormsData | null;
  /** Spec 032 R-08 for this version; null when the report has none. */
  checks?: ChecksData | null;
  /** The printed and opened PDF of this version; null before printing. */
  pdf?: {
    ok: boolean;
    pages: number;
    problems: string[];
    printedAt: string;
  } | null;
  /** Why the PDF could not be printed on this opening. */
  pdfNote?: "print_unavailable" | "print_failed" | null;
  /** PR E5b: the failed model tries of an order with no report yet (it
   * waits mid-way), so their reason, time and cost show. */
  percobaanGagal?: PercobaanGagal[];
  /** The L3 allowance ladder: the allowance Lanjutkan sends the waiting
   * L3 call at next (null when the ladder is used up). */
  l3Lanjut?: { langkah: string; jatah: number | null } | null;
};

type ChecksData = {
  passed: boolean;
  problems: Array<{ text: string; where: string | null }>;
  fixes: string[];
  notes: string[];
  dropped: Array<{ bagian: string; kalimat: string; alasan: string[] }>;
  undone: Array<{ lama: string; baru: string; alasan: string[] }>;
  accepted?: Array<{ lama: string; baru: string; rujukanBerubah?: string }>;
  saran: Array<{
    judul: string;
    temuan: number[];
    rujukan: Array<{ key: string; nilai: string; ids: string[] }>;
    kutipan: Array<{ id: string; sumber: string; teks: string }>;
    bukti?: Array<{ id: string; sumber: string }>;
    dasarDibuang: string[];
  }>;
  /** PR E3: the investigator's structured sheet. */
  lembar?: LembarData | null;
  /** PR E4: the writer's drafts and the reader's verdicts. */
  naskah?: {
    percobaan: Array<{ langkah: string; masalah: string[] }>;
    kataBaru: Array<{ paragraf: string; kata: string[] }>;
    kalimatBaru?: string[];
    ditahan: boolean;
  } | null;
  pembaca?: {
    putusan: Array<{
      nomor: number;
      putusan: string;
      bukti: Array<{ id: string; petikan: string }>;
      alasan?: string;
      perlu_dilakukan: string;
      diterapkan: boolean;
      catatan: string;
      dariGambar?: true;
      periksaBukti?: Array<{
        id: string;
        petikan: string;
        ada: boolean;
        dariGambar?: true;
        catatan?: string;
      }>;
    }>;
    halDihapus: string[];
  } | null;
  /** F2: the report has no main suggestion. */
  peringatan?: string | null;
  /** PR E5a: the L3 and L5 calls, and the tries that gave no answer. */
  panggilanModel?: Panggilan[];
  gagalModel?: PercobaanGagal[];
};

/** PR E5a, E5b: a try that gave no saved answer. The raw answer is never
 * part of it. */
type PercobaanGagal = {
  tahap: string;
  langkah: string;
  percobaan: number;
  alasan: string;
  terpotong: boolean;
  belumTerkirim: boolean;
  waktuHabis?: boolean;
  terputus?: boolean;
  /** The cost is the reserved bound, an estimate. */
  taksiran?: boolean;
  lewatTarget?: boolean;
  model?: string;
  ms: number;
  costUsd: number;
};

/** Spec 032 AC-07 (Astra, 91): a call's limit and the 80% target. */
const CALL_LIMIT_MS = 240_000;

/** "41 detik (17% dari batas 240 detik)", and the AC-07 flag past 80%. */
function waktu(ms: number, lewat?: boolean): string {
  const s = `${Math.round(ms / 100) / 10} detik (${Math.round((ms / CALL_LIMIT_MS) * 100)}% dari batas 240 detik)`;
  return lewat ? `${s}, melewati 80% batas waktu (AC-07)` : s;
}

function gagalLine(g: PercobaanGagal): string {
  const what = g.belumTerkirim
    ? "ditolak batas biaya sebelum dikirim"
    : g.waktuHabis
      ? "berhenti pada batas waktu, tidak dikirim ulang tanpa Lanjutkan"
      : g.terputus
        ? "proses berhenti sebelum jawaban tersimpan"
        : g.terpotong
          ? "terpotong pada batas keluaran"
          : "gagal";
  const cost = g.taksiran
    ? `taksiran USD ${g.costUsd.toFixed(4)} (cadangan ditahan; biaya sebenarnya belum diketahui)`
    : `USD ${g.costUsd.toFixed(4)}`;
  return `${g.tahap} ${g.langkah} (percobaan ${g.percobaan}): ${what}${g.alasan && g.alasan !== what ? `, ${g.alasan}` : ""}, ${waktu(g.ms, g.lewatTarget)}${g.model ? `, ${g.model}` : ""}, ${cost}`;
}

/** One saved model call; a real model (PR E5a) adds its id and tokens. */
type Panggilan = {
  langkah: string;
  percobaan: number;
  masuk: number;
  keluar: number;
  ms: number;
  costUsd: number;
  model?: string;
  tokenMasuk?: number | null;
  tokenKeluar?: number | null;
  /** PR E5b: took more than 192 seconds. */
  lewatTarget?: boolean;
};

/** "rencana (percobaan 1): masuk 45.000 karakter, …, 12,3 detik". */
function panggilanLine(c: Panggilan): string {
  const token =
    c.tokenMasuk != null || c.tokenKeluar != null
      ? `, token ${c.tokenMasuk?.toLocaleString("id-ID") ?? "?"} masuk / ${c.tokenKeluar?.toLocaleString("id-ID") ?? "?"} keluar`
      : "";
  return `${c.langkah} (percobaan ${c.percobaan}): masuk ${c.masuk.toLocaleString("id-ID")} karakter, keluar ${c.keluar.toLocaleString("id-ID")} karakter${token}, ${waktu(c.ms, c.lewatTarget)}${c.model ? `, ${c.model}, USD ${c.costUsd.toFixed(4)}` : ""}`;
}

type Tempat = { id: string; sumber: string; teks: string; gambar?: true };

type LembarData = {
  saran: Array<{
    nomor: number;
    sasaran: string;
    perubahan: string;
    jenisPerubahan: "tambah" | "ubah";
    temuan: number[];
    status: "lolos" | "tidak-ditemukan" | "belum-pasti" | "ditolak";
    sasaranBukti?: string[];
    prioritas: number | null;
    alasan: string[];
    keadaan: {
      teks: string;
      tampil?: string;
      jenis: string;
      kutipan: Array<{ id: string; sumber: string; teks: string }>;
      cari: Array<{
        frasa: string;
        tempat: string;
        dicari: number;
        ditemukan: Array<{
          id: string;
          sumber: string;
          teks: string;
          gambar?: true;
        }>;
        diSitus?: Tempat[];
        diLuar?: Tempat[];
        dilewati?: string[];
        belumPasti: string[];
        tidakDiManaPun?: boolean;
      }>;
    };
    dekat?: Tempat[];
    jejak?: string[];
    dasarDibuang: string[];
    /** PR E4: whether code lets it be a priority, and why. */
    kelayakan?: {
      layak: boolean;
      alasan: string;
      bentuk?: "P1" | "P2";
      calon?: boolean;
      terbukti?: string;
    };
  }>;
  kembali?: Array<{
    id: string;
    teks: string;
    masalah: string[];
    pengganti?: string | null;
  }>;
  dugaan: Array<{ id: string; teks: string; temuan: number[] }>;
  dikembalikan: number;
  rujukan: { total: number; dikenal: number };
  panggilan: Panggilan[];
};

const STATUS_SARAN: Record<LembarData["saran"][number]["status"], string> = {
  lolos: "keadaan sekarang dikutip dari sasaran",
  "tidak-ditemukan": "frasa persis tidak ditemukan di sasaran",
  "belum-pasti": "belum dapat dipastikan",
  ditolak: "ditolak kode",
};

/** A place a search found, or a target passage, on one line. */
function TempatLine({ t, className }: { t: Tempat; className?: string }) {
  return (
    <p className={className}>
      {t.id} ({t.sumber}
      {t.gambar ? ", teks alternatif gambar" : ""}): “{t.teks}”
    </p>
  );
}

/** Spec 032 R-05 (PR E3): the investigator's suggestions with the state now
 * and the evidence behind it (a quote, or the search code ran), what code
 * refused or moved out of the priorities, the guesses, and the L1 calls. */
function LembarSection({
  lembar,
  busy,
  onApprove,
}: {
  lembar: LembarData;
  busy: boolean;
  onApprove: ((nomor: number) => void) | null;
}) {
  const share = lembar.rujukan.total
    ? Math.round((lembar.rujukan.dikenal / lembar.rujukan.total) * 1000) / 10
    : null;
  return (
    <div className="grid gap-2">
      <p className="type-label">Saran penyelidik dan keadaan sekarang</p>
      <p className="text-muted-foreground">
        Rujukan dikenal pada jawaban pertama: {lembar.rujukan.dikenal} dari{" "}
        {lembar.rujukan.total}
        {share === null ? "" : ` (${share}%)`}. Butir yang dikembalikan sekali:{" "}
        {lembar.dikembalikan}.
      </p>
      <ol className="grid gap-3">
        {lembar.saran.map((s) => (
          <li
            key={s.nomor}
            className={`grid gap-1 rounded-md border p-3 ${WRAP}`}
          >
            <p className="font-medium">
              Saran {s.nomor}. {s.sasaran}
            </p>
            <p
              className={
                s.status === "ditolak" || s.status === "belum-pasti"
                  ? "text-destructive"
                  : "text-muted-foreground"
              }
            >
              {STATUS_SARAN[s.status]}
              {s.prioritas
                ? ` · prioritas ${s.prioritas}`
                : " · bukan prioritas"}
              {` · ${s.jenisPerubahan} · Temuan ${s.temuan.join(", ")}`}
            </p>
            {s.kelayakan ? (
              <p
                className={
                  s.kelayakan.layak
                    ? "text-muted-foreground"
                    : "text-destructive"
                }
              >
                {s.kelayakan.layak
                  ? `Boleh menjadi prioritas${s.kelayakan.bentuk ? ` (${s.kelayakan.bentuk})` : s.kelayakan.calon ? " (disetujui)" : ""}: `
                  : s.kelayakan.calon
                    ? "Calon prioritas, bukti kata (P3): "
                    : "Tidak boleh menjadi prioritas: "}
                {s.kelayakan.alasan}
              </p>
            ) : null}
            {s.kelayakan?.terbukti && s.kelayakan.layak ? (
              <p>
                <span className="text-muted-foreground">
                  Yang terbukti kode:{" "}
                </span>
                {s.kelayakan.terbukti}
              </p>
            ) : null}
            {s.kelayakan?.calon && !s.kelayakan.layak && onApprove ? (
              <Button
                variant="outline"
                className="w-fit"
                disabled={busy}
                onClick={() => onApprove(s.nomor)}
              >
                Setujui sebagai prioritas
              </Button>
            ) : null}
            <p>
              <span className="text-muted-foreground">Keadaan sekarang: </span>
              {s.keadaan.tampil ?? s.keadaan.teks}
            </p>
            {s.keadaan.kutipan.map((k, j) => (
              <p key={`k${j}`}>
                “{k.teks}”{" "}
                <span className="text-muted-foreground">
                  ({k.id}, {k.sumber})
                </span>
              </p>
            ))}
            {s.keadaan.cari.map((c, j) => (
              <div key={`c${j}`} className="grid gap-1">
                <p>
                  <span className="text-muted-foreground">Dicari kode: </span>“
                  {c.frasa}” di {c.tempat}:{" "}
                  {c.ditemukan.length
                    ? `ditemukan di ${c.ditemukan.length} tempat`
                    : c.belumPasti.length
                      ? "belum dapat dipastikan"
                      : "frasa persis tidak ditemukan"}
                  {c.tidakDiManaPun
                    ? " (frasa ini tidak muncul di mana pun dalam berkas kasus, jadi bukan bukti)"
                    : ""}
                </p>
                {c.ditemukan.map((f, n) => (
                  <TempatLine key={n} t={f} className="text-destructive" />
                ))}
                {(c.diSitus ?? []).length ? (
                  <p className="text-destructive">
                    Tertulis di bagian lain situs atau profil Anda:
                  </p>
                ) : null}
                {(c.diSitus ?? []).map((f, n) => (
                  <TempatLine
                    key={`s${n}`}
                    t={f}
                    className="text-destructive"
                  />
                ))}
                {c.belumPasti
                  .filter((b) => !b.startsWith("tertulis di bagian lain"))
                  .map((b, n) => (
                    <p key={`b${n}`} className="text-destructive">
                      {b}
                    </p>
                  ))}
                {(c.diLuar ?? []).length ? (
                  <p className="text-muted-foreground">
                    Juga muncul di luar situs klinik:{" "}
                    {(c.diLuar ?? []).map((f) => f.id).join(", ")}
                  </p>
                ) : null}
                {(c.dilewati ?? []).length ? (
                  <p className="text-muted-foreground">
                    Tidak bisa dicari (gagal diambil atau hanya gambar):{" "}
                    {(c.dilewati ?? []).length} sumber
                  </p>
                ) : null}
              </div>
            ))}
            {(s.dekat ?? []).length ? (
              <div className="grid gap-1">
                <p className="font-medium">
                  Potongan sasaran yang paling dekat dengan perubahan ini.
                  Periksa apakah klinik sudah menuliskannya:
                </p>
                {(s.dekat ?? []).map((d, n) => (
                  <TempatLine key={`d${n}`} t={d} />
                ))}
              </div>
            ) : null}
            {(s.jejak ?? []).length ? (
              <div className="grid gap-1 text-destructive">
                <p className="font-medium">Pencarian pada jawaban pertama</p>
                {(s.jejak ?? []).map((j, n) => (
                  <p key={`j${n}`}>{j}</p>
                ))}
              </div>
            ) : null}
            <p>
              <span className="text-muted-foreground">Perubahan: </span>
              {s.perubahan}
            </p>
            {s.alasan.length ? (
              <ul className="grid gap-1 text-destructive">
                {s.alasan.map((a, j) => (
                  <li key={j}>{a}</li>
                ))}
              </ul>
            ) : null}
            {s.dasarDibuang.length ? (
              <div className="grid gap-1 text-destructive">
                <p className="font-medium">Dasar saran ini dibuang</p>
                <ul className="grid gap-1">
                  {s.dasarDibuang.map((d, j) => (
                    <li key={j}>{d}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      <Accordion>
        <AccordionItem value="kembali">
          <AccordionTrigger>
            Butir yang dikembalikan ke penyelidik (
            {(lembar.kembali ?? []).length})
          </AccordionTrigger>
          <AccordionContent>
            <ul className="grid gap-2">
              {(lembar.kembali ?? []).map((k) => (
                <li key={k.id} className={`rounded-md border p-3 ${WRAP}`}>
                  <p className="font-medium">
                    {k.id}: {k.teks}
                  </p>
                  <p className="text-muted-foreground">
                    {k.masalah.join(" · ")}
                  </p>
                  <p>
                    {k.pengganti === undefined
                      ? "Tidak dikoreksi."
                      : k.pengganti === null
                        ? "Ditarik penyelidik."
                        : `Pengganti: ${k.pengganti}`}
                  </p>
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="dugaan">
          <AccordionTrigger>
            Kalimat dugaan di lembar ({lembar.dugaan.length})
          </AccordionTrigger>
          <AccordionContent>
            <ul className="grid gap-2">
              {lembar.dugaan.map((d) => (
                <li key={d.id} className={`rounded-md border p-3 ${WRAP}`}>
                  <p>{d.teks}</p>
                  <p className="text-muted-foreground">
                    {d.id} · dasar: Temuan {d.temuan.join(", ")}
                  </p>
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="panggilan">
          <AccordionTrigger>
            Panggilan penyelidik ({lembar.panggilan.length})
          </AccordionTrigger>
          <AccordionContent>
            <ul className="grid gap-1">
              {lembar.panggilan.map((c, i) => (
                <li key={i}>{panggilanLine(c)}</li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

/** Spec 032 R-06, R-07 (PR E4): what code held in the writer's drafts, the
 * words it could not judge (sent to the reader), and the reader's verdict
 * per suggestion with its passage, applied or rejected. */
function NaskahSection({
  naskah,
  pembaca,
}: {
  naskah: ChecksData["naskah"];
  pembaca: ChecksData["pembaca"];
}) {
  return (
    <div className="grid gap-2">
      <p className="type-label">Penulis dan pembaca</p>
      {naskah ? (
        <ul className="grid gap-1">
          {naskah.percobaan.map((p) => (
            <li key={p.langkah} className={WRAP}>
              <span className="font-medium">
                {p.langkah === "naskah" ? "Naskah pertama" : "Tulis ulang"}:
              </span>{" "}
              {p.masalah.length ? (
                <span className="text-destructive">
                  {p.masalah.join(" · ")}
                </span>
              ) : (
                "lolos cek naskah"
              )}
            </li>
          ))}
          {naskah.ditahan ? (
            <li className="text-destructive">
              Naskah masih gagal sesudah satu tulis ulang. Pembaca tidak
              dipanggil.
            </li>
          ) : null}
        </ul>
      ) : null}
      {pembaca ? (
        <ol className="grid gap-2">
          {pembaca.putusan.map((v, i) => (
            <li key={i} className={`grid gap-1 rounded-md border p-3 ${WRAP}`}>
              <p className="font-medium">
                S{v.nomor}: {v.putusan}
              </p>
              {(
                v.periksaBukti ?? v.bukti.map((b) => ({ ...b, ada: true }))
              ).map((b, j) => (
                <p
                  key={j}
                  className={"ada" in b && !b.ada ? "text-destructive" : ""}
                >
                  “{b.petikan}”{" "}
                  <span className="text-muted-foreground">
                    ({b.id}
                    {"dariGambar" in b && b.dariGambar
                      ? ", dari teks gambar (alt)"
                      : ""}
                    {"catatan" in b && b.catatan ? `: ${b.catatan}` : ""})
                  </span>
                </p>
              ))}
              {v.alasan?.trim() ? (
                <p>
                  <span className="text-muted-foreground">
                    Alasan pembaca:{" "}
                  </span>
                  {v.alasan}
                </p>
              ) : null}
              {v.perlu_dilakukan.trim() ? (
                <p>
                  <span className="text-muted-foreground">
                    Yang masih perlu dilakukan klinik:{" "}
                  </span>
                  {v.perlu_dilakukan}
                </p>
              ) : null}
              <p
                className={
                  v.diterapkan ? "text-muted-foreground" : "text-destructive"
                }
              >
                {v.catatan}
              </p>
            </li>
          ))}
        </ol>
      ) : null}
      {pembaca?.halDihapus.length ? (
        <p className="text-destructive">
          Dihapus kode dari laporan karena putusan pembaca:{" "}
          {pembaca.halDihapus.join("; ")}
        </p>
      ) : null}
      {naskah?.kalimatBaru?.length ? (
        <div className={`grid gap-1 ${WRAP}`}>
          <p className="font-medium text-destructive">
            Kalimat tanpa rujukan yang sebagian besar katanya tidak ada di
            lembar ({naskah.kalimatBaru.length}). Bisa karangan; baca sebelum
            Kirim.
          </p>
          <ul className="grid gap-1">
            {naskah.kalimatBaru.map((k, i) => (
              <li key={i}>“{k}”</li>
            ))}
          </ul>
        </div>
      ) : null}
      {naskah?.kataBaru.length ? (
        <Accordion>
          <AccordionItem value="kata-baru">
            <AccordionTrigger>
              Kata naskah yang tidak ada di lembar ({naskah.kataBaru.length}{" "}
              paragraf)
            </AccordionTrigger>
            <AccordionContent>
              <p className="text-muted-foreground">
                Kode tidak bisa menilai maknanya; kata ini dikirim ke pembaca.
              </p>
              <ul className="grid gap-2">
                {naskah.kataBaru.map((k, i) => (
                  <li key={i} className={`rounded-md border p-3 ${WRAP}`}>
                    <p className="font-medium">{k.kata.join(", ")}</p>
                    <p className="text-muted-foreground">{k.paragraf}</p>
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : null}
    </div>
  );
}

type NameFormClass =
  "klinik_ini" | "cabang_lain" | "klinik_lain" | "bukan_nama";

type NameFormsData = {
  forms: string[];
  classes: Array<{ form: string; class: NameFormClass; name: string }>;
  main: Array<{
    key: string;
    withVariants: [number, number];
    nameOnly: [number, number];
  }>;
  disputed: Array<{
    form: string;
    class: NameFormClass;
    counted: boolean;
    sources: string[];
    countedIn: string[];
  }>;
  /** Phrases past the classifier's cap of 400, left unclassed. */
  dropped: number;
};

const CLASS_LABELS: Record<NameFormClass, string> = {
  klinik_ini: "klinik ini",
  cabang_lain: "cabang lain",
  klinik_lain: "klinik lain",
  bukan_nama: "bukan nama",
};

const MAIN_LABELS: Record<string, string> = {
  "chatgpt.tanpa_nama.sendiri": "ChatGPT, pertanyaan tanpa nama klinik",
  "google.tanpa_nama.sendiri":
    "Ringkasan AI Google, pertanyaan tanpa nama klinik",
  "chatgpt.bernama.sendiri": "ChatGPT, pertanyaan yang menyebut nama klinik",
  "google.bernama.sendiri":
    "Ringkasan AI Google, pertanyaan yang menyebut nama klinik",
};

/** "x dari y"; a Ringkasan AI Google that never showed is "tidak muncul". */
function count([x, y]: [number, number]): string {
  return y === 0 ? "tidak muncul" : `${x} dari ${y}`;
}

/** Evidence ids, never broken inside one ("G-N2-4" stays whole). */
function IdList({ ids }: { ids: string[] }) {
  return ids.map((id, i) => (
    <span key={id}>
      <span className="whitespace-nowrap">{id}</span>
      {i < ids.length - 1 ? ", " : ""}
    </span>
  ));
}

/** Long text never widens the card on a phone. */
const WRAP = "[overflow-wrap:anywhere]";

/** Spec 032 R-08, R-09: the code check of this version, its PDF, the three
 * suggestions with what stands behind them, and what code dropped or undid. */
function ChecksSection({
  checks,
  pdf,
  pdfNote,
  canRetryPdf,
  busy,
  onRetryPdf,
  onApprove,
}: {
  checks: ChecksData;
  pdf: ReviewData["pdf"];
  pdfNote: ReviewData["pdfNote"];
  /** The version waits to be sent and its PDF failed: it can print again. */
  canRetryPdf: boolean;
  busy: boolean;
  onRetryPdf: () => void;
  /** P3: approve a word-evidence candidate (null: not waiting). */
  onApprove: ((nomor: number) => void) | null;
}) {
  const accepted = checks.accepted ?? [];
  const swapped = accepted.filter((a) => a.rujukanBerubah);
  return (
    <div className="grid gap-4">
      {checks.peringatan ? (
        <p
          role="alert"
          className={`rounded-md border border-destructive p-3 font-medium text-destructive ${WRAP}`}
        >
          {checks.peringatan}
        </p>
      ) : null}
      <div className="grid gap-2">
        <p className="type-label">Pemeriksaan kode</p>
        {checks.passed ? (
          <p>Lulus. Tidak ada masalah yang menahan laporan.</p>
        ) : (
          <>
            <p>
              Ditahan: {checks.problems.length} masalah. Kirim tidak tersedia
              untuk versi ini.
            </p>
            <ul className="grid gap-2">
              {checks.problems.map((p, i) => (
                <li key={i} className={`rounded-md border p-3 ${WRAP}`}>
                  <p className="font-medium">{p.text}</p>
                  {p.where ? (
                    <p className="text-muted-foreground">{p.where}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
        {swapped.length ? (
          <p className="text-destructive">
            {swapped.length} suntingan pembaca mengganti rujukan atau kutipan.
            Periksa angkanya sebelum Kirim (daftar di bawah).
          </p>
        ) : null}
      </div>
      <div className="grid gap-1">
        <p className="type-label">PDF versi ini</p>
        {pdf ? (
          pdf.ok ? (
            <p>
              Dicetak dan dibuka: {pdf.pages} halaman, Lampiran A dan B ada.
            </p>
          ) : (
            <ul className="grid gap-1">
              {pdf.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )
        ) : (
          <p className="text-muted-foreground">
            {pdfNote === "print_unavailable"
              ? "PDF tidak bisa dicetak di server ini, jadi Kirim belum tersedia."
              : pdfNote === "print_failed"
                ? "PDF belum berhasil dicetak."
                : checks.passed
                  ? "PDF belum dicetak."
                  : "PDF dicetak sesudah pemeriksaan kode lulus."}
          </p>
        )}
        {canRetryPdf ? (
          <Button
            variant="outline"
            className="w-fit"
            disabled={busy}
            onClick={onRetryPdf}
          >
            Cetak ulang PDF
          </Button>
        ) : null}
      </div>
      <div className="grid gap-2">
        <p className="type-label">Saran dan buktinya</p>
        {checks.saran.length ? (
          <ol className="grid gap-3">
            {checks.saran.map((s, i) => {
              const bukti = s.bukti ?? [];
              const none =
                !s.rujukan.length && !s.kutipan.length && !bukti.length;
              return (
                <li
                  key={i}
                  className={`grid gap-1 rounded-md border p-3 ${WRAP}`}
                >
                  <p className="font-medium">
                    {i + 1}. {s.judul}
                  </p>
                  <p className="text-muted-foreground">
                    Dasar:{" "}
                    {s.temuan.length
                      ? s.temuan.map((t) => `Temuan ${t}`).join(", ")
                      : "tidak menyebut temuan"}
                  </p>
                  <p className="text-muted-foreground">
                    Bukti yang masih berdiri:
                  </p>
                  {s.kutipan.map((k, j) => (
                    <p key={`k${j}`}>
                      “{k.teks}”{" "}
                      <span className="text-muted-foreground">
                        ({k.id}, {k.sumber})
                      </span>
                    </p>
                  ))}
                  {bukti.map((b) => (
                    <p key={`b${b.id}`}>
                      <span className="whitespace-nowrap">{b.id}</span>{" "}
                      <span className="text-muted-foreground">{b.sumber}</span>
                    </p>
                  ))}
                  {s.rujukan.map((r, j) => (
                    <p key={`r${j}`}>
                      <code className="break-all">{r.key}</code> = {r.nilai}
                      {r.ids.length ? (
                        <span className="text-muted-foreground">
                          {" "}
                          (<IdList ids={r.ids} />)
                        </span>
                      ) : null}
                    </p>
                  ))}
                  {none ? (
                    <p className="text-destructive">
                      Tidak ada bukti yang masih berdiri untuk saran ini.
                    </p>
                  ) : null}
                  {s.dasarDibuang.length ? (
                    <div className="grid gap-1 text-destructive">
                      <p className="font-medium">Dasar saran ini dibuang</p>
                      <p>
                        {s.dasarDibuang.length} kalimat dari temuan dasarnya
                        dibuang kode dan bukan bukti. Periksa apakah saran ini
                        masih berdiri.
                      </p>
                      <ul className="grid gap-1">
                        {s.dasarDibuang.map((d, j) => (
                          <li key={j}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-muted-foreground">
            Laporan tidak memuat saran bernomor.
          </p>
        )}
      </div>
      {checks.lembar ? (
        <LembarSection
          lembar={checks.lembar}
          busy={busy}
          onApprove={onApprove}
        />
      ) : null}
      {checks.pembaca || checks.naskah ? (
        <NaskahSection naskah={checks.naskah} pembaca={checks.pembaca} />
      ) : null}
      <Accordion>
        {checks.panggilanModel?.length || checks.gagalModel?.length ? (
          <AccordionItem value="panggilan-model">
            <AccordionTrigger>
              Panggilan penulis dan pembaca (
              {checks.panggilanModel?.length ?? 0}), percobaan gagal (
              {checks.gagalModel?.length ?? 0})
            </AccordionTrigger>
            <AccordionContent>
              <ul className="grid gap-1">
                {(checks.panggilanModel ?? []).map((c, i) => (
                  <li key={`p${i}`}>{panggilanLine(c)}</li>
                ))}
                {(checks.gagalModel ?? []).map((g, i) => (
                  <li key={`g${i}`}>{gagalLine(g)}</li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ) : null}
        <AccordionItem value="dibuang">
          <AccordionTrigger>
            Kalimat lembar yang dibuang ({checks.dropped.length})
          </AccordionTrigger>
          <AccordionContent>
            <ul className="grid gap-2">
              {checks.dropped.map((d, i) => (
                <li key={i} className={`rounded-md border p-3 ${WRAP}`}>
                  <p className="text-muted-foreground">{d.bagian || "-"}</p>
                  <p>{d.kalimat}</p>
                  <p className="text-muted-foreground">
                    {d.alasan.join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="diterima">
          <AccordionTrigger>
            Suntingan pembaca yang diterima ({accepted.length})
          </AccordionTrigger>
          <AccordionContent>
            <ul className="grid gap-2">
              {accepted.map((a, i) => (
                <li key={i} className={`rounded-md border p-3 ${WRAP}`}>
                  <p>
                    <span className="text-muted-foreground">Lama: </span>
                    {a.lama}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Baru: </span>
                    {a.baru}
                  </p>
                  {a.rujukanBerubah ? (
                    <p className="text-destructive">{a.rujukanBerubah}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="dibatalkan">
          <AccordionTrigger>
            Suntingan pembaca yang dibatalkan ({checks.undone.length})
          </AccordionTrigger>
          <AccordionContent>
            <ul className="grid gap-2">
              {checks.undone.map((u, i) => (
                <li key={i} className={`rounded-md border p-3 ${WRAP}`}>
                  <p>
                    <span className="text-muted-foreground">Lama: </span>
                    {u.lama}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Baru: </span>
                    {u.baru}
                  </p>
                  <p className="text-muted-foreground">
                    {u.alasan.join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="dibetulkan">
          <AccordionTrigger>
            Dibetulkan kode ({checks.fixes.length})
          </AccordionTrigger>
          <AccordionContent>
            <ul className="grid gap-1">
              {checks.fixes.map((f) => (
                <li key={f} className={WRAP}>
                  {f}
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
        {checks.notes.length ? (
          <AccordionItem value="tidak-dibetulkan">
            <AccordionTrigger>
              Kata terlarang yang tidak dibetulkan ({checks.notes.length})
            </AccordionTrigger>
            <AccordionContent>
              <ul className="grid gap-1">
                {checks.notes.map((f) => (
                  <li key={f} className={WRAP}>
                    {f}
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ) : null}
      </Accordion>
    </div>
  );
}

/** Spec 032 R-03: the name forms on the card. Only shown, never a hold. */
function NameFormsSection({ data }: { data: NameFormsData }) {
  return (
    <div className="grid gap-3">
      <p className="type-label">Bentuk nama klinik</p>
      {data.main.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left type-copy">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-normal">Disebut di</th>
                <th className="py-1 pr-3 font-normal">
                  Dengan semua bentuk nama
                </th>
                <th className="py-1 font-normal">Hanya nama yang diisi</th>
              </tr>
            </thead>
            <tbody>
              {data.main.map((m) => (
                <tr key={m.key}>
                  <td className="py-1 pr-3">{MAIN_LABELS[m.key] ?? m.key}</td>
                  <td className="py-1 pr-3">{count(m.withVariants)}</td>
                  <td className="py-1">{count(m.nameOnly)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {data.dropped > 0 ? (
        <p>
          {data.dropped} potongan teks lain tidak ikut digolongkan karena
          melewati batas 400. Bentuk nama di potongan itu belum tentu terhitung.
          Periksa sebelum Kirim.
        </p>
      ) : null}
      {data.disputed.length ? (
        <div className="grid gap-2">
          <p>
            {data.disputed.length} bentuk nama dihitung berbeda dari
            golongannya. Periksa sebelum Kirim.
          </p>
          <ul className="grid gap-2">
            {data.disputed.map((d) => (
              <li key={d.form} className={`rounded-md border p-3 ${WRAP}`}>
                <p className="font-medium">“{d.form}”</p>
                <p className="text-muted-foreground">
                  Digolongkan {CLASS_LABELS[d.class] ?? d.class}, tetapi pola
                  nama {d.counted ? "menghitungnya" : "tidak menghitungnya"}{" "}
                  sebagai klinik ini.
                </p>
                <p className="text-muted-foreground">
                  Muncul di:{" "}
                  {d.sources.length ? (
                    <IdList ids={d.sources} />
                  ) : (
                    "tidak tercatat"
                  )}
                </p>
                <p className="text-muted-foreground">
                  Ikut dihitung disebut di:{" "}
                  {d.countedIn.length ? (
                    <IdList ids={d.countedIn} />
                  ) : (
                    "tidak ada"
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-muted-foreground">
          Tidak ada bentuk nama yang dihitung berbeda dari golongannya.
        </p>
      )}
      <Accordion>
        <AccordionItem value="bentuk-nama">
          <AccordionTrigger>
            Lihat daftar bentuk nama ({data.classes.length} potongan,{" "}
            {data.forms.length} pola)
          </AccordionTrigger>
          <AccordionContent>
            <div className="grid gap-3 type-copy">
              <ul className="grid gap-1">
                {data.forms.map((f) => (
                  <li key={f}>
                    <code className="break-all">{f}</code>
                  </li>
                ))}
              </ul>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[28rem] text-left">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="py-1 pr-3 font-normal">Potongan</th>
                      <th className="py-1 pr-3 font-normal">Golongan</th>
                      <th className="py-1 font-normal">Nama</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.classes.map((c, i) => (
                      <tr key={`${i}-${c.form}`}>
                        <td className="py-1 pr-3">{c.form}</td>
                        <td className="py-1 pr-3">
                          {CLASS_LABELS[c.class] ?? c.class}
                        </td>
                        <td className="py-1">{c.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

type Action =
  | "view"
  | "kirim"
  | "lanjutkan"
  | "bengkel"
  | "tutup"
  | "cetak"
  | "setujui"
  | "setujui_build";

/** Spec 032 R-14: why the order stopped, in plain words. */
const REASONS: Record<string, string> = {
  clinic_data_missing: "Terlalu banyak jawaban yang gagal diambil.",
  order_limit: "Batas biaya pesanan akan terlampaui.",
  budget_short: "Sisa batas biaya tidak cukup untuk menyusun laporan.",
  name_forms_failed: "Penggolongan bentuk nama klinik gagal tiga kali.",
  case_changed:
    "Data pesanan berubah sesudah dibekukan, jadi laporan tidak disusun.",
  stored_data_incomplete:
    "Data pesanan tersimpan tidak lengkap, jadi tidak ada yang diambil ulang.",
  clinic_step_failed: "Satu langkah gagal berulang kali.",
  // Review 292-N8: two codes of the data steps that used to show raw.
  questions_invalid:
    "Daftar pertanyaan audit tidak lolos pemeriksaan sesudah dua kali disusun, jadi pesanan berhenti.",
  brands_invalid:
    "Daftar nama klinik lain di jawaban AI tidak lolos pemeriksaan sesudah dua kali disusun, jadi pesanan berhenti.",
  // PR E5c (Fable, PR #269 note 1): what Lanjutkan will do, exactly.
  model_cut:
    "Jawaban model terpotong pada batas keluaran. Pesanan berhenti dan tidak mengirim ulang apa pun sendiri. Lanjutkan mengirim permintaan yang terpotong itu satu kali lagi, dengan batas keluaran terbesar yang sudah diizinkan untuknya, dan biayanya dihitung lagi. Bila terpotong lagi, pesanan menunggu lagi. Bagian temuan L1 yang pernah terpotong tidak dikirim utuh lagi: yang dikirim hanya paruhnya yang belum tersimpan. Bagian dengan kurang dari dua bukti tidak bisa dipecah, jadi Lanjutkan tidak mengirim apa pun untuknya; pilih Ke bengkel.",
  model_timeout:
    "Panggilan model berhenti pada batas waktu. Pesanan berhenti dan tidak mengirim ulang apa pun sendiri. Lanjutkan mengirim permintaan yang sama satu kali lagi, dan biayanya dihitung lagi. Bila berhenti lagi, pesanan menunggu lagi.",
  model_time_short:
    "Batas keluaran panggilan berikutnya tidak muat dalam 80% batas waktu, jadi panggilan itu tidak dikirim.",
  order_refused: "Pencatat biaya menolak panggilan untuk pesanan ini.",
  daily_limit:
    "Batas biaya harian atau pencatat biaya menolak panggilan tiga kali.",
  fakta_models_unavailable:
    "Model untuk laporan fakta tidak tersedia di server, jadi laporan tidak disusun.",
  deadline: "Tenggat internal terlewati.",
  region_mismatch: "Situs tidak punya cabang di wilayah yang dipesan.",
  report_held: "Laporan ditahan oleh pemeriksaan.",
  report_done: "Laporan siap ditinjau.",
  // Gold recipe port, PR 6b-2: every reason a gold recipe ("emas") order
  // waits for (`KodeTunggu` in emas/langkah.ts), in plain words. The
  // founder is not a programmer (fix round 1 of #292): a build is "versi
  // mesin" here and a paid model call is "langkah berbayar".
  emas_tanpa_build:
    "Mesin yang berjalan tidak punya nomor versi, jadi resep emas tidak menjalankan langkah berbayar.",
  emas_build_beda:
    "Mesin diperbarui sesudah pesanan ini diterima. Pesanan hanya berlanjut di versi mesin asalnya, atau di versi baru yang Anda setujui.",
  emas_tak_pasti:
    "Satu langkah berbayar tercatat tanpa hasil. Permintaannya mungkin sudah terkirim dan ditagih, jadi biayanya dihitung penuh. Langkah itu tidak dijalankan lagi tanpa Lanjutkan.",
  emas_bukti_terpotong:
    "Satu catatan data tersimpan terpotong, jadi laporan tidak disusun dari bukti yang tidak utuh.",
  emas_tanpa_bentuk_nama:
    "Pesanan belum punya daftar bentuk nama klinik, jadi laporan tidak disusun.",
  emas_aturan_hitung:
    "Buku fakta pesanan ini dihitung dengan aturan hitung yang lain, jadi laporan tidak disusun.",
  emas_tanpa_lampiran:
    "Lampiran pertanyaan dan jawaban tidak bisa dirakit, jadi laporan tidak disusun.",
  emas_kasus:
    "Pesanan belum punya data beku atau waktu mulai, jadi laporan tidak disusun.",
  emas_sidik_beda:
    "Jawaban tersimpan dibuat untuk teks atau setelan yang berbeda dari langkah itu sekarang, jadi jawaban itu tidak dipakai.",
  emas_bahan_beda:
    "Bahan penyelidik berubah sesudah langkah berbayar pertama, jadi langkah berikutnya tidak dijalankan.",
  // True at the first wait (one try and its automatic retry) and after
  // every Lanjutkan that failed again.
  emas_gagal_teknis:
    "Satu langkah berbayar gagal karena gangguan teknis, juga sesudah dicoba ulang. Lanjutkan menjalankan langkah itu satu kali lagi, dan biayanya dihitung lagi.",
  emas_batas:
    "Langkah berbayar berikutnya bisa melewati batas USD 10 pesanan ini, jadi tidak dijalankan. Lanjutkan tidak menaikkan batas itu.",
  emas_lewat_plafon:
    "Satu langkah berbayar ditagih lebih besar daripada batas atas yang dicadangkan untuknya. Tagihannya dicatat utuh. Tekan Lanjutkan hanya sesudah Anda tahu sebabnya.",
  emas_terlalu_panjang:
    "Laporan atau lampirannya terlalu panjang untuk disimpan utuh, jadi tidak disimpan terpotong.",
  emas_laporan_campur:
    "Catatan laporan sudah ada sebelum laporan dirakit, jadi catatan itu tidak ditimpa.",
  emas_laporan_beda:
    "Catatan laporan yang tersimpan tidak cocok satu sama lain, jadi laporan itu tidak dipakai.",
  emas_salah_jalur:
    "Pesanan resep emas sampai di langkah laporan resep lain, jadi dihentikan sebelum ada langkah berbayar.",
};

/** Gold recipe: two shared reasons read differently on its card. The name
 * classifier has two tries of its own, then one per Lanjutkan
 * (`MAX_NAME_FORM_TRIES_EMAS`), so "tiga kali" is a fakta order's text
 * only; this one is true at the first wait and after every Lanjutkan that
 * failed again. And a paid call is "langkah berbayar" here. */
const EMAS_REASONS: Record<string, string> = {
  name_forms_failed:
    "Penggolongan bentuk nama klinik gagal karena gangguan teknis, juga sesudah dicoba ulang. Lanjutkan mencobanya satu kali lagi, dan biayanya dihitung lagi.",
  order_refused: "Pencatat biaya menolak langkah berbayar untuk pesanan ini.",
};

/** Gold recipe: the reasons a gold recipe order waits at its USD 10 cap
 * (`EMAS_CAP_REASONS` in release.ts). Lanjutkan changes nothing for them. */
const EMAS_CAP_REASONS = ["order_limit", "budget_short", "emas_batas"];

/** A build ("versi mesin" on the card) as the card shows it: a commit id's
 * first seven characters (a commit id is 40 characters; the local stand-in
 * is shown whole). */
function ringkasBuild(build: string): string {
  return build.length === 40 ? build.slice(0, 7) : build;
}

const RESULTS: Record<string, string> = {
  sent: "Laporan terkirim. Penerima mendapat satu email dengan tautan pribadinya.",
  send_pending:
    "Email belum tercatat diterima; mungkin sudah terkirim. Tekan Kirim lagi dulu (hari ini juga); tautannya tetap sama. Tutup mematikan tautan itu.",
  send_unavailable:
    "Pengiriman email belum disiapkan di server. Tidak ada yang dikirim.",
  version_changed:
    "Versi laporan berubah sejak kartu dibuka, jadi tidak ada yang dikirim. Kartu sudah dimuat ulang; tinjau lagi sebelum Kirim.",
  not_ready: "Belum ada laporan yang bisa dikirim.",
  released:
    "Versi ini sudah dilepas. Tekan Kirim lagi untuk mengirim email yang sama, atau Tutup.",
  limit_used:
    "Batas pesanan sudah dinaikkan sekali (paling banyak USD 20). Pesanan tetap menunggu: pilih Ke bengkel atau Tutup.",
  resumed: "Pesanan berjalan lagi dari langkah terakhir.",
  cap_full:
    "Batas harian tidak cukup untuk menaikkan batas pesanan. Coba lagi besok.",
  bengkel: "Pesanan ditandai ke bengkel. Mesin berhenti.",
  closed: "Pesanan ditutup. Tidak ada email yang dikirim.",
  not_waiting: "Pesanan ini tidak sedang menunggu Anda.",
  printed: "PDF versi ini dicetak ulang dan terbuka dengan Lampiran A dan B.",
  print_failed: "PDF versi ini belum lolos. Lihat masalahnya di bagian PDF.",
  approved:
    "Calon prioritas disetujui. Laporan disusun ulang sebagai versi baru; periksa lagi sebelum Kirim.",
  stale:
    "Versi laporan berubah sejak kartu dibuka. Kartu sudah dimuat ulang; setujui lagi bila masih perlu.",
  not_candidate: "Saran itu bukan calon prioritas di versi ini.",
  // Gold recipe port, PR 6b-2.
  emas_belum_kirim:
    "Laporan resep emas belum bisa dikirim. Halaman laporan, PDF, dan lampirannya belum dibangun, jadi tidak ada yang dicetak atau dikirim.",
  emas_cap:
    "Pesanan ini berhenti di batas USD 10, dan Lanjutkan tidak menaikkan batas itu. Pesanan tetap menunggu. Pilih Ke bengkel atau Tutup.",
  build_approved:
    "Versi mesin baru disetujui. Pesanan berjalan lagi, dan semua langkah berbayar dijalankan lagi dari awal.",
  build_changed:
    "Versi mesin yang berjalan sudah berubah sejak kartu ini dibuka, jadi tidak ada yang disetujui. Tekan Lanjutkan agar mesin memeriksa versi yang sekarang.",
};

/** A token count in Indonesian digits (40.000). */
function token(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Why the order stopped; for an L3 call on its allowance ladder, exactly
 * what Lanjutkan will send next. */
function reasonText(card: ReviewData): string {
  const l3 = card.l3Lanjut;
  if (l3 && (card.reason === "model_cut" || card.reason === "model_timeout")) {
    const what =
      l3.langkah === "naskah-ulang" ? "Tulis ulang naskah L3" : "Naskah L3";
    const stopped =
      card.reason === "model_cut"
        ? "terpotong pada batas keluaran"
        : "berhenti pada batas waktu";
    if (l3.jatah === null)
      return `${what} ${stopped}. Semua jatah sudah dicoba, sampai ${token(L3_TOP)} token, jadi Lanjutkan tidak mengirim apa pun lagi. Pilih Ke bengkel.`;
    return `${what} ${stopped}. Pesanan berhenti dan tidak mengirim ulang apa pun sendiri. Bila Anda menekan Lanjutkan, naskah dicoba ulang dengan jatah ${token(l3.jatah)} token, dan biayanya dihitung lagi. Jatah yang sudah dicoba tidak dipakai lagi. Bila terpotong lagi, naskah dicoba ulang sendiri dengan jatah berikutnya, sampai ${token(L3_TOP)} token; sesudah itu pesanan menunggu lagi.`;
  }
  // Gold recipe: a wait at the USD 10 cap says what Lanjutkan will not do.
  if (
    card.recipe === "emas" &&
    (card.reason === "order_limit" || card.reason === "budget_short")
  )
    return `${REASONS[card.reason]} Untuk resep emas, batasnya USD 10 untuk seluruh pesanan, dan Lanjutkan tidak menaikkannya.`;
  if (card.recipe === "emas" && card.reason && EMAS_REASONS[card.reason])
    return EMAS_REASONS[card.reason];
  return card.reason ? (REASONS[card.reason] ?? card.reason) : "-";
}

/** The top of the L3 allowance ladder. */
const L3_TOP = L3_JATAH[L3_JATAH.length - 1];

function status(card: ReviewData): string {
  if (card.state === "failed" && card.failureCode === "closed_by_founder")
    return "Ditutup";
  if (card.released) return "Dilepas, email belum diterima";
  if (card.releaseStatus === "awaiting") return "Menunggu Anda";
  if (card.releaseStatus === "bengkel") return "Di bengkel";
  if (card.state === "running" || card.state === "reporting")
    return "Sedang berjalan";
  if (card.state === "delivered") return "Terkirim";
  return "Berhenti";
}

function when(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  });
}

/**
 * Spec 032 R-09: the review card. The code is asked first and sent in the
 * request body only; nothing about the order is shown until the server has
 * checked it. Kirim sends back the version the card shows (R-15).
 *
 * Gold recipe port, PR 6b-2: a gold recipe ("emas") order shows why it
 * waits (the reason in plain words and the text its step saved), and, for a
 * wait on a new build ("versi mesin baru"), the approval with its warning.
 * Its report cannot be read or sent from the card yet.
 */
export default function ReviewCardView({
  orderNumber,
}: {
  orderNumber: string;
}) {
  const [code, setCode] = useState("");
  const [card, setCard] = useState<ReviewData | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(action: Action, nomor?: number) {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/clinic-orders/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        test_pass_code: code.trim(),
        order_number: orderNumber,
        action,
        ...(action === "kirim" || action === "setujui"
          ? { version: card?.version ?? null }
          : {}),
        ...(action === "setujui" ? { nomor } : {}),
        // Gold recipe: the approval names the build and the wait shown.
        ...(action === "setujui_build"
          ? {
              build: card?.emas?.tunggu?.build?.berjalan ?? null,
              since: card?.since ?? null,
            }
          : {}),
      }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as {
      result?: string;
      card?: ReviewData;
    } | null;
    setBusy(false);
    if (!response?.ok || !body?.card) {
      setMessage("Kartu belum bisa dibuka. Periksa kode uji, lalu coba lagi.");
      return;
    }
    setCard(body.card);
    if (action !== "view" && body.result)
      setMessage(RESULTS[body.result] ?? null);
  }

  if (!card) {
    return (
      <main className="mx-auto grid max-w-[560px] gap-5 px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="type-heading-lg">Tinjau pesanan uji</h1>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void send("view");
          }}
        >
          <label className="grid gap-2 type-label">
            Kode uji
            <Input
              type="password"
              autoComplete="off"
              maxLength={256}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          {message ? (
            <p role="alert" className="type-copy text-destructive">
              {message}
            </p>
          ) : null}
          <Button
            type="submit"
            disabled={busy}
            className="min-h-11 w-fit rounded-full px-6"
          >
            {busy ? "Memproses…" : "Buka kartu"}
          </Button>
        </form>
      </main>
    );
  }

  const waiting = card.releaseStatus === "awaiting";
  const open =
    card.releaseStatus !== null &&
    (card.state === "running" || card.state === "reporting");
  const emas = card.recipe === "emas" ? (card.emas ?? null) : null;
  // Gold recipe: at the USD 10 cap Lanjutkan changes nothing.
  const emasCap =
    card.recipe === "emas" && EMAS_CAP_REASONS.includes(card.reason ?? "");
  const buildBaru =
    waiting && card.reason === "emas_build_beda"
      ? (emas?.tunggu?.build ?? null)
      : null;
  return (
    <main className="mx-auto grid max-w-[720px] gap-5 px-4 py-8 sm:px-6 sm:py-14">
      <Card>
        <CardHeader>
          <CardTitle className={`type-heading-md ${WRAP}`}>
            {card.orderNumber} · {card.clinic}
          </CardTitle>
          <CardDescription className="type-copy">
            {card.area}
            {card.synthetic ? " · data sintetis" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 type-copy">
          <div>
            <Badge variant={waiting ? "default" : "secondary"}>
              {status(card)}
            </Badge>
          </div>
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">Alasan</dt>
            <dd>
              {reasonText(card)}
              {card.heldStage ? ` (tahap ${card.heldStage})` : ""}
            </dd>
            {emas?.tunggu ? (
              <>
                <dt className="text-muted-foreground">Catatan mesin</dt>
                <dd className={WRAP}>{emas.tunggu.alasan}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Menunggu sejak</dt>
            <dd>{when(card.since)}</dd>
            <dt className="text-muted-foreground">Biaya sejauh ini</dt>
            <dd>
              USD {card.costUsd.toFixed(2)}
              {card.limitUsd !== null
                ? ` dari batas USD ${card.limitUsd.toFixed(2)}`
                : ""}
              {card.extraUsd > 0 ? " (sudah dinaikkan sekali)" : ""}
            </dd>
          </dl>
          {buildBaru ? (
            <div className={`grid gap-2 rounded-md border p-3 ${WRAP}`}>
              <p className="type-label">Versi mesin baru</p>
              <p>
                Pesanan ini diterima di versi mesin{" "}
                {ringkasBuild(buildBaru.asal)}. Mesin sekarang berjalan di versi{" "}
                {ringkasBuild(buildBaru.berjalan)}.
              </p>
              <p className="text-destructive">
                Kalau Anda menyetujui versi baru, semua langkah berbayar
                dijalankan lagi dari awal dan dibayar lagi. Jawaban yang sudah
                tersimpan tidak dipakai. Batas USD 10 tetap berlaku, jadi
                pesanan bisa berhenti lagi di batas itu.
              </p>
              <Button
                variant="outline"
                className="w-fit"
                disabled={busy}
                onClick={() => void send("setujui_build")}
              >
                Setujui versi baru dan lanjutkan
              </Button>
            </div>
          ) : null}
          {card.checks ? (
            <ChecksSection
              checks={card.checks}
              pdf={card.pdf ?? null}
              pdfNote={card.pdfNote ?? null}
              canRetryPdf={
                waiting &&
                !card.released &&
                card.checks.passed &&
                card.reason === "report_done" &&
                (card.pdf ? !card.pdf.ok : card.pdfNote === "print_failed")
              }
              busy={busy}
              onRetryPdf={() => void send("cetak")}
              onApprove={
                waiting && !card.released
                  ? (nomor) => void send("setujui", nomor)
                  : null
              }
            />
          ) : card.report ? (
            <p className="text-muted-foreground">
              Laporan ini belum melewati pemeriksaan kode (dibuat jalur lama),
              jadi Kirim tidak tersedia.
            </p>
          ) : null}
          {!card.checks && card.percobaanGagal?.length ? (
            <div className="grid gap-2">
              <p className="type-label">
                Percobaan panggilan model yang gagal (
                {card.percobaanGagal.length})
              </p>
              <ul className="grid gap-1">
                {card.percobaanGagal.map((g, i) => (
                  <li key={i}>{gagalLine(g)}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {card.nameForms ? <NameFormsSection data={card.nameForms} /> : null}
          {card.report ? (
            <div className="grid gap-2">
              <p className="type-label">{card.report.title}</p>
              <p
                className={`whitespace-pre-line text-muted-foreground ${WRAP}`}
              >
                {card.report.firstSection}
              </p>
              <Accordion>
                <AccordionItem value="laporan">
                  <AccordionTrigger>Lihat laporan lengkap</AccordionTrigger>
                  <AccordionContent className="-mx-4 sm:mx-0">
                    <ClinicReport
                      report={{
                        kind: "clinic-v1",
                        title: card.report.title,
                        markdown: card.report.markdown,
                        overview: card.report.overview,
                      }}
                      synthetic={card.synthetic}
                    />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          ) : emas?.laporan ? (
            <div className={`grid gap-2 ${WRAP}`}>
              <p className="type-label">{emas.laporan.judul}</p>
              <p className="text-muted-foreground">
                Status rakitan: {emas.laporan.status}.
              </p>
              <p>
                Laporan resep emas belum bisa dibaca atau dikirim dari kartu
                ini. Halaman laporan, PDF, dan lampirannya belum dibangun.
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground">Belum ada laporan.</p>
          )}
          {message ? (
            <p role="status" className="type-copy">
              {message}
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          <Button
            disabled={busy || !(card.canSend || card.released)}
            onClick={() => void send("kirim")}
          >
            {card.released ? "Kirim lagi" : "Kirim"}
          </Button>
          <Button
            variant="outline"
            disabled={busy || !waiting || card.released || emasCap}
            onClick={() => void send("lanjutkan")}
          >
            Lanjutkan
          </Button>
          <Button
            variant="outline"
            disabled={busy || !waiting || card.released}
            onClick={() => void send("bengkel")}
          >
            Ke bengkel
          </Button>
          <Button
            variant="destructive"
            disabled={busy || !open}
            onClick={() => void send("tutup")}
          >
            Tutup
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
