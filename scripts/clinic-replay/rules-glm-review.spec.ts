/**
 * Yasir, 2026-12-01: GLM 5.3 Flash and GLM 5.3 FlashX review the rule
 * library's current Indonesian together, agree on one version and write it
 * beside the current one (which stays). Round 1: each reviews and writes its
 * own version. Round 2: FlashX joins the two. Round 3: Flash agrees or asks
 * for changes. Round 4 (only if asked): FlashX accepts or rejects each
 * change. Code then checks placeholders, digits and markers. Paid (a few
 * cents, Cheaper Inference); runs only with CLINIC_GLM_REVIEW=1. Writes
 * rules-glm-review.json.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { factFinder, RULES } from "../../src/lib/clinic-report/rules";
import { FIXTURES } from "./load";
import {
  allFire,
  chat,
  fieldProblems,
  json,
  type Texts,
} from "./rules-rewrite.spec";

const run = process.env.CLINIC_GLM_REVIEW === "1" ? describe : describe.skip;

const BRIEF = `Anda penulis dan penyunting bahasa Indonesia untuk laporan berbayar Nuave (Rp249.000) bagi pemilik klinik gigi di Indonesia. Laporan itu menunjukkan bagaimana ChatGPT dan Google menampilkan klinik mereka.

Yang Anda tinjau adalah templat kalimat satu aturan. Templat dipakai untuk banyak klinik. Isian dalam kurung kurawal diganti kode dengan nama atau angka.

Patokan dari pendiri Nuave (wajib):
- Pembaca belum pernah mendengar istilah apa pun. Satu hal yang bisa dibayangkan per kalimat. Jangan membuat orang berpikir keras.
- Istilah industri boleh dipakai asal dijelaskan cukup (misalnya "schema markup", "JavaScript"). Jangan menganggap klinik punya tim website terpisah.
- Sebutan tetap: "peta Google" (peta berisi beberapa klinik di hasil Google), "ringkasan AI Google" (kotak jawaban buatan AI di bagian paling atas hasil Google; tidak selalu muncul), "profil bisnis klinik Anda di Google" lalu cukup "profil bisnis", "website Anda", "rekanan" untuk rekanan asuransi.
- Hasil Google dihitung dalam "pencarian", jawaban ChatGPT dalam "jawaban", halaman website dalam "halaman".
- Pertanyaan yang tidak menyebut klinik mana pun ditulis "tanpa menyebut nama klinik tertentu". Pencarian dan pertanyaan itu dilakukan oleh kami (Nuave), jadi tulis "saat kami mencari" atau "saat kami bertanya", bukan "saat orang mencari".
- Tanpa kalimat pembuka yang tidak menambah isi. Tanpa janji hasil. Tidak menebak apa yang dipikirkan atau dilakukan pasien.
- Tanpa titik dua di dalam paragraf, tanpa tanda pisah panjang. Sapa pembaca "Anda", sebut Nuave "kami".
- Kekuatan PASTI tidak memakai "mungkin". PENILAIAN tetap diawali "Menurut penilaian kami". DUGAAN tetap memakai "mungkin" dan menyebut hal yang melemahkannya.
- Benar untuk klinik satu lokasi maupun klinik bercabang.
- Tugas dicetak sebagai satu paragraf: "<what> Lokasinya di <where>. Dianggap selesai kalau <done_when>." Jadi "where" hanya tempat (frasa benda) dan "done_when" hanya syarat. Daftar berpoin di "what" boleh.

Aturan teknis:
- Isian kurung kurawal ({klinik}, {pesaing}, {area}, {kelompok}, {own}, {comp}, {shown}, {g}, {f}, {cite}, {a.v}, {a.di}, {own.n}, {comp.n}, dan lain-lain) WAJIB tetap ada, ditulis persis sama, dengan jumlah kemunculan yang sama. {own}, {comp}, {shown}, {g}, {f}, {cite} diganti hitungan seperti "1 dari 55 pencarian". {own.n} dan {comp.n} diganti angka saja. {a.v} diganti tulisan jam buka dari website. {a.di} diganti tempat seperti "di beranda dan halaman /kontak".
- Jangan menulis angka sama sekali.
- Makna harus sama: jangan menambah fakta, sebab, saran, atau janji; jangan menghapus batasan.`;

// Yasir, round 2 (2026-12-01): the first run changed too little. He relies
// on the two models to rethink, revise and rewrite how each sentence's idea
// is said most naturally; the current text is only a draft.
const MANDATE = `Pesan langsung dari pendiri Nuave: "Saya mengandalkan kalian untuk memikirkan, merevisi, dan menulis ulang cara paling natural mengekspresikan gagasan setiap kalimat dalam laporan ini."

Jadi templat sekarang hanyalah draf dari penulis lain. Jangan terpaku pada pilihan kata, susunan, urutan, atau jumlah kalimatnya. Untuk setiap kunci, tangkap dulu gagasannya, lalu tulis ulang dari nol seperti penulis Indonesia yang baik menjelaskan langsung kepada pemilik klinik gigi, dengan bahasa sehari-hari yang hangat, jelas, dan enak dibaca. Yang wajib tetap adalah gagasan, fakta, isian kurung kurawal, dan kekuatan klaimnya, bukan kata-katanya. Menyalin kalimat lama hanya boleh kalau Anda benar-benar tidak menemukan cara yang lebih natural, dan sebutkan alasannya di ulasan.`;

const OWN = `${BRIEF}

${MANDATE}

Tugas Anda: tinjau templat yang diberikan, lalu tulis versi Anda sendiri untuk setiap kunci. Jawab dengan JSON saja: {"ulasan":["catatan singkat tentang apa yang kurang natural di templat sekarang dan bagaimana Anda mengubahnya"],"versi":{<kunci yang sama dengan masukan>}}.`;

const JOIN = `${BRIEF}

${MANDATE}

Tugas Anda: dua penulis (A dan B) sudah menulis ulang templat yang sama. Susun satu versi bersama yang paling natural. Ambil yang terbaik dari keduanya, dan tulis ulang lagi bagian yang masih terasa kaku. Jangan kembali ke kata-kata templat lama hanya karena aman. Jawab dengan JSON saja: {"versi":{<semua kunci>},"dari_mana":"satu atau dua kalimat tentang apa yang diambil dari A dan dari B"}.`;

const AGREE = `${BRIEF}

${MANDATE}

Tugas Anda: rekan Anda menggabungkan versi Anda dan versinya menjadi satu versi bersama. Periksa dua hal: maknanya tetap benar, dan setiap kalimat sudah senatural mungkin. Kalau setuju, jawab {"setuju":true,"perubahan":[]}. Kalau ada kalimat yang maknanya bergeser atau masih kaku, usulkan teks lengkap penggantinya: {"setuju":false,"perubahan":[{"kunci":"...","usul":"teks lengkap kunci itu","alasan":"..."}]}. JSON saja.`;

const DECIDE = `${BRIEF}

${MANDATE}

Tugas Anda: rekan Anda meminta perubahan pada versi bersama. Untuk setiap usul, terima atau tolak dengan alasan singkat, lalu keluarkan versi akhir. Jawab JSON saja: {"keputusan":[{"kunci":"...","terima":true,"alasan":"..."}],"versi":{<semua kunci>}}.`;

type Any = Record<string, unknown>;
const obj = (t: string) => (json(t) as unknown as Any | null) ?? {};
const texts = (v: unknown, keys: string[], fallback: Texts): Texts => {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(
    keys.map((k) => [
      k,
      typeof o[k] === "string" ? (o[k] as string) : fallback[k],
    ]),
  );
};

run("rule library review by GLM Flash + FlashX", () => {
  it("reviews, joins and agrees on every rule", async () => {
    const facts = allFire();
    const input = {
      facts,
      find: factFinder(facts),
      clinic: "Klinik A",
      ownBrand: "Klinik A",
      area: "Depok",
    };
    const strong = facts.map((x) =>
      x.source === "ChatGPT" &&
      x.subject === "Klinik A" &&
      x.measure === "menyebut"
        ? { ...x, n: 50 }
        : x,
    );
    const seenJobs = new Set<string>();
    const prepared = RULES.flatMap((rule) => {
      const nom =
        rule.nominate(input) ??
        rule.nominate({ ...input, facts: strong, find: factFinder(strong) });
      if (!nom) return [];
      const current: Texts = { title: nom.title, meaning: nom.meaning };
      if (nom.why) current.why = nom.why;
      for (const j of nom.jobs) {
        if (seenJobs.has(j.key)) continue;
        seenJobs.add(j.key);
        current[`job.${j.key}.title`] = j.title;
        current[`job.${j.key}.what`] = j.what;
        current[`job.${j.key}.where`] = j.where;
        current[`job.${j.key}.done_when`] = j.done_when;
      }
      return [{ rule, nom, current }];
    });
    let cost = 0;
    const paid = async (...a: Parameters<typeof chat>) => {
      const r = await chat(...a);
      cost += r.cost;
      return r.text;
    };
    const out: Any[] = [];
    await Promise.all(
      prepared.map(async ({ rule, nom, current }) => {
        const keys = Object.keys(current);
        const ctx = `Aturan "${rule.id}" (kekuatan ${nom.strength}). Terpicu bila: ${rule.about}\n\nTEMPLAT SEKARANG:\n${JSON.stringify(current, null, 1)}`;
        const [a, b] = await Promise.all([
          paid("glm-5.3-flashx", OWN, ctx).then(obj),
          paid("glm-5.3-flash", OWN, ctx, "medium").then(obj),
        ]);
        const va = texts(a.versi, keys, current);
        const vb = texts(b.versi, keys, current);
        const joined = obj(
          await paid(
            "glm-5.3-flashx",
            JOIN,
            `${ctx}\n\nA (GLM FlashX):\n${JSON.stringify(a, null, 1)}\n\nB (GLM Flash):\n${JSON.stringify(b, null, 1)}`,
          ),
        );
        let final = texts(joined.versi, keys, va);
        const agree = obj(
          await paid(
            "glm-5.3-flash",
            AGREE,
            `${ctx}\n\nVERSI ANDA:\n${JSON.stringify(vb, null, 1)}\n\nVERSI BERSAMA:\n${JSON.stringify(final, null, 1)}`,
            "medium",
          ),
        );
        let decided: Any | null = null;
        const changes = Array.isArray(agree.perubahan) ? agree.perubahan : [];
        if (agree.setuju !== true && changes.length) {
          decided = obj(
            await paid(
              "glm-5.3-flashx",
              DECIDE,
              `${ctx}\n\nVERSI BERSAMA:\n${JSON.stringify(final, null, 1)}\n\nUSUL REKAN (GLM Flash):\n${JSON.stringify(changes, null, 1)}`,
            ),
          );
          final = texts(decided.versi, keys, final);
        }
        const rejected = Array.isArray(decided?.keputusan)
          ? (decided!.keputusan as Any[]).filter((d) => d.terima === false)
          : [];
        const checks = Object.fromEntries(
          keys.map((k) => [
            k,
            fieldProblems(
              k.split(".").pop()!,
              current[k],
              final[k],
              nom.strength,
            ),
          ]),
        );
        out.push({
          rule: rule.id,
          strength: nom.strength,
          current,
          flashx: a,
          flash: b,
          joined,
          agree,
          decided,
          agreed: agree.setuju === true || rejected.length === 0,
          disagreements: rejected,
          final,
          checks,
        });
        console.log(
          `${rule.id}: agreed ${agree.setuju === true ? "at once" : rejected.length ? `with ${rejected.length} open` : "after changes"}; code problems ${Object.values(checks).flat().length}`,
        );
      }),
    );
    writeFileSync(
      join(
        FIXTURES,
        `rules-glm-review${process.env.CLINIC_GLM_ROUND ?? ""}.json`,
      ),
      JSON.stringify({ cost, rules: out }, null, 1),
    );
    console.log(`cost USD ${cost.toFixed(4)}`);
    expect(out.length).toBe(prepared.length);
  }, 1_500_000);
});
