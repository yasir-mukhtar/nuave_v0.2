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
import { Textarea } from "@/components/ui/textarea";
import ClinicReport, { type ClinicReportJson } from "@/app/r/ClinicReport";
import ClinicReportV2, { ClinicAppendix } from "@/app/r/ClinicReportV2";
import { pdfFileName } from "@/app/audit/report/report-pdf";
import { L3_JATAH } from "@/lib/clinic-report/call-table";
import {
  isLaporanV2,
  type DokumenEmas,
} from "@/lib/clinic-report/emas/dokumen";
import type {
  BacaKartu,
  BiayaKartu,
  BuktiKartu,
  LangkahKartu,
  PerluDilihat,
  PutusanKartu,
  PutusanTampil,
  UnduhGagalKartu,
} from "@/lib/clinic-report/emas/kartu";
import type { GerbangKirim } from "@/lib/clinic-report/emas/kirim";
import type { Putusan } from "@/lib/clinic-report/emas/putusan";

type ReviewData = {
  orderNumber: string;
  clinic: string;
  area: string;
  /** The stored recipe; absent on a card from before the gold recipe. */
  recipe?: "fakta" | "emas";
  /** Gold recipe port: the wait its step saved, and the assembled report's
   * title and status (PR 6b-2); since PR 7a, what the card shows for
   * reading (`KartuEmas` in emas/kartu.ts). */
  emas?: {
    tunggu: {
      at: string;
      code: string;
      alasan: string;
      langkah: string | null;
      build: { asal: string; berjalan: string } | null;
    } | null;
    laporan: { judul: string; status: string } | null;
    /** PR 6b-3: for a wait on a new build, what a full new run needs and
     * what the order has left. */
    setujuVersi?: {
      needUsd: number;
      roomUsd: number;
      cukup: boolean;
      dariBahan: boolean;
    } | null;
    /** The estimate could not be read when the card was drawn. */
    setujuVersiTakTerbaca?: boolean;
    baca?: BacaKartu | null;
    tidakCocok?: string | null;
    langkah?: LangkahKartu[];
    biaya?: BiayaKartu;
    /** PR 7b: the founder's verdict on the frozen version. */
    putusan?: PutusanKartu | null;
    /** PR 7b: the list "perlu dilihat". The server sends this key only
     * once a verdict on the version exists. */
    perluDilihat?: PerluDilihat | null;
    /** PR 7b: whether Kirim is open, and what is still missing. */
    kirim?: GerbangKirim;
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
  | "setujui_build"
  // Gold recipe port, PR 7a: both PDFs of the version printed and checked.
  | "bukti"
  // Gold recipe port, PR 7b: the founder's verdict on the version shown.
  | "putusan"
  // PR 8: the founder chooses to send the version without PDFs.
  | "tanpa_pdf";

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

/** Two amounts the card compares (what a run needs, what is left), with
 * two decimals: the need rounded up and the room rounded down, so the
 * card never shows a need that looks covered when it is not. */
const naik2 = (usd: number) =>
  (Math.ceil(Math.round(usd * 1e6) / 1e4) / 100).toFixed(2);
const turun2 = (usd: number) =>
  (Math.floor(Math.round(usd * 1e6) / 1e4) / 100).toFixed(2);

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
  // Gold recipe port, PR 7b: the verdict, and Kirim's gate.
  emas_bukan_aksi:
    "Tindakan itu tidak ada untuk laporan resep emas. Tidak ada yang berubah.",
  putusan_dicatat: "Putusan Anda dicatat.",
  putusan_gagal: "Putusan tidak tercatat. Muat ulang kartu, lalu coba lagi.",
  kirim_belum:
    "Laporan ini belum bisa dikirim, jadi tidak ada yang dikirim. Yang masih kurang ada di bagian Kirim pada kartu ini.",
  // Gold recipe port, PR 7a: reading and proof-printing.
  belum_ada: "Belum ada laporan yang bisa dibaca atau dicetak.",
  versi_berubah:
    "Versi laporan berubah sejak kartu dibuka. Kartu sudah dimuat ulang, jadi silakan coba lagi.",
  cetak_tidak_tersedia:
    "Pencetak PDF tidak tersedia di server ini, jadi PDF belum bisa dicetak.",
  cetak_gagal:
    "PDF belum berhasil dicetak. Coba lagi beberapa saat lagi. Kalau tetap gagal, Anda bisa memilih kirim tanpa PDF.",
  cetak_batas:
    "Batas 20 cetakan PDF per hari untuk pesanan ini sudah tercapai, jadi tidak ada yang dicetak. Coba lagi besok sesudah pukul 07.00 WIB.",
  // PR 8: a PDF passes when a real PDF reader opens it.
  unduh_tidak_terbuka:
    "PDF yang baru dicetak tidak bisa dibuka, jadi berkasnya tidak diberikan. Bukti cetak versi ini tidak berubah.",
  bukti_lolos:
    "Kedua PDF versi ini sudah dicetak dan bisa dibuka di pembaca PDF.",
  bukti_gagal: "Belum semua PDF bisa dibuka. Lihat hasilnya di bagian dokumen.",
  tanpa_pdf_dicatat:
    "Pilihan kirim tanpa PDF dicatat untuk versi ini. Tombol Kirim mengirim tautan laporan dan lampirannya.",
  tanpa_pdf_ditolak:
    "Pilihan kirim tanpa PDF tidak tercatat. Pilihan ini hanya ada sesudah PDF versi ini gagal dicetak atau tidak bisa dibuka, dan sebelum laporan dikirim.",
  emas_cap:
    "Pesanan ini berhenti di batas USD 10, dan Lanjutkan tidak menaikkan batas itu. Pesanan tetap menunggu. Pilih Ke bengkel atau Tutup.",
  build_approved:
    "Versi mesin baru disetujui. Pesanan berjalan lagi, dan semua langkah berbayar dijalankan lagi dari awal.",
  build_changed:
    "Versi mesin yang berjalan sudah berubah sejak kartu ini dibuka, jadi tidak ada yang disetujui. Tekan Lanjutkan agar mesin memeriksa versi yang sekarang.",
  // PR 6b-3 (292b-N1): the two amounts are in the box above.
  build_kurang:
    "Versi baru tidak disetujui, dan pesanan tetap menunggu seperti sebelumnya. Sisa batas biaya pesanan ini tidak cukup untuk menjalankan semua langkah berbayar lagi dari awal. Kedua angkanya ada di kotak Versi mesin baru.",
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
  // PR 6b-3: a gate that refuses says that the order is not expected to
  // finish inside its cap, and what is left. It is the gate's estimate, so
  // it is said as one, and the card speaks of no raise (review 294-N7).
  if (card.recipe === "emas" && card.reason === "budget_short")
    return `${REASONS.budget_short} Pesanan ini diperkirakan tidak bisa selesai di dalam batas USD 10. Yang tersisa adalah Ke bengkel atau Tutup.`;
  if (card.recipe === "emas" && card.reason === "order_limit")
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

/** Gold recipe port, PR 7a: a document as the founder's preview shows it
 * (the report or the appendix, as the pages draw them). */
type Pratinjau = {
  dokumen: DokumenEmas;
  title: string;
  markdown: string;
  overview: NonNullable<ClinicReportJson["overview"]> | null;
};

/** A cost on the card: "USD 0.0500". */
const usd4 = (n: number) => `USD ${n.toFixed(4)}`;

/** "107,3 detik". */
const detik = (ms: number) =>
  `${(Math.round(ms / 100) / 10).toString().replace(".", ",")} detik`;

/** The proof print of one document, in a sentence. PR 8: it passes when
 * a real PDF reader opens it; its notes are said apart. */
function buktiText(nama: string, b: BuktiKartu | null | undefined): string {
  if (!b) return `PDF ${nama} belum dicetak.`;
  if (b.ok)
    return `PDF ${nama} bisa dibuka di pembaca PDF, ${b.pages} halaman, dicetak ${when(b.printedAt)}.`;
  if (b.gagalCetak)
    return `PDF ${nama} gagal dicetak (dicoba ${when(b.printedAt)}).`;
  return `PDF ${nama} tidak bisa dibuka di pembaca PDF (dicetak ${when(b.printedAt)}).`;
}

/** PR 8: the latest download of one document that failed, in a sentence.
 * It changes no proof. */
function unduhGagalText(nama: string, u: UnduhGagalKartu): string {
  return `Unduhan terakhir PDF ${nama} gagal pada ${when(u.printedAt)} karena PDF-nya ${u.gagalCetak ? "gagal dicetak" : "tidak bisa dibuka"}. Unduhan ini tidak mengubah bukti cetak.`;
}

/** One paid step on a line: who, which, how it ended, its time, and what
 * the cost record (the spend ledger) holds for it. */
function langkahLine(l: LangkahKartu, tampilVersi: boolean): string {
  const biaya =
    l.biayaUsd === null || l.ditagih === null
      ? "tanpa catatan biaya"
      : l.ditagih
        ? `${usd4(l.biayaUsd)} ditagih`
        : `${usd4(l.biayaUsd)} ditahan (batas atas, penyedia tidak mengirim tagihan)`;
  return `${l.peran ? `${l.peran} · ` : ""}${l.langkah} (percobaan ${l.percobaan}): ${l.hasil}${l.ms === null ? "" : `, ${detik(l.ms)}`}${l.lewat192 ? ", lebih dari 192 detik" : ""}, ${biaya}${tampilVersi ? `, versi mesin ${ringkasBuild(l.versiMesin)}` : ""}`;
}

/** A verdict as the card names it. */
const NAMA_PUTUSAN: Record<Putusan, string> = {
  layak: "layak kirim",
  belum: "belum",
};

/** One verdict on a line: which, when, and the founder's own note. */
function PutusanLine({
  awal,
  p,
  className,
}: {
  awal: string;
  p: PutusanTampil;
  className?: string;
}) {
  return (
    <div className={`grid gap-1 ${className ?? ""}`}>
      <p>
        {awal} &quot;{NAMA_PUTUSAN[p.putusan]}&quot;, dicatat {when(p.at)}.
      </p>
      {p.catatan ? (
        <p className={`whitespace-pre-line ${WRAP}`}>
          Catatan Anda waktu itu berbunyi &quot;{p.catatan}&quot;.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Gold recipe port, PR 7b: the fact checker's flags, shown only after the
 * founder's verdict on the version (the server sends none before it). A
 * list to look at: it never holds the report and never changes it.
 */
function PerluDilihatBox({ data }: { data: PerluDilihat | null }) {
  if (!data)
    return (
      <div className={`grid gap-1 rounded-md border p-3 ${WRAP}`}>
        <p className="type-label">Perlu dilihat</p>
        <p className="text-destructive">
          Daftar perlu dilihat tidak bisa dibaca dari catatan pesanan ini.
        </p>
      </div>
    );
  const lipat = (judul: string, list: PerluDilihat["takTercek"]) =>
    list.length ? (
      <details>
        <summary>
          {judul} ({list.length})
        </summary>
        <ul className="mt-1 grid gap-2">
          {list.map((t, i) => (
            <li key={i}>
              Baris {t.baris}. {t.alasan}
              <span className="block border-l-2 pl-2 text-muted-foreground">
                {t.kalimat}
              </span>
            </li>
          ))}
        </ul>
      </details>
    ) : null;
  return (
    <div className={`grid gap-2 rounded-md border p-3 ${WRAP}`}>
      <p className="type-label">Perlu dilihat ({data.jumlah.tanda} tanda)</p>
      <p className="text-muted-foreground">
        Daftar ini dibuat mesin sesudah laporan selesai. Tidak ada yang diubah
        di laporan, dan daftar ini tidak menahan laporan. Tanda berarti perlu
        dilihat, belum tentu salah.
      </p>
      <p className="text-muted-foreground">
        Daftar ini tidak memeriksa tafsir, sebab-akibat, dan generalisasi.
        Daftar ini juga tidak memeriksa fakta benar di cerita yang salah, aturan
        hitung buku fakta sendiri, dan saran yang sudah dikerjakan klinik di
        tempat yang tidak dibaca mesin.
      </p>
      {data.dipotong ? (
        <p className="font-medium text-destructive">
          Daftar ini tersimpan terpotong karena terlalu panjang. Yang tampil{" "}
          {data.tampil} dari {data.jumlah.tanda} tanda. Kalimat yang tidak bisa
          dicek otomatis tidak ikut tersimpan.
        </p>
      ) : null}
      {data.diperiksa ? (
        <p className="text-muted-foreground">{data.diperiksa}</p>
      ) : null}
      <p className="text-muted-foreground">
        Kalimat berangka yang tidak bisa dicek otomatis ada{" "}
        {data.jumlah.takTercek}, dan klaim ketiadaan yang tidak bisa dicek
        otomatis ada {data.jumlah.ketiadaanTakTercek}. Keduanya bukan tanda
        salah.
      </p>
      {data.jumlah.tanda === 0 ? <p>Tidak ada tanda.</p> : null}
      {data.kelompok.map((k, i) => (
        <div key={i} className="grid gap-1">
          <p className="type-label">
            {k.judul} ({k.tanda.length})
          </p>
          <ul className="grid gap-2">
            {k.tanda.map((t, j) => (
              <li key={j}>
                Baris {t.baris}. {t.alasan}
                <span className="block border-l-2 pl-2 text-muted-foreground">
                  {t.kalimat}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {lipat("Kalimat berangka yang tidak bisa dicek otomatis", data.takTercek)}
      {lipat(
        "Klaim ketiadaan yang tidak bisa dicek otomatis",
        data.ketiadaanTakTercek,
      )}
    </div>
  );
}

/**
 * Gold recipe port, PR 7a: a finished gold recipe report on the card, for
 * reading. Its READY status and reasons, the warnings, the two documents
 * with their previews and proof PDFs, and the paid steps with their cost
 * from the spend ledger. PR 7b: the founder's verdict on the version, the
 * fact checker's flags once the verdict exists, and what Kirim still
 * needs. The Kirim button itself is in the card's footer.
 */
function EmasBaca({
  judul,
  baca,
  langkah,
  biaya,
  synthetic,
  busy,
  putusan,
  perluDilihat,
  kirim,
  bisaPutus,
  dilepas,
  terkirim,
  onBaca,
  onUnduh,
  onBukti,
  onTanpaPdf,
  onPutusan,
}: {
  judul: string;
  baca: BacaKartu;
  langkah: LangkahKartu[];
  biaya: BiayaKartu | null;
  synthetic: boolean;
  busy: boolean;
  putusan: PutusanKartu | null;
  /** `undefined`: the server sent no list (no verdict yet). */
  perluDilihat: PerluDilihat | null | undefined;
  kirim: GerbangKirim | null;
  /** A verdict can be given or changed now. */
  bisaPutus: boolean;
  /** Kirim released this version; its email is not accepted yet. */
  dilepas: boolean;
  /** The order is delivered. */
  terkirim: boolean;
  onBaca: (dokumen: DokumenEmas) => void;
  onUnduh: (dokumen: DokumenEmas) => void;
  onBukti: () => void;
  /** PR 8: the founder chooses to send the version without PDFs. */
  onTanpaPdf: () => void;
  onPutusan: (putusan: Putusan, catatan: string) => void;
}) {
  const [catatan, setCatatan] = useState("");
  // Review 296-N7: the choice is final for the version, so it takes a
  // second, explicit click.
  const [yakinTanpaPdf, setYakinTanpaPdf] = useState(false);
  const versiMesin = new Set(langkah.map((l) => l.versiMesin));
  const DOKUMEN: Array<[DokumenEmas, string]> = [
    ["laporan", "laporan"],
    ["lampiran", "lampiran"],
  ];
  const semuaLolos = DOKUMEN.every(([d]) => baca.pdf[d]?.ok);
  return (
    <div className={`grid gap-3 ${WRAP}`}>
      <p className="type-label">{judul}</p>
      {/* A skipped extra step is part of the status, and stands out. */}
      <p
        className={
          !baca.siap || baca.dilewati?.length
            ? "font-medium text-destructive"
            : "text-muted-foreground"
        }
      >
        Laporan ini {baca.status.charAt(0).toLowerCase()}
        {baca.status.slice(1)}.
      </p>
      {/* PR 6b-3: a step skipped for the USD 10 cap, said with the status,
          and what that means for the clinic test. */}
      {baca.lewatBiaya?.length ? (
        <div className="grid gap-1 font-medium text-destructive">
          {baca.lewatBiaya.map((k, i) => (
            <p key={i}>{k}</p>
          ))}
          {baca.bukanHasilUji ? (
            <p>
              Karena itu, laporan ini tidak dihitung sebagai hasil uji klinik.
            </p>
          ) : null}
        </div>
      ) : null}
      {baca.siap ? null : (
        <div className="grid gap-1">
          <p>
            Mesin menahan laporan ini karena belum lengkap. Anda tetap bisa
            membacanya di bawah, tetapi laporan ini tidak bisa dicetak sebagai
            PDF atau dikirim.
          </p>
          <p className="type-label">Yang kurang</p>
          <ul className="grid list-disc gap-1 pl-5">
            {baca.alasan.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {baca.peringatan.length ? (
        <div className="grid gap-1">
          <p className="type-label">Perlu Anda ketahui</p>
          <ul className="grid list-disc gap-1 pl-5">
            {baca.peringatan.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {/* PR 8 (the founder, 14 December 2026): format problems are
          warnings, shown before the verdict. They never hold the report
          and are no condition of Kirim. */}
      {baca.bentuk?.length ? (
        <div className="grid gap-1" data-bentuk>
          <p className="type-label">Bentuk tulisan yang perlu Anda periksa</p>
          <p>
            Mesin menemukan bentuk tulisan yang tidak sesuai aturan. Laporan ini
            tetap siap dibaca dan tetap bisa dikirim. Periksa bagian itu saat
            membaca, lalu beri putusan Anda.
          </p>
          <ul className="grid list-disc gap-1 pl-5">
            {baca.bentuk.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {baca.masalahVersi.length ? (
        <div className="grid gap-1 text-destructive">
          <p className="type-label">Laporan ini belum bisa disiapkan</p>
          <ul className="grid list-disc gap-1 pl-5">
            {baca.masalahVersi.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-muted-foreground">
        {baca.versi
          ? `Versi laporan ${baca.versi.slice(0, 12)}, `
          : "Versi laporan belum ada, "}
        dirakit oleh versi mesin {ringkasBuild(baca.versiMesin)}.
      </p>
      <div className="grid gap-2 rounded-md border p-3">
        <p className="type-label">Dua dokumen, seperti yang dilihat klinik</p>
        {DOKUMEN.map(([d, nama]) => (
          <div key={d} className="grid gap-1">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={busy || (baca.siap && !baca.versi)}
                onClick={() => onBaca(d)}
              >
                Baca {nama}
              </Button>
              {baca.versi ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => onUnduh(d)}
                >
                  Unduh PDF {nama}
                </Button>
              ) : null}
            </div>
            {baca.versi ? (
              <p
                className={
                  baca.pdf[d] && !baca.pdf[d]!.ok
                    ? "text-destructive"
                    : "text-muted-foreground"
                }
              >
                {buktiText(nama, baca.pdf[d])}
              </p>
            ) : null}
            {/* PR 8: notes on the content, never a condition. */}
            {baca.versi && baca.pdf[d]?.catatan?.length ? (
              <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
                {baca.pdf[d]!.catatan.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            ) : null}
            {baca.versi && baca.unduhGagal?.[d] ? (
              <p className="text-muted-foreground">
                {unduhGagalText(nama, baca.unduhGagal[d]!)}
              </p>
            ) : null}
          </div>
        ))}
        {baca.versi && !semuaLolos ? (
          <Button
            variant="outline"
            className="w-fit"
            disabled={busy}
            onClick={onBukti}
          >
            Cetak dan periksa kedua PDF
          </Button>
        ) : null}
        {/* PR 8 (the founder, 14 December 2026): after a proof print
            failed, the two web links may go out without PDFs. */}
        {baca.versi && baca.tanpaPdf?.dipilih ? (
          <p className="font-medium text-destructive" data-tanpa-pdf>
            Anda memilih kirim tanpa PDF untuk versi ini, karena PDF-nya tidak
            bisa dicetak atau diperiksa. Klinik tetap menerima tautan ke laporan
            dan lampirannya.
          </p>
        ) : baca.versi && baca.tanpaPdf?.boleh && !semuaLolos ? (
          <div className="grid gap-2" data-tanpa-pdf>
            <p>
              PDF versi ini tidak bisa dicetak atau dibuka. Anda bisa tetap
              mengirim tautan laporan dan lampirannya tanpa PDF. Putusan layak
              kirim tetap diperlukan.
            </p>
            {yakinTanpaPdf ? (
              <>
                <p className="font-medium">
                  Pilihan ini tidak bisa dibatalkan untuk versi ini. Laporan
                  belum dikirim sampai Anda menekan Kirim.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    className="w-fit"
                    disabled={busy}
                    onClick={() => {
                      setYakinTanpaPdf(false);
                      onTanpaPdf();
                    }}
                  >
                    Ya, pilih kirim tanpa PDF
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-fit"
                    disabled={busy}
                    onClick={() => setYakinTanpaPdf(false)}
                  >
                    Batal
                  </Button>
                </div>
              </>
            ) : (
              <Button
                variant="outline"
                className="w-fit"
                disabled={busy}
                onClick={() => setYakinTanpaPdf(true)}
              >
                Pilih kirim tanpa PDF
              </Button>
            )}
          </div>
        ) : null}
      </div>
      {baca.siap && baca.versi ? (
        <div className="grid gap-2 rounded-md border p-3" data-putusan>
          <p className="type-label">Putusan Anda untuk versi ini</p>
          {putusan ? (
            <>
              <PutusanLine
                awal="Putusan Anda sekarang"
                p={putusan.sekarang}
                className={
                  putusan.sekarang.putusan === "layak"
                    ? ""
                    : "font-medium text-destructive"
                }
              />
              {putusan.pertama ? (
                <PutusanLine
                  awal="Putusan pertama Anda"
                  p={putusan.pertama}
                  className="text-muted-foreground"
                />
              ) : null}
            </>
          ) : (
            <p>
              Belum ada putusan. Baca laporan dan lampirannya dulu, lalu pilih
              salah satu. Daftar perlu dilihat dari mesin baru tampil sesudah
              Anda memberi putusan.
            </p>
          )}
          {bisaPutus ? (
            <>
              <label className="grid gap-1 type-label">
                Catatan (boleh kosong)
                <Textarea
                  maxLength={1000}
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => onPutusan("layak", catatan)}
                >
                  Layak kirim
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => onPutusan("belum", catatan)}
                >
                  Belum
                </Button>
              </div>
              {putusan ? (
                <p className="text-muted-foreground">
                  Anda bisa mengubah putusan sampai laporan dikirim. Putusan
                  pertama tetap tercatat.
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      {perluDilihat !== undefined ? (
        <PerluDilihatBox data={perluDilihat} />
      ) : null}
      <div className="grid gap-1" data-kirim>
        <p className="type-label">Kirim</p>
        {terkirim ? (
          <p>
            Laporan ini sudah terkirim ke klinik dalam satu email, dengan tautan
            ke laporan dan lampirannya.
          </p>
        ) : dilepas ? (
          <p>
            Versi ini sudah dilepas, tetapi emailnya belum tercatat diterima.
            Tekan Kirim lagi untuk mengirim email yang sama.
          </p>
        ) : kirim?.bisa ? (
          <p>
            Semua syarat terpenuhi. Tombol Kirim di bawah mengirim versi ini ke
            klinik dalam satu email, dengan tautan ke laporan dan lampirannya.
          </p>
        ) : (
          <>
            <p>Laporan ini belum bisa dikirim. Yang masih kurang</p>
            <ul className="grid list-disc gap-1 pl-5">
              {(kirim?.kurang ?? []).map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      {langkah.length ? (
        <Accordion>
          <AccordionItem value="langkah">
            <AccordionTrigger>
              Langkah berbayar ({langkah.length})
            </AccordionTrigger>
            <AccordionContent>
              <div className="grid gap-2">
                {synthetic ? (
                  <p className="text-muted-foreground">
                    Pesanan sintetis tidak memakai layanan berbayar, jadi tidak
                    ada biaya yang dicatat.
                  </p>
                ) : biaya ? (
                  <p>
                    Ditagih penyedia {usd4(biaya.ditagihUsd)}. Ditahan di batas
                    atas, karena penyedia tidak mengirim tagihan,{" "}
                    {usd4(biaya.ditahanUsd)}. Dari jumlah itu, langkah resep{" "}
                    {usd4(biaya.resepUsd)}, sedangkan pengambilan data dan
                    penggolongan nama {usd4(biaya.lainUsd)} ({biaya.lainJumlah}{" "}
                    catatan biaya).
                  </p>
                ) : null}
                <ul className="grid gap-1">
                  {langkah.map((l, i) => (
                    <li key={i}>{langkahLine(l, versiMesin.size > 1)}</li>
                  ))}
                </ul>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : null}
      {baca.catatan.length ? (
        <Accordion>
          <AccordionItem value="catatan">
            <AccordionTrigger>
              Catatan rakitan ({baca.catatan.length})
            </AccordionTrigger>
            <AccordionContent>
              <ul className="grid list-disc gap-1 pl-5">
                {baca.catatan.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : null}
    </div>
  );
}

/**
 * Spec 032 R-09: the review card. The code is asked first and sent in the
 * request body only; nothing about the order is shown until the server has
 * checked it. Kirim sends back the version the card shows (R-15).
 *
 * Gold recipe port, PR 6b-2: a gold recipe ("emas") order shows why it
 * waits (the reason in plain words and the text its step saved), and, for a
 * wait on a new build ("versi mesin baru"), the approval with its warning.
 * PR 7a: its finished report can be read here, as the two documents a
 * clinic would see (the same components, with no customer link), and both
 * PDFs can be printed, checked and downloaded. PR 7b: the founder gives
 * his verdict on the version, sees the fact checker's flags after it, and
 * Kirim opens once the server's gate is passed (`card.canSend`).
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
  // Gold recipe port, PR 7a: the document the founder is reading.
  const [pratinjau, setPratinjau] = useState<Pratinjau | null>(null);

  /** A reading action of a gold recipe report: the request, with the
   * version the card shows. */
  function mintaEmas(action: "baca" | "unduh", dokumen: DokumenEmas) {
    return fetch("/api/clinic-orders/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        test_pass_code: code.trim(),
        order_number: orderNumber,
        action,
        dokumen,
        version: card?.emas?.baca?.versi ?? null,
      }),
    }).catch(() => null);
  }

  /** The card and the message of an answer that is no document. */
  function terima(
    body: { result?: string; card?: ReviewData; masalah?: string[] } | null,
  ) {
    if (!body?.card) {
      setMessage("Kartu belum bisa dibuka. Periksa kode uji, lalu coba lagi.");
      return;
    }
    setCard(body.card);
    const pesan = (body.result && RESULTS[body.result]) || null;
    // A refused download says what its check found.
    setMessage(
      pesan && Array.isArray(body.masalah) && body.masalah.length
        ? `${pesan} ${body.masalah.join(" ")}`
        : pesan,
    );
  }

  /** Opens one document of the report as a clinic would see it. */
  async function baca(dokumen: DokumenEmas) {
    setBusy(true);
    setMessage(null);
    const response = await mintaEmas("baca", dokumen);
    const body = (await response?.json().catch(() => null)) as {
      result?: string;
      card?: ReviewData;
      dokumen?: unknown;
    } | null;
    setBusy(false);
    const isi = body?.dokumen as
      { title?: unknown; markdown?: unknown } | undefined;
    if (
      response?.ok &&
      body?.result === "dokumen" &&
      typeof isi?.title === "string" &&
      typeof isi.markdown === "string"
    ) {
      if (body.card) setCard(body.card);
      setPratinjau({
        dokumen,
        title: isi.title,
        markdown: isi.markdown,
        // Only a frozen version carries the mock-up's object; a held
        // report keeps the body's quoted block.
        overview: isLaporanV2(isi) ? isi.overview : null,
      });
      window.scrollTo?.(0, 0);
      return;
    }
    setPratinjau(null);
    terima(response?.ok ? body : null);
  }

  /** Prints one document again and saves the PDF file. */
  async function unduh(dokumen: DokumenEmas) {
    setBusy(true);
    setMessage(null);
    const response = await mintaEmas("unduh", dokumen);
    if (
      response?.ok &&
      response.headers.get("content-type")?.includes("application/pdf")
    ) {
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = pdfFileName(response.headers.get("Content-Disposition"));
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setBusy(false);
      // The card again, with the result of this print's check.
      await send("view");
      return;
    }
    const body = (await response?.json().catch(() => null)) as {
      result?: string;
      card?: ReviewData;
      masalah?: string[];
    } | null;
    setBusy(false);
    terima(response?.ok ? body : null);
  }

  async function send(
    action: Action,
    nomor?: number,
    lain: Record<string, unknown> = {},
  ) {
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
          ? {
              // A gold recipe order's version is the frozen one it shows.
              version:
                (card?.recipe === "emas" && action === "kirim"
                  ? card.emas?.baca?.versi
                  : card?.version) ?? null,
            }
          : {}),
        ...(action === "bukti" || action === "putusan" || action === "tanpa_pdf"
          ? { version: card?.emas?.baca?.versi ?? null }
          : {}),
        ...lain,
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

  const emas = card.recipe === "emas" ? (card.emas ?? null) : null;
  // Gold recipe port, PR 7a: the founder's preview. The same components
  // the clinic's pages use, with no link: the way to the other document is
  // a button, and "Kembali ke kartu" closes the preview.
  if (pratinjau) {
    const lain = pratinjau.dokumen === "laporan" ? "lampiran" : "laporan";
    return (
      <div data-pratinjau={pratinjau.dokumen}>
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-2 type-copy">
          <p>
            Pratinjau untuk Anda. {card.orderNumber} belum dikirim ke klinik.
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setPratinjau(null)}
          >
            Kembali ke kartu
          </Button>
        </div>
        {pratinjau.dokumen === "laporan" ? (
          <ClinicReportV2
            report={pratinjau}
            synthetic={card.synthetic}
            appendix={{ onOpen: () => void baca(lain) }}
          />
        ) : (
          <ClinicAppendix
            appendix={pratinjau}
            synthetic={card.synthetic}
            report={{ onOpen: () => void baca(lain) }}
          />
        )}
      </div>
    );
  }

  const waiting = card.releaseStatus === "awaiting";
  const open =
    card.releaseStatus !== null &&
    (card.state === "running" || card.state === "reporting");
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
              {emas?.setujuVersi ? (
                <p>
                  Menjalankan semuanya lagi butuh{" "}
                  {emas.setujuVersi.dariBahan ? "kira-kira " : ""}USD{" "}
                  {naik2(emas.setujuVersi.needUsd)}
                  {emas.setujuVersi.dariBahan
                    ? ", dihitung dari bahan pesanan ini"
                    : ""}
                  . Sisa batas biaya pesanan ini USD{" "}
                  {turun2(emas.setujuVersi.roomUsd)}.
                </p>
              ) : null}
              {emas?.setujuVersi && !emas.setujuVersi.cukup ? (
                <p className="font-medium text-destructive">
                  Sisa itu tidak cukup, jadi versi baru tidak bisa disetujui
                  untuk pesanan ini. Kalau disetujui, pesanan akan berhenti
                  untuk seterusnya sebelum ada laporan. Pesanan ini hanya bisa
                  berlanjut di versi mesin asalnya. Kembalikan mesin ke versi{" "}
                  {ringkasBuild(buildBaru.asal)}, lalu tekan Lanjutkan. Kalau
                  itu tidak mungkin, pilih Ke bengkel atau Tutup.
                </p>
              ) : null}
              {emas?.setujuVersiTakTerbaca ? (
                <p className="font-medium text-destructive">
                  Perkiraan biaya untuk versi baru belum bisa dibaca saat ini,
                  jadi versi baru belum bisa disetujui. Coba buka kartu ini lagi
                  nanti.
                </p>
              ) : null}
              <Button
                variant="outline"
                className="w-fit"
                disabled={
                  busy ||
                  emas?.setujuVersi?.cukup === false ||
                  emas?.setujuVersiTakTerbaca === true
                }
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
          ) : emas?.laporan && emas.baca ? (
            <EmasBaca
              judul={emas.laporan.judul}
              baca={emas.baca}
              langkah={emas.langkah ?? []}
              biaya={emas.biaya ?? null}
              synthetic={card.synthetic}
              busy={busy}
              putusan={emas.putusan ?? null}
              perluDilihat={emas.perluDilihat}
              kirim={emas.kirim ?? null}
              bisaPutus={
                waiting &&
                card.reason === "report_done" &&
                !card.released &&
                !!emas.baca.versi
              }
              dilepas={card.released}
              terkirim={card.state === "delivered"}
              onBaca={(d) => void baca(d)}
              onUnduh={(d) => void unduh(d)}
              onBukti={() => void send("bukti")}
              onTanpaPdf={() => void send("tanpa_pdf")}
              onPutusan={(putusan, catatan) =>
                void send("putusan", undefined, { putusan, catatan })
              }
            />
          ) : emas?.laporan || emas?.tidakCocok ? (
            <div className={`grid gap-2 ${WRAP}`}>
              {emas.laporan ? (
                <>
                  <p className="type-label">{emas.laporan.judul}</p>
                  <p className="text-muted-foreground">
                    Status rakitan: {emas.laporan.status}.
                  </p>
                </>
              ) : null}
              <p className="text-destructive">
                Catatan laporan pesanan ini tidak cocok satu sama lain
                {emas.tidakCocok ? ` (${emas.tidakCocok})` : ""}, jadi laporan
                tidak disusun darinya dan tidak bisa dibaca dari kartu ini.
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
