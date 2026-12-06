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

type ReviewData = {
  orderNumber: string;
  clinic: string;
  area: string;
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
};

type Action = "view" | "kirim" | "lanjutkan" | "bengkel" | "tutup";

/** Spec 032 R-14: why the order stopped, in plain words. */
const REASONS: Record<string, string> = {
  clinic_data_missing: "Terlalu banyak jawaban yang gagal diambil.",
  order_limit: "Batas biaya pesanan akan terlampaui.",
  budget_short: "Sisa batas biaya tidak cukup untuk menyusun laporan.",
  name_forms_failed: "Penggolongan bentuk nama klinik gagal tiga kali.",
  stored_data_incomplete:
    "Data pesanan tersimpan tidak lengkap, jadi tidak ada yang diambil ulang.",
  clinic_step_failed: "Satu langkah gagal berulang kali.",
  deadline: "Tenggat internal terlewati.",
  region_mismatch: "Situs tidak punya cabang di wilayah yang dipesan.",
  report_held: "Laporan ditahan oleh pemeriksaan.",
  report_done: "Laporan siap ditinjau.",
};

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
};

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

  async function send(action: Action) {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/clinic-orders/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        test_pass_code: code.trim(),
        order_number: orderNumber,
        action,
        ...(action === "kirim" ? { version: card?.version ?? null } : {}),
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
      <main className="mx-auto grid max-w-[560px] gap-5 px-6 py-14">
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
  return (
    <main className="mx-auto grid max-w-[720px] gap-5 px-6 py-14">
      <Card>
        <CardHeader>
          <CardTitle className="type-heading-md">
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
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">Alasan</dt>
            <dd>
              {card.reason ? (REASONS[card.reason] ?? card.reason) : "-"}
              {card.heldStage ? ` (tahap ${card.heldStage})` : ""}
            </dd>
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
          {card.report ? (
            <div className="grid gap-2">
              <p className="type-label">{card.report.title}</p>
              <p className="whitespace-pre-line text-muted-foreground">
                {card.report.firstSection}
              </p>
              <Accordion>
                <AccordionItem value="laporan">
                  <AccordionTrigger>Lihat laporan lengkap</AccordionTrigger>
                  <AccordionContent>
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
            disabled={busy || !waiting || card.released}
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
