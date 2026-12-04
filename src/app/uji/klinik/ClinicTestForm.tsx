"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CLINIC_AREAS } from "@/lib/clinic-report/areas";

type State =
  | { kind: "form"; error: string | null }
  | { kind: "sending" }
  | { kind: "started" };

/**
 * Spec 029 R-01: website, clinic name, area and email, with the test code.
 * The code is sent in the request body only; the inputs have no `name` and
 * the form has no action, so it can never end up in a URL.
 */
export default function ClinicTestForm() {
  const [code, setCode] = useState("");
  const [website, setWebsite] = useState("");
  const [name, setName] = useState("");
  const [area, setArea] = useState(CLINIC_AREAS[0].key);
  const [email, setEmail] = useState("");
  const [recipe, setRecipe] = useState(true);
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
        ...(recipe ? { recipe: "e5" } : {}),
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
        <label className="flex items-center gap-2 type-copy">
          <input
            type="checkbox"
            checked={recipe}
            onChange={(e) => setRecipe(e.target.checked)}
          />
          Laporan resep E5 (Spec 031)
        </label>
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
