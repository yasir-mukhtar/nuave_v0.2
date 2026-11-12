/**
 * Spec 021 B-02: the report playbook the founder approved
 * (docs/content/report/PLAYBOOK.md, 2026-10-27), as text the writer reads.
 * Kept here so the Worker bundle needs no file read; a unit test checks it
 * equals the Markdown file byte for byte. Edit the Markdown file, then copy
 * it here.
 */
import { isPlaybookItem, type PlaybookItem } from "./types";

export const REPORT_PLAYBOOK =
  '# Nuave report playbook\n\n> Status: **Approved** by the founder on 2026-10-27 (Spec 021 B-02;\n> [decision](../../DECISION_LOG.md#2026-10-27--report-playbook-approved)). The\n> report writer reads it from Spec 021 PR 6 (Part B) on.\n> Sources checked: 2026-10-27. Each rule names its source; re-check them\n> before each yearly review or when a source changes.\n> Rule 3 amended by Spec 027 Part B (founder approval of the plan,\n> 2026-11-11).\n\n## What this is for\n\nThe report writer reads this page with every audit. It sets out how ChatGPT\nand Google\'s AI Overview choose which clinics to name, and what a clinic can\ndo about it. It is not a ranking formula. Neither Google nor OpenAI publishes\none, and nothing here may be presented as one.\n\nThree rules for the writer:\n\n1. **Facts come from the answers.** What ChatGPT and Google said about this\n   clinic, its competitors and the sites they cited comes only from the saved\n   answers and the code-made counts. This page never supplies facts about a\n   clinic.\n2. **Advice comes from this page.** Recommendations may be confident and\n   specific when this page supports them. Advice this page does not support\n   is not given.\n3. **Causes only as grounded judgement.** A sentence may say why this\n   clinic probably got its result, or what the result means for it beyond\n   what the answers show, only when it points to evidence the writer was\n   given (an answer, a count, the domains an answer cites, a page read)\n   that itself shows the difference claimed, and is marked as Nuave\'s\n   judgement ("kemungkinan besar", "menurut penilaian kami",\n   "tampaknya"). What a reader of an answer plainly sees or misses needs\n   no marker. A cause stated as certain fact, or one with no evidence\n   named ("because your profile has few reviews" with nothing in the\n   material that shows it), is never written, nor is anything about a page\n   the writer was not given. Nor is a number of patients, a money figure\n   or lost revenue (Spec 027 B-01 and B-02, from the plan the founder\n   approved on 2026-11-11; this replaces the 2026-10-26 rule that forbade\n   every cause).\n\n## How Google\'s AI Overview picks its sources\n\n- A page can be shown as a link in AI Overviews only if it is **indexed and\n  eligible to appear in Search with a snippet**. There are **no extra\n  technical requirements, no special optimisation and no special schema.org\n  markup** for AI Overviews. Ordinary search best practice applies.\n  ([Google: AI features and your website][g-ai])\n- Google\'s own advice for these features: let Googlebot crawl (in robots.txt\n  and at the host or CDN), link important pages from other pages on the site,\n  keep important content **as text**, support it with good images, make any\n  structured data match the visible text, and **keep the Business Profile\n  current**. ([Google: AI features and your website][g-ai])\n- For health topics Google asks for content that is "highly accurate and\n  consistent with established expert consensus", says trust matters most, and\n  asks whether it is clear who wrote a page and whether that person is a\n  demonstrable expert. ([Google: helpful, reliable, people-first\n  content][g-helpful])\n\n## How Google ranks local businesses\n\n- Local results are mainly based on **relevance** (how well the Business\n  Profile matches the search), **distance** and **prominence** (how well known\n  the business is, including links to it and its reviews). "More reviews and\n  positive ratings can help." "There\'s no way to request or pay for a better\n  local ranking." ([Google Business Profile: local ranking][g-local])\n- Google\'s tips: verify the profile; keep address, hours, category and\n  attributes complete and correct; reply to reviews; add photos and videos.\n  ([Google Business Profile: local ranking][g-local])\n\n## How ChatGPT finds clinics\n\n- ChatGPT answers with web search when it needs current or local\n  information. It may use an approximate location from the user\'s IP\n  address, and it sends searches to **third-party search providers (OpenAI\n  names Bing) and specialised data providers**. ([OpenAI: Searching the web\n  with ChatGPT][oa-search]; [OpenAI: ChatGPT search for Enterprise and\n  Edu][oa-ent])\n- Any public website can appear in ChatGPT search. Summaries and snippets\n  need **OAI-SearchBot** to be allowed in robots.txt. ([OpenAI: Publishers and\n  developers FAQ][oa-pub])\n- **OpenAI does not publish where its local business listings come from.**\n  Third-party write-ups name Bing, Yelp, Foursquare or Mapbox and disagree\n  with one another. The writer never names a listing source as the one\n  ChatGPT uses.\n\n## What a clinic can do\n\nEach item says what to do, why, and how the clinic can check it. The writer\npicks the items the answers make relevant and writes them for this clinic.\n\n1. **Answer patients\' questions in text, one treatment per page.** Say what\n   the treatment is, who it suits, how it is done, how long it takes, the\n   price range, risks and aftercare, and who performs it. *Why:* AI Overviews\n   cite indexed pages with text they can quote ([g-ai]); ChatGPT search\n   reads public pages ([oa-pub]). *Check:* the page opens without a login and\n   the text is not inside an image.\n2. **Show who the doctors are.** Name each doctor on the pages they treat,\n   with their specialty and registration (STR/SIP), and link to a page about\n   them. *Why:* health content should show who wrote or reviewed it and that\n   they are experts ([g-helpful]). *Check:* each treatment page names a\n   doctor, and the doctor\'s page exists.\n3. **Complete and verify the Google Business Profile.** Category, hours,\n   address, phone, services, photos and a short description; reply to\n   reviews. *Why:* [g-local]; Google names the Business Profile in its AI\n   features advice ([g-ai]). *Check:* the profile shows "verified" and has\n   no missing fields.\n4. **Ask real patients for honest reviews, and reply to them.** Never pay\n   for or reward reviews, never ask only happy patients, never write reviews\n   for the clinic. *Why:* reviews count towards prominence ([g-local]);\n   incentives, selective asking and fake reviews break Google\'s rules and\n   those reviews are removed ([g-reviews]). *Check:* new reviews arrive each\n   month, and every review has a reply.\n5. **Be listed, correctly, on the sites the answers cite.** When ChatGPT or\n   Google cites directories or health portals for a topic, the clinic should\n   have an accurate listing there, with the same name, address and hours as\n   its own site and Business Profile. *Why:* both sources name and cite\n   businesses from public pages ([g-ai], [oa-pub]). *Check:* use the cited\n   domains in this report; the facts match on every listing.\n6. **Let the search crawlers in.** robots.txt and any bot protection must\n   allow Googlebot, Bingbot and OAI-SearchBot. *Why:* [g-ai], [oa-pub],\n   [oa-search]. *Check:* the site\'s robots.txt; Search Console\'s URL\n   Inspection.\n7. **Keep a Bing Places listing as well.** *Why:* ChatGPT sends searches to\n   Bing ([oa-search]). This is an indirect step; do not present it as\n   ChatGPT\'s listing source. *Check:* the listing exists and matches the\n   Google profile.\n8. **Measure.** Google counts AI Overview clicks in Search Console under the\n   "Web" search type ([g-ai]); ChatGPT adds `utm_source=chatgpt.com` to\n   links it sends ([oa-pub]). *Check:* both appear in the clinic\'s analytics.\n9. **Re-audit after about eight weeks** with the same ten questions, so the\n   result can be compared (Spec 021 Penutup). Pages are re-read over days to\n   months ([g-ai]).\n\n## What the writer never advises\n\n- Paying for placement, or anything that claims to "guarantee" being named.\n  Google says there is no way to pay for local ranking ([g-local]).\n- Fake, paid, rewarded or selectively requested reviews ([g-reviews]).\n- Special AI files or markup as a fix. Google says none is needed ([g-ai]).\n- Advertising that breaks Indonesia\'s rules on health service advertising\n  (Permenkes 1787/2010): no superlatives such as "terbaik" or "satu-satunya",\n  no comparisons with other clinics, no patient testimonials in the clinic\'s\n  advertising, and no claims for unproven treatments ([permenkes]). Genuine\n  reviews that patients post themselves on Google are not the clinic\'s\n  advertising.\n- Medical claims, results or promises about treatments.\n- Dates for when AI will start naming the clinic.\n\n<!-- report-tags:start -->\n## Report tags (shown by code; the writer never reads this section)\n\nSpec 025 A-10 and A-11 (F-2; approved by the founder on 2026-11-07 and\nconfirmed on 2026-11-08 as Spec 025 G-08 reworded them for clinics and\nhospitals). Code shows an item\'s lines under each recommendation that\nfollows it, on Rencana and Langkah. The writer\'s instructions leave this\nsection out, so it never writes who does a step, how long it takes or how\nto check it (Spec 023 R-09 as amended). "Tautan" names the sources the\n"Rujukan" line restates; a source read through search results only, or not\nopened, is named without a link (Spec 025 A-11).\n\n| # | Biasanya oleh | Perkiraan waktu | Cek | Rujukan | Tautan |\n| --- | --- | --- | --- | --- | --- |\n| 1 | Tim konten atau vendor web, ditinjau dokter | ±1 hari kerja per halaman | Halaman terbuka tanpa login, dan teksnya bukan bagian dari gambar. | Google: halaman bisa tampil sebagai tautan di AI Overview hanya jika terindeks dan layak tampil di Penelusuran dengan cuplikan teks. | g-ai |\n| 2 | Pemilik atau manajemen, bersama dokter; tim web memasang | ±2 jam per dokter | Setiap halaman layanan menyebut dokternya, dan halaman dokter itu ada. | Google: untuk konten kesehatan, pemilik situs diminta menilai apakah jelas siapa penulisnya dan apakah ia ahli di bidangnya. | g-helpful |\n| 3 | Admin atau manajemen | ±2 jam, lalu dicek tiap bulan | Profil berstatus terverifikasi dan tidak ada kolom yang kosong. | Google: hasil lokal terutama didasarkan pada relevansi, jarak, dan seberapa dikenal bisnisnya. | g-local |\n| 4 | Front desk; admin atau manajemen membalas | Rutin, beberapa menit per pasien | Ada ulasan baru tiap bulan, dan setiap ulasan dibalas. | Google: ulasan ikut menentukan seberapa dikenal bisnis; ulasan berbayar, berhadiah, atau yang hanya diminta dari pasien puas melanggar aturan Google. | g-local, g-reviews |\n| 5 | Admin | ±1 jam per situs | Di direktori dan portal kesehatan yang dikutip laporan ini, nama, alamat, dan jam buka sama dengan situs dan Profil Bisnis Anda. | AI Overview dan ChatGPT: keduanya menyebut dan mengutip bisnis dari halaman publik. | g-ai, oa-pub |\n| 6 | Vendor web atau tim IT | Kurang dari 1 jam | robots.txt mengizinkan Googlebot, Bingbot, dan OAI-SearchBot; cek juga Inspeksi URL di Search Console. | Google: halaman harus bisa dibaca Googlebot. Menurut halaman bantuan OpenAI, ringkasan di pencarian ChatGPT memerlukan izin untuk OAI-SearchBot. | g-ai, oa-pub |\n| 7 | Admin | ±1 jam | Listing ada, dan isinya sama dengan Profil Bisnis Google. | Menurut halaman bantuan OpenAI, ChatGPT mengirim pencarian ke penyedia pihak ketiga, salah satunya Bing. (Catatan Nuave: ini langkah tidak langsung, bukan sumber daftar bisnis ChatGPT.) | oa-search |\n| 8 | Vendor web atau pengelola analitik | ±2 jam untuk memasang | Klik dari AI Overview di Search Console dan kunjungan dengan utm_source=chatgpt.com muncul di analitik situs Anda. | Google menghitung klik dari AI Overview di Search Console (jenis penelusuran Web). Menurut halaman bantuan OpenAI, ChatGPT menambahkan utm_source=chatgpt.com pada tautan yang dikirimnya. | g-ai, oa-pub |\n| 9 | Pemilik atau manajemen | Sekitar 8 minggu setelah perubahan berjalan | Audit ulang memakai sepuluh pertanyaan yang sama dengan laporan ini. | Google: halaman dibaca ulang dalam hitungan hari sampai bulan. | g-ai |\n<!-- report-tags:end -->\n\n## Sources\n\n- [Google: AI features and your website][g-ai]\n- [Google: creating helpful, reliable, people-first content][g-helpful]\n- [Google Business Profile: tips to improve your local ranking][g-local]\n- [Google: prohibited and restricted content (reviews)][g-reviews]\n- [OpenAI: Searching the web with ChatGPT][oa-search] and [ChatGPT search for\n  Enterprise and Edu][oa-ent]. These name Bing and "specialized data\n  providers". **Read through search results only:** the pages refused a\n  direct fetch from Nuave\'s build machine. Recheck at the yearly review.\n- [OpenAI: Publishers and developers FAQ][oa-pub]. Read through search\n  results only; recheck at the yearly review.\n- [Permenkes 1787/MENKES/PER/XII/2010 tentang Iklan dan Publikasi Pelayanan\n  Kesehatan][permenkes]. **The official text could not be opened from the\n  build machine**; the points above come from secondary summaries. Recheck\n  the wording, and that the regulation is still in force, at the yearly\n  review.\n\n[g-ai]: https://developers.google.com/search/docs/appearance/ai-features\n[g-helpful]: https://developers.google.com/search/docs/fundamentals/creating-helpful-content\n[g-local]: https://support.google.com/business/answer/7091\n[g-reviews]: https://support.google.com/contributionpolicy/answer/7400114\n[oa-search]: https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt\n[oa-ent]: https://help.openai.com/en/articles/10093903-chatgpt-search-for-enterprise-and-edu\n[oa-pub]: https://help.openai.com/en/articles/12627856-publishers-and-developers-faq\n[permenkes]: https://www.peraturan.go.id/files/bn673-2010.pdf\n';

const TAGS_START = "<!-- report-tags:start -->";
const TAGS_END = "<!-- report-tags:end -->";

/** Spec 025 Q-2 as decided (founder, 2026-11-08): the playbook the writer
 * reads, without the "Report tags" section, so the writer never sees who
 * usually does a step, how long it takes or how to check it (F-2). */
export const WRITER_PLAYBOOK = (() => {
  const start = REPORT_PLAYBOOK.indexOf(TAGS_START);
  const end = REPORT_PLAYBOOK.indexOf(TAGS_END);
  if (start < 0 || end < start) return REPORT_PLAYBOOK;
  return (
    REPORT_PLAYBOOK.slice(0, start) +
    REPORT_PLAYBOOK.slice(end + TAGS_END.length).replace(/^\n+/, "")
  );
})();

const G_AI = {
  label: "Google: AI features and your website",
  url: "https://developers.google.com/search/docs/appearance/ai-features",
};
const G_HELPFUL = {
  label: "Google: creating helpful, reliable, people-first content",
  url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
};
const G_LOCAL = {
  label: "Google Business Profile: tips to improve your local ranking",
  url: "https://support.google.com/business/answer/7091",
};
const G_REVIEWS = {
  label: "Google: prohibited and restricted content (reviews)",
  url: "https://support.google.com/contributionpolicy/answer/7400114",
};
/** OpenAI's pages were read through search results only (PLAYBOOK.md
 * "Sources"), so they are named without a link (A-11, AC-A9). */
const OA_PUB = { label: "OpenAI: Publishers and developers FAQ" };
const OA_SEARCH = { label: "OpenAI: Searching the web with ChatGPT" };

export type PlaybookLink = { label: string; url?: string };

/** One playbook item's approved lines (Spec 025 Appendix A). */
export type PlaybookLines = {
  /** "Biasanya oleh" (A-10). */
  by: string;
  /** "Perkiraan waktu" (A-10). */
  time: string;
  /** "Cek" (A-10). */
  check: string;
  /** "Rujukan" (A-11): the item's meaning line. */
  basis: string;
  /** The sources the basis line restates; a URL only for a source read
   * directly (A-11). */
  links: readonly PlaybookLink[];
};

/**
 * Spec 025 A-10 and A-11: PLAYBOOK.md's "Report tags" table, typed. Copied
 * here, never parsed at runtime, so the Worker and the print page need no
 * file read; `report-playbook.test.ts` parses the Markdown table and checks
 * it equals this one.
 */
export const PLAYBOOK_LINES: Readonly<Record<PlaybookItem, PlaybookLines>> = {
  1: {
    by: "Tim konten atau vendor web, ditinjau dokter",
    time: "±1 hari kerja per halaman",
    check: "Halaman terbuka tanpa login, dan teksnya bukan bagian dari gambar.",
    basis:
      "Google: halaman bisa tampil sebagai tautan di AI Overview hanya jika terindeks dan layak tampil di Penelusuran dengan cuplikan teks.",
    links: [G_AI],
  },
  2: {
    by: "Pemilik atau manajemen, bersama dokter; tim web memasang",
    time: "±2 jam per dokter",
    check:
      "Setiap halaman layanan menyebut dokternya, dan halaman dokter itu ada.",
    basis:
      "Google: untuk konten kesehatan, pemilik situs diminta menilai apakah jelas siapa penulisnya dan apakah ia ahli di bidangnya.",
    links: [G_HELPFUL],
  },
  3: {
    by: "Admin atau manajemen",
    time: "±2 jam, lalu dicek tiap bulan",
    check: "Profil berstatus terverifikasi dan tidak ada kolom yang kosong.",
    basis:
      "Google: hasil lokal terutama didasarkan pada relevansi, jarak, dan seberapa dikenal bisnisnya.",
    links: [G_LOCAL],
  },
  4: {
    by: "Front desk; admin atau manajemen membalas",
    time: "Rutin, beberapa menit per pasien",
    check: "Ada ulasan baru tiap bulan, dan setiap ulasan dibalas.",
    basis:
      "Google: ulasan ikut menentukan seberapa dikenal bisnis; ulasan berbayar, berhadiah, atau yang hanya diminta dari pasien puas melanggar aturan Google.",
    links: [G_LOCAL, G_REVIEWS],
  },
  5: {
    by: "Admin",
    time: "±1 jam per situs",
    check:
      "Di direktori dan portal kesehatan yang dikutip laporan ini, nama, alamat, dan jam buka sama dengan situs dan Profil Bisnis Anda.",
    basis:
      "AI Overview dan ChatGPT: keduanya menyebut dan mengutip bisnis dari halaman publik.",
    links: [G_AI, OA_PUB],
  },
  6: {
    by: "Vendor web atau tim IT",
    time: "Kurang dari 1 jam",
    check:
      "robots.txt mengizinkan Googlebot, Bingbot, dan OAI-SearchBot; cek juga Inspeksi URL di Search Console.",
    basis:
      "Google: halaman harus bisa dibaca Googlebot. Menurut halaman bantuan OpenAI, ringkasan di pencarian ChatGPT memerlukan izin untuk OAI-SearchBot.",
    links: [G_AI, OA_PUB],
  },
  7: {
    by: "Admin",
    time: "±1 jam",
    check: "Listing ada, dan isinya sama dengan Profil Bisnis Google.",
    basis:
      "Menurut halaman bantuan OpenAI, ChatGPT mengirim pencarian ke penyedia pihak ketiga, salah satunya Bing. (Catatan Nuave: ini langkah tidak langsung, bukan sumber daftar bisnis ChatGPT.)",
    links: [OA_SEARCH],
  },
  8: {
    by: "Vendor web atau pengelola analitik",
    time: "±2 jam untuk memasang",
    check:
      "Klik dari AI Overview di Search Console dan kunjungan dengan utm_source=chatgpt.com muncul di analitik situs Anda.",
    basis:
      "Google menghitung klik dari AI Overview di Search Console (jenis penelusuran Web). Menurut halaman bantuan OpenAI, ChatGPT menambahkan utm_source=chatgpt.com pada tautan yang dikirimnya.",
    links: [G_AI, OA_PUB],
  },
  9: {
    by: "Pemilik atau manajemen",
    time: "Sekitar 8 minggu setelah perubahan berjalan",
    check:
      "Audit ulang memakai sepuluh pertanyaan yang sama dengan laporan ini.",
    basis: "Google: halaman dibaca ulang dalam hitungan hari sampai bulan.",
    links: [G_AI],
  },
};

/** An item's lines, or null for a recommendation with no valid item (a
 * report saved before Spec 025 Part A, or an item code dropped). */
export function playbookLines(item: unknown): PlaybookLines | null {
  return isPlaybookItem(item) ? PLAYBOOK_LINES[item] : null;
}
