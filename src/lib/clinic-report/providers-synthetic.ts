/**
 * Spec 029 AC-03: labelled fake providers for synthetic mode and tests. No
 * outside call is made and nothing is spent. The site is a small made-up
 * clinic site; the model answers are built from the same plan the real
 * checks use, so every step runs.
 */
import { distinctiveWords, QUESTION_PLAN } from "./questions";
import type { ClinicProviders } from "./providers";

export const SYNTHETIC_LABEL = "[Data sintetis berlabel]";
const OTHER = "Klinik Sintesa Contoh";

function page(url: string, body: string, ld = ""): string {
  return `<!doctype html><html><head><title>${SYNTHETIC_LABEL} ${url}</title>${ld}</head><body>${body}</body></html>`;
}

export function syntheticClinicProviders(options: {
  name: string;
  area: string;
  /** Pages the fake site map returns (default 4). */
  extraPages?: number;
}): ClinicProviders & { calls: string[] } {
  const calls: string[] = [];
  const words = distinctiveWords(options.name);
  const ownPattern = words.map((w) => w).join("\\s*") || "sintetis";
  return {
    calls,
    async siteMap(url) {
      calls.push("siteMap");
      const base = url.replace(/\/$/, "");
      return [
        `${base}/kontak/`,
        `${base}/layanan/`,
        `${base}/blog/tips-gigi/`,
        ...Array.from(
          { length: options.extraPages ?? 1 },
          (_, i) => `${base}/halaman-${i + 1}/`,
        ),
      ];
    },
    async plain(url) {
      calls.push(`plain ${url}`);
      if (url.includes("/kontak"))
        return page(
          url,
          "<p>Senin - Sabtu: 09.00 - 20.00</p><p>Minggu: Tutup</p>",
        );
      if (url.includes("/layanan"))
        return page(url, "<h2>Layanan</h2><p>Behel mulai Rp 5.000.000.</p>");
      return page(
        url,
        `<p>${options.name} di ${options.area}.</p><p>Senin - Sabtu: 09.00 - 21.00</p>`,
        '<script type="application/ld+json">{"@type":"Dentist","name":"Sintetis","openingHours":["Mo-Sa 09:00-21:00"]}</script>',
      );
    },
    async rendered(url) {
      calls.push(`rendered ${url}`);
      return page(
        url,
        `<p>${options.name} di ${options.area}.</p><p>Jadwal dokter: drg. Contoh, Senin 10.00</p><p>Jadwal dokter: drg. Sintesa, Rabu 14.00</p><p>Jadwal dokter: drg. Label, Jumat 16.00</p>`,
      );
    },
    async chat(call) {
      calls.push(`chat ${call.purpose}`);
      if (call.purpose === "questions") {
        const pertanyaan = QUESTION_PLAN.map((q) => ({
          kode: q.code,
          teks: q.named
            ? `${options.name} ${options.area} ${q.code.toLowerCase()} ${q.purpose.split(" ").slice(1, 4).join(" ")}`
            : `${q.code.toLowerCase()} ${q.purpose.split(" ").slice(0, 5).join(" ")} di ${options.area}`,
        }));
        return { text: JSON.stringify({ pertanyaan }), costUsd: 0 };
      }
      return {
        text: JSON.stringify({
          logo: [
            {
              urutan: 1,
              nama: SYNTHETIC_LABEL,
              jenis: "lainnya",
              yakin: false,
            },
          ],
        }),
        costUsd: 0,
      };
    },
    async analyst(call) {
      calls.push(`analyst ${call.purpose}`);
      return {
        text: JSON.stringify({
          brands: [
            { brand: options.name, pattern: ownPattern, own: true },
            { brand: OTHER, pattern: "sintesa\\s*contoh", own: false },
          ],
        }),
        costUsd: 0,
      };
    },
    async searchVolume(keywords) {
      calls.push("searchVolume");
      return {
        rows: keywords.map((keyword) => ({ keyword, volume: 0 })),
        costUsd: 0,
      };
    },
    async businessInfo(keyword) {
      calls.push(`businessInfo ${keyword}`);
      return { result: null, costUsd: 0 };
    },
  };
}
