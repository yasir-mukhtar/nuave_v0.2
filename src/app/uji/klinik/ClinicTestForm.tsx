"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CLINIC_AREAS } from "@/lib/clinic-report/areas";
import { INTAKE_DECISIONS, INTAKE_SERVICES } from "@/lib/clinic-report/intake";

/** Spec 031 "e5", Spec 032 "fakta", or the plain clinic report. */
type Recipe = "" | "e5" | "fakta";

type State =
  | { kind: "form"; error: string | null }
  | { kind: "sending" }
  | { kind: "started" };

/**
 * Spec 029 R-01: website, clinic name, area and email, with the test code.
 * The code is sent in the request body only; the inputs have no `name` and
 * the form has no action, so it can never end up in a URL.
 */
export default function ClinicTestForm({
  showFakta = false,
  storedFaktaOnly = false,
}: {
  /** Spec 032: the fakta recipe and "run from a stored order", shown only
   * in synthetic mode until AC-06 passes (page.tsx). */
  showFakta?: boolean;
  /** Spec 032 PR E5b: live mode with the founder's AC-07 switch on: the
   * fakta recipe only from a stored order (its number is required). */
  storedFaktaOnly?: boolean;
}) {
  const faktaOffered = showFakta || storedFaktaOnly;
  const [code, setCode] = useState("");
  const [website, setWebsite] = useState("");
  const [name, setName] = useState("");
  const [area, setArea] = useState(CLINIC_AREAS[0].key);
  const [email, setEmail] = useState("");
  const [recipe, setRecipe] = useState<Recipe>("");
  const [services, setServices] = useState<string[]>([]);
  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");
  const [resume, setResume] = useState("");
  const [fromOrder, setFromOrder] = useState("");
  const [state, setState] = useState<State>({ kind: "form", error: null });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState({ kind: "sending" });
    const response = await fetch("/api/clinic-orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        test_pass_code: code.trim(),
        website: website.trim(),
        name: name.trim(),
        area,
        email: email.trim(),
        ...(recipe && (recipe !== "fakta" || faktaOffered) ? { recipe } : {}),
        ...(recipe === "e5" && resume.trim()
          ? { resume_order: resume.trim() }
          : {}),
        ...(faktaOffered && recipe === "fakta" && fromOrder.trim()
          ? { from_order: fromOrder.trim() }
          : {}),
        answers: {
          services,
          ...(decision ? { decision: { choice: decision, note } } : {}),
        },
      }),
    }).catch(() => null);
    if (response?.ok) {
      setState({ kind: "started" });
      return;
    }
    const body = (await response?.json().catch(() => null)) as {
      error?: string;
    } | null;
    setState({
      kind: "form",
      error:
        body?.error ?? "Pesanan belum dapat dibuat. Coba lagi sebentar lagi.",
    });
  }

  if (state.kind === "started") {
    return (
      <main className="mx-auto grid max-w-[560px] gap-4 px-6 py-14">
        <h1 className="type-heading-lg">Laporan sedang dibuat</h1>
        <p className="type-copy">
          Laporannya akan dikirim ke email yang Anda isi. Tab ini boleh ditutup.
        </p>
      </main>
    );
  }

  const field = "grid gap-2 type-label";
  return (
    <main className="mx-auto grid max-w-[560px] gap-5 px-6 py-14">
      <h1 className="type-heading-lg">Uji laporan klinik</h1>
      <form className="grid gap-5" onSubmit={submit}>
        <label className={field}>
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
        <label className={field}>
          Situs klinik
          <Input
            inputMode="url"
            autoComplete="off"
            placeholder="contoh: nirmaladental.com"
            required
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
        <label className={field}>
          Nama klinik
          <Input
            autoComplete="off"
            maxLength={160}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className={field}>
          Wilayah
          <select
            className="min-h-11 rounded-md border border-input bg-background px-3 type-copy"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          >
            {CLINIC_AREAS.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          Email penerima laporan
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <fieldset className={field}>
          <legend>
            Layanan apa yang ingin lebih sering ditemukan calon pasien di
            wilayah ini? Pilih paling banyak dua.
          </legend>
          {INTAKE_SERVICES.map((s) => (
            <label key={s} className="flex items-center gap-2 type-copy">
              <input
                type="checkbox"
                checked={services.includes(s)}
                disabled={!services.includes(s) && services.length >= 2}
                onChange={(e) =>
                  setServices((now) =>
                    e.target.checked ? [...now, s] : now.filter((x) => x !== s),
                  )
                }
              />
              {s}
            </label>
          ))}
        </fieldset>
        <label className={field}>
          Apa yang sedang Anda pertimbangkan untuk layanan ini? (tidak wajib)
          <select
            className="min-h-11 rounded-md border border-input bg-background px-3 type-copy"
            value={decision}
            onChange={(e) => setDecision(e.target.value)}
          >
            <option value="">Belum ada keputusan</option>
            {INTAKE_DECISIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        {decision ? (
          <label className={field}>
            Ceritakan sedikit, kalau mau.
            <Input
              maxLength={300}
              value={note}
              placeholder={
                decision.startsWith("Membuat promo")
                  ? "Misalnya: perlu tidak promo scaling khusus wilayah ini, atau cukup menonjolkan harga yang sudah ada?"
                  : "Misalnya: perlu tidak pasang iklan Google untuk behel, atau cukup memperbarui halaman behel?"
              }
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        ) : null}
        <label className={field}>
          Jenis laporan
          <select
            className="min-h-11 rounded-md border border-input bg-background px-3 type-copy"
            value={recipe}
            onChange={(e) => setRecipe(e.target.value as Recipe)}
          >
            <option value="">Laporan klinik biasa</option>
            <option value="e5">Resep E5 (Spec 031)</option>
            {showFakta ? (
              <option value="fakta">Resep fakta (Spec 032)</option>
            ) : storedFaktaOnly ? (
              <option value="fakta">
                Resep fakta dari pesanan tersimpan (uji AC-07)
              </option>
            ) : null}
          </select>
        </label>
        {storedFaktaOnly && recipe === "fakta" ? (
          <label className={field}>
            Nomor pesanan tersimpan
            <Input
              autoComplete="off"
              maxLength={20}
              required
              placeholder="Nomor pesanan, misalnya NV-P93ZQN"
              value={fromOrder}
              onChange={(e) => setFromOrder(e.target.value)}
            />
            <span className="type-caption text-muted-foreground">
              Hanya untuk uji AC-07 dengan izin Yasir. Jawaban dan halaman
              pesanan uji itu dipakai lagi tanpa diambil ulang, tetapi
              penyelidik, penulis, dan pembaca memakai model berbayar, dengan
              batas uji USD 10. Emailnya harus sama dengan email pesanan itu.
              Laporan menunggu Anda tinjau sebelum dikirim.
            </span>
          </label>
        ) : null}
        {showFakta && recipe === "fakta" ? (
          <label className={field}>
            Jalankan dari pesanan tersimpan (tidak wajib)
            <Input
              autoComplete="off"
              maxLength={20}
              placeholder="Nomor pesanan, misalnya NV-P93ZQN"
              value={fromOrder}
              onChange={(e) => setFromOrder(e.target.value)}
            />
            <span className="type-caption text-muted-foreground">
              Jawaban dan halaman pesanan uji itu dipakai lagi tanpa diambil
              ulang. Klinik, situs, wilayah, dan pilihan layanannya mengikuti
              pesanan itu. Emailnya harus sama dengan email pesanan itu. Laporan
              menunggu Anda tinjau sebelum dikirim.
            </span>
          </label>
        ) : null}
        {recipe === "e5" ? (
          <label className={field}>
            Lanjutkan pesanan uji yang berhenti (tidak wajib)
            <Input
              autoComplete="off"
              maxLength={20}
              placeholder="Nomor pesanan, misalnya NV-TG9QQZ"
              value={resume}
              onChange={(e) => setResume(e.target.value)}
            />
            <span className="type-caption text-muted-foreground">
              Data dan lembar temuan pesanan itu dipakai lagi. Pemeriksaan
              dimulai lagi dari lembar temuan.
            </span>
          </label>
        ) : null}
        {state.kind === "form" && state.error ? (
          <p role="alert" className="type-copy text-destructive">
            {state.error}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={state.kind === "sending"}
          className="min-h-11 w-fit rounded-full px-6"
        >
          {state.kind === "sending" ? "Memproses…" : "Buat laporan"}
        </Button>
      </form>
    </main>
  );
}
