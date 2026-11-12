import { z } from "zod";
import {
  APPROVED_LIVE_SYSTEMS,
  DATAFORSEO_CHATGPT_SYSTEM,
} from "./approved-live-providers";
import { parseSourceInput } from "./source-input";
import type { AuditQuestionMethod } from "./locked-question-pack";
import type { TwoSourceReport } from "./two-source-report";

/** Preparation metadata only: never part of confirmed, audit or export context. */
export const sourceExcerptStatusSchema = z.enum([
  "included",
  "no-usable-text",
  "not-attempted",
  "unavailable",
  "restricted",
  "rate-limited",
  "rate-unavailable",
]);
export type SourceExcerptStatus = z.infer<typeof sourceExcerptStatusSchema>;
export const SOURCE_EXCERPT_EMPTY_NOTICE =
  "Teks halaman belum cukup untuk menyiapkan informasi bisnis. Periksa draf ini dan lengkapi bagian yang masih kosong.";
export const SOURCE_EXCERPT_UNAVAILABLE_MESSAGE =
  "Halaman website belum dapat dibaca untuk menyiapkan informasi bisnis. Coba lagi atau ganti URL.";
export const SOURCE_EXCERPT_RESTRICTED_MESSAGE =
  "Nuave belum dapat menyiapkan informasi dari halaman ini. Sebagian teks mungkin berisi informasi sensitif. Pilih halaman lain yang hanya memuat informasi publik tentang brand Anda.";
export const INTAKE_TEXT_RESTRICTED_MESSAGE =
  "Persiapan audit belum dapat dilanjutkan. Ada teks yang mungkin berisi informasi sensitif. Gunakan hanya informasi publik tentang brand Anda, tanpa data pribadi atau akses akun.";

/** Internal extractor input. Deliberately absent from extractionRequestSchema. */
export const publicSourceDataSchema = z
  .object({
    source_url: z.string().url(),
    retrieved_at: z.string().datetime(),
    text: z
      .string()
      .refine(
        (value) =>
          value.trim().length > 0 &&
          new TextEncoder().encode(value).byteLength <= 8_000,
      ),
  })
  .strict();
export type PublicSourceData = z.infer<typeof publicSourceDataSchema>;

/** The ten categories in the canonical measurement matrix (R-01). */
export const promptCategories = [
  "category_recommendation",
  "situation",
  "need_fit",
  "offering_use_case",
  "shortlist",
  "open_comparison",
  "brand_fit",
  "explicit_recommendation",
  "direct_comparison",
  "fit_misfit",
] as const;
export type CanonicalPromptCategory = (typeof promptCategories)[number];

/** Historical category values retained only to parse frozen pre-A3 records. */
export const legacyPromptCategories = [
  "need_discovery",
  "solution_discovery",
  "comparison",
  "validation",
  "action",
] as const;
export type LegacyPromptCategory = (typeof legacyPromptCategories)[number];

/**
 * Spec 009 direct-ten: purpose-free questions carry no matrix category at
 * all — `unassigned` is the honest value, never a slot interpretation. The
 * canonical lock still rejects it (its slots require matrix categories), so
 * legacy packs cannot drift into it.
 */
export const DIRECT_TEN_PROMPT_CATEGORY = "unassigned" as const;
export type DirectTenPromptCategory = typeof DIRECT_TEN_PROMPT_CATEGORY;

export const promptCategorySchema = z.union([
  z.enum(promptCategories),
  z.enum(legacyPromptCategories),
  z.literal(DIRECT_TEN_PROMPT_CATEGORY),
]);

export const appearanceStatuses = [
  "absent",
  "mentioned",
  "not_assessed",
] as const;

export const recommendationStatuses = [
  "recommended",
  "not_recommended",
  "not_assessed",
] as const;

export const comparisonStatuses = [
  "client_preferred",
  "competitor_preferred",
  "compared_no_preference",
  "not_observed",
  "not_assessed",
] as const;

export const informationStatuses = [
  "confirmed",
  "incomplete",
  "conflicting",
  "not_assessed",
] as const;

const requiredText = z.string().trim().min(1).max(2_000);
const sourceUrl = z
  .string()
  .url()
  .max(2_000)
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "URL must start with http:// or https://.",
  );

export const SOURCE_TITLE_MAX_LENGTH = 300;

export const sourceSchema = z.object({
  url: sourceUrl,
  title: z.string().trim().max(SOURCE_TITLE_MAX_LENGTH),
});

const optionalSourceUrl = z.union([sourceUrl, z.literal("")]);
const officialSourceUrl = sourceUrl.refine(
  (value) => Boolean(parseSourceInput(value)),
  "Official source must be a supported public website or Instagram profile.",
);

export const similarBusinessSchema = z.object({
  name: z.string().trim().max(160).optional(),
  source_url: optionalSourceUrl,
  origin: z.enum(["ai", "user"]).optional(),
});

export const businessBriefSchema = z.object({
  brand_name: requiredText.max(160),
  entity_scope: requiredText.max(300),
  brand_type: requiredText.max(160),
  category: requiredText.max(200),
  market_context: requiredText.max(300),
  target_customer: requiredText.max(500),
  official_sources: z.array(officialSourceUrl).min(1).max(10),
  verified_offerings: z.array(requiredText.max(300)).min(1).max(12),
  verified_customer_needs: z.array(requiredText.max(300)).min(1).max(12),
  verified_decision_criteria: z.array(requiredText.max(300)).min(1).max(12),
  verified_competitor: z.object({
    name: z.string().trim().min(1).max(160),
    scope: z.string().trim().max(300),
    source_url: optionalSourceUrl,
  }),
  similar_businesses: z.array(similarBusinessSchema).max(5).optional(),
  brand_name_variants: z.array(requiredText.max(160)).max(12),
  priority_offering: z.string().trim().max(300),
  conversion_action: z.string().trim().max(300),
  customer_supplied_facts: z.array(requiredText.max(500)).max(20),
  known_accuracy_questions: z.array(requiredText.max(500)).max(12),
  usp: z.string().trim().max(1_000),
  regulated_category_notes: z.string().trim().max(1_000),
  language: z.literal("en-US"),
  agency_name: z.string().trim().max(160),
  agency_logo_data_url: z
    .string()
    .max(1_500_000)
    .refine(
      (value) => !value || /^data:image\/(png|jpeg);base64,/.test(value),
      "Unsupported logo format.",
    ),
});

export const extractionRequestSchema = z.object({
  website_url: sourceUrl,
  brand_name: z.string().trim().max(160),
  market_context: z.string().trim().max(300),
  category: z.string().trim().max(200),
  identity_unverified: z.boolean().default(false),
  safety_identifier: z.string().trim().min(8).max(64),
});

/**
 * Spec 013 R-24: a location the business itself publishes — never inferred.
 * `source_url` is the public page that publishes the address; it may be empty
 * when the draft cannot name a more specific page than the supplied website.
 */
/** The most branches the paid reading offers the quiz (founder decision of
 * 2026-10-28; it was 8). The owner still picks one. */
export const MAX_PUBLISHED_LOCATIONS = 20;

export const publishedLocationSchema = z.object({
  name: z.string().trim().min(1).max(160),
  address: z.string().trim().min(1).max(300),
  source_url: z.string().max(2_000).default(""),
});
export type PublishedLocation = z.infer<typeof publishedLocationSchema>;

/**
 * Spec 013 R-24: one Nuave category suggestion attached to exactly one
 * published offering. `offering` repeats the offering's own text so the
 * suggestion cannot drift to another offering.
 */
export const offeringCategorySuggestionSchema = z.object({
  offering: z.string().trim().min(1).max(300),
  category: z.string().trim().min(1).max(200),
});
export type OfferingCategorySuggestion = z.infer<
  typeof offeringCategorySuggestionSchema
>;

export const extractionDraftSchema = z.object({
  brand_name: z.string(),
  entity_scope: z.string(),
  brand_type: z.string(),
  category: z.string(),
  market_context: z.string(),
  service_channels: z
    .array(z.enum(["on_premise", "on_customer", "delivery", "online"]))
    .max(4)
    .refine((values) => new Set(values).size === values.length)
    .default([]),
  market_reach: z
    .enum(["sekitar", "beberapa", "seluruh", "luar", ""])
    .default(""),
  market_areas: z.array(z.string().trim().min(1).max(160)).max(8).default([]),
  published_locations: z
    .array(publishedLocationSchema)
    .max(MAX_PUBLISHED_LOCATIONS)
    .default([]),
  category_suggestions: z
    .array(z.string().trim().min(1).max(200))
    .max(3)
    .default([]),
  offering_category_suggestions: z
    .array(offeringCategorySuggestionSchema)
    .max(12)
    .default([]),
  target_customer: z.string(),
  official_sources: z.array(z.string()),
  verified_offerings: z.array(z.string()),
  verified_customer_needs: z.array(z.string()),
  verified_decision_criteria: z.array(z.string()),
  similar_businesses: z.array(similarBusinessSchema).max(3).optional(),
  brand_name_variants: z.array(z.string()),
  priority_offering: z.string(),
  conversion_action: z.string(),
  customer_supplied_facts: z.array(z.string()),
  known_accuracy_questions: z.array(z.string()),
  usp: z.string(),
  regulated_category_notes: z.string(),
  evidence: z.array(
    z.object({
      field: z.string(),
      value: z.string(),
      source_url: z.string(),
      note: z.string(),
    }),
  ),
  warnings: z.array(z.string()),
});

export const promptSchema = z.object({
  prompt_id: z.string(),
  category: promptCategorySchema,
  role: z.string(),
  branded: z.boolean(),
  question: z.string().trim().min(1).max(700),
  rationale: z.string().trim().min(1).max(700),
  inputs_used: z.array(z.string()).min(1).max(12),
  review_status: z.literal("needs_human_review"),
});

export const promptPackSchema = z.object({
  status: z.literal("draft_for_review"),
  prompt_pack_version: z.string(),
  // Spec 002/003: the live path generates the Indonesian pack (id-ID); the
  // deterministic English pack (en-US) remains for legacy/fixture callers.
  language: z.enum(["en-US", "id-ID"]),
  target_product: z.literal("ChatGPT"),
  brand: z.object({
    brand_name: z.string(),
    entity_scope: z.string(),
    brand_type: z.string(),
    category: z.string(),
    market_context: z.string(),
    target_customer: z.string(),
  }),
  summary: z.object({
    total_prompts: z.literal(10),
    unbranded_prompts: z.number().int().min(0).max(10),
    branded_prompts: z.number().int().min(0).max(10),
  }),
  prompts: z.array(promptSchema).length(10),
  self_check: z.object({
    ten_prompts: z.boolean(),
    one_prompt_per_slot: z.boolean(),
    canonical_composition: z.boolean(),
    no_brand_leakage: z.boolean(),
    verified_inputs_only: z.boolean(),
    verified_competitor_only: z.boolean(),
    single_entity_scope: z.boolean(),
    category_safety_pass: z.boolean(),
    independent_natural_questions: z.boolean(),
  }),
  warnings: z.array(z.string()),
});

/** Honest `system` label for the founder-local fixture observation path. */
export const SYNTHETIC_LOCAL_FIXTURE_SYSTEM =
  "synthetic-local-fixture" as const;

export const auditObservationSchema = z.object({
  prompt_id: z.string(),
  category: promptCategorySchema,
  branded: z.boolean(),
  question: z.string(),
  // Spec 003 R-14/R-20: the versioned neutral instruction used for this
  // observation. Recorded on the protected live path; optional so legacy
  // observations and testing-only providers that predate the versioned
  // instruction remain parseable.
  instruction_version: z.string().optional(),
  system: z.enum([
    ...APPROVED_LIVE_SYSTEMS,
    // Spec 018: the ChatGPT app through DataForSEO, with its own method check.
    DATAFORSEO_CHATGPT_SYSTEM,
    "Google Gemini API",
    "Groq + Tavily",
    "OpenRouter",
    // Labeled local fixture only — never satisfies the protected production
    // observation-method check, so it can never be mistaken for live evidence.
    "synthetic-local-fixture",
  ]),
  requested_model: z.string(),
  returned_model: z.string(),
  response_id: z.string(),
  observed_at: z.string(),
  raw_answer: z.string(),
  sources: z.array(sourceSchema),
  run_status: z.enum(["completed", "failed"]),
  failure_reason: z.string(),
  telemetry: z.array(
    z.object({
      stage: z.enum(["extract", "prompts", "observation", "report"]),
      attempt: z.number().int().min(1),
      status: z.enum(["completed", "failed"]),
      started_at: z.string(),
      completed_at: z.string(),
      latency_ms: z.number().int().nonnegative(),
      requested_model: z.string(),
      returned_model: z.string(),
      response_id: z.string(),
      service_tier: z.string(),
      usage: z.object({
        input_tokens: z.number().int().nonnegative(),
        cached_input_tokens: z.number().int().nonnegative(),
        cache_write_input_tokens: z.number().int().nonnegative(),
        output_tokens: z.number().int().nonnegative(),
        reasoning_output_tokens: z.number().int().nonnegative(),
        total_tokens: z.number().int().nonnegative(),
      }),
      web_search_calls: z.number().int().nonnegative(),
      accounted_cost_usd: z.number().nonnegative(),
      cost_basis: z.enum(["provider_usage", "preflight_reservation"]),
      pricing_version: z.string(),
      failure_reason: z.string(),
      // Safe provider completion diagnostics. These record how a response
      // ended, never any provider-authored content.
      provider_status: z.string().max(60).default(""),
      incomplete_reason: z.string().max(60).default(""),
      output_text_present: z.boolean().default(false),
      refusal_present: z.boolean().default(false),
      // Spec 003 R-20 attempt provenance: whether this telemetry entry is an
      // automatic retry and the safe failure category of a failed attempt.
      // Optional so pre-R-20 records and testing-only providers stay parseable.
      automatic: z.boolean().optional(),
      safe_failure_category: z.string().max(40).optional(),
    }),
  ),
});

export const AUDIT_COST_LIMIT_USD = 5;

export const auditCallTelemetrySchema =
  auditObservationSchema.shape.telemetry.element;

export const auditBudgetSchema = z.object({
  limit_usd: z.literal(AUDIT_COST_LIMIT_USD),
  carryover_cost_usd: z.number().nonnegative().max(AUDIT_COST_LIMIT_USD),
  // Retry-aware accounting (Spec 003 R-36): one extract + one prompt
  // generation + ten initial observations + up to two automatic retries per
  // question (max 30 observation attempts) + up to three report attempts.
  // 40 provides headroom above the theoretical 36-call maximum.
  calls: z.array(auditCallTelemetrySchema).max(40),
});

export const reportDetailSchema = z.object({
  prompt_id: z.string(),
  run: z.enum(["completed", "failed"]),
  appearance: z.enum(appearanceStatuses),
  recommendation: z.enum(recommendationStatuses),
  comparison: z.enum(comparisonStatuses),
  information: z.enum(informationStatuses),
  finding: z.string(),
  answer_excerpt: z.string(),
  evidence_note: z.string(),
  source_urls: z.array(z.string()),
});

export const observedCompetitorSchema = z.object({
  name: z.string().trim().min(1).max(160),
  relationship: z.enum([
    "client_preferred",
    "competitor_preferred",
    "compared_no_preference",
    "mentioned",
  ]),
  evidence_prompt_ids: z.array(z.string()).min(1).max(10),
});

/**
 * Spec 012 R-10: up to ten findings and ten priorities (priority order 1–10).
 * This is a ceiling, not a quota; the minimum of one is unchanged.
 */
export const REPORT_CONTENT_MAX_ITEMS = 10;

/** A finding as the writer returns it. */
const keyFindingSchema = z.object({
  title: z.string(),
  explanation: z.string(),
  evidence_prompt_ids: z.array(z.string()).min(1),
});

/** Spec 021 B-04/B-05: a finding's headline number, kept only when code can
 * confirm it ("0 dari 2", "3", "75+"). */
/** What a headline number counts (B-05), so code checks only that fact:
 * - a per-question fact, counted over the questions the finding cites
 *   ("0 dari 2", "2×") or over the source's completed checks ("1 dari 9");
 * - the distinct domains cited, or other businesses named, in the cited
 *   answers (per source or both);
 * - `verbatim`: a figure copied from a cited answer ("75+", "70 vs 75+"). */
export const HEADLINE_BASES = [
  "chatgpt_named",
  "chatgpt_not_named",
  "chatgpt_cited_only",
  "chatgpt_recommended",
  "chatgpt_not_recommended",
  "google_shown",
  "google_not_shown",
  "google_named",
  "google_not_named",
  "google_cited_only",
  "google_recommended",
  "named_by_either",
  "named_by_neither",
  "chatgpt_cited_domains",
  "google_cited_domains",
  "cited_domains",
  "chatgpt_named_businesses",
  "google_named_businesses",
  "named_businesses",
  "verbatim",
] as const;
export type HeadlineBasis = (typeof HEADLINE_BASES)[number];

/** Spec 027 B-06: the bases a new headline may not use: the "not" bases,
 * and those where a larger number is worse for the business (other
 * businesses named, its site cited without its name). A report saved
 * before Part B may carry one and still renders; the writer is no longer
 * offered them, and code drops a new headline on one. */
export const RETIRED_HEADLINE_BASES = [
  "chatgpt_not_named",
  "chatgpt_not_recommended",
  "google_not_shown",
  "google_not_named",
  "named_by_neither",
  "chatgpt_cited_only",
  "google_cited_only",
  "chatgpt_named_businesses",
  "google_named_businesses",
  "named_businesses",
] as const satisfies readonly HeadlineBasis[];
type RetiredBasis = (typeof RETIRED_HEADLINE_BASES)[number];

/** Spec 027 B-06: the bases the writer may give a headline: named,
 * recommended or shown answers, the domains cited, or a figure copied
 * verbatim, so a larger number is never worse. */
export const WRITER_HEADLINE_BASES = HEADLINE_BASES.filter(
  (basis): basis is Exclude<HeadlineBasis, RetiredBasis> =>
    !(RETIRED_HEADLINE_BASES as readonly string[]).includes(basis),
) as [
  Exclude<HeadlineBasis, RetiredBasis>,
  ...Exclude<HeadlineBasis, RetiredBasis>[],
];
export function isWriterHeadlineBasis(
  basis: string,
): basis is (typeof WRITER_HEADLINE_BASES)[number] {
  return (WRITER_HEADLINE_BASES as readonly string[]).includes(basis);
}

export const HEADLINE_NUMBER_MAX = 24;
export const HEADLINE_CAPTION_MAX = 160;

export const findingHeadlineSchema = z.object({
  number: z.string().trim().min(1).max(HEADLINE_NUMBER_MAX),
  caption: z.string().trim().min(1).max(HEADLINE_CAPTION_MAX),
  basis: z.enum(HEADLINE_BASES),
});

/** A priority as every writer before Spec 021 Part B returns it. */
const priorityItemSchema = z.object({
  order: z.number().int().min(1).max(REPORT_CONTENT_MAX_ITEMS),
  timing: z.enum(["do_first", "do_next"]),
  action: z.string(),
  why: z.string(),
  basis: z.string(),
  owner: z.enum(["business_owner", "admin", "marketing", "web_developer"]),
  done_when: z.string(),
  evidence_prompt_ids: z.array(z.string()).min(1),
  caveat: z.string(),
});

/** Spec 021 Part B's block, kept by every report written before Spec 025
 * Part A. */
export const TWO_SOURCE_WRITING_VERSION_V1 =
  "nuave-two-source-writing-v1" as const;
/** Spec 025 A-01: the block written from Part A on. It adds the moment's
 * caption, the plan steps' decisions and the page intros; the playbook item
 * is saved on each recommendation. Kept by every report written before
 * Spec 027 Part B. */
export const TWO_SOURCE_WRITING_VERSION_V2 =
  "nuave-two-source-writing-v2" as const;
/** Spec 027 Part B: the same fields, written under the grounded-judgement
 * rules: findings in two to four paragraphs, a verdict of two or three
 * sentences, headlines on positive bases only. Older blocks keep
 * rendering as saved. */
export const TWO_SOURCE_WRITING_VERSION =
  "nuave-two-source-writing-v3" as const;
export const TWO_SOURCE_WRITING_VERSIONS = [
  TWO_SOURCE_WRITING_VERSION_V1,
  TWO_SOURCE_WRITING_VERSION_V2,
  TWO_SOURCE_WRITING_VERSION,
] as const;

/** Spec 023 R-12: the two-source writer's prompt version, recorded in the
 * report's provenance so a delivered report shows which writer wrote it.
 * v3: Spec 025 Part A's fields (A-13). v4: Spec 027 Part B's writing
 * rules. */
export const TWO_SOURCE_PROMPT_VERSION = "nuave-two-source-prompt-v4" as const;

/** Spec 025 A-09: the nine items of PLAYBOOK.md "What a clinic can do". */
export const PLAYBOOK_ITEMS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type PlaybookItem = (typeof PLAYBOOK_ITEMS)[number];
export function isPlaybookItem(value: unknown): value is PlaybookItem {
  return (PLAYBOOK_ITEMS as readonly unknown[]).includes(value);
}

/** Spec 025 A-02: the two sources an answer can come from. */
export const MOMENT_SOURCES = ["chatgpt", "google"] as const;
export type MomentSource = (typeof MOMENT_SOURCES)[number];

/**
 * Spec 021 Part B: what the new writer adds to a two-source report, saved
 * with it. Absent on every report written before Part B. Spec 025 A-01: a
 * v2 block may also hold the fields below; each is absent on a v1 block and
 * when its check dropped it, and the renderer branches on their presence.
 * The saved shape has no word limits on purpose: a block that fails it is
 * dropped whole (`saveableTwoSourceWriting`), so the limits are checked
 * before saving and a failing field is dropped on its own.
 */
export const twoSourceWritingSchema = z.object({
  version: z.enum(TWO_SOURCE_WRITING_VERSIONS),
  /** One or two sentences for the header. */
  verdict: z.string(),
  /** "Menurut jawaban AI: …" (Spec 023 R-07), per business named in the answers. */
  competitor_reasons: z
    .array(z.object({ name: z.string(), reason: z.string() }))
    .max(20),
  /** Two or three short cards under Peta Pesaing. */
  takeaways: z.array(z.object({ title: z.string(), text: z.string() })).max(3),
  /** Penutup's three steps, with week ranges ("Minggu 1–2"). Spec 025 A-07:
   * a step may carry the owner's decision. */
  plan: z
    .array(
      z.object({
        weeks: z.string(),
        title: z.string(),
        text: z.string(),
        decision: z.string().trim().min(1).optional(),
      }),
    )
    .max(3),
  /** Short topic names for questions saved without one. */
  topic_names: z
    .array(z.object({ prompt_id: z.string(), topic: z.string() }))
    .max(10),
  /** Whether each AI Overview that names the business recommends it. */
  google_readings: z
    .array(z.object({ prompt_id: z.string(), recommended: z.boolean() }))
    .max(10),
  /** Spec 025 A-04: the answer code chose for the moment (A-02), never the
   * writer's choice, and the writer's caption, absent when it failed. */
  moment: z
    .object({
      prompt_id: z.string(),
      source: z.enum(MOMENT_SOURCES),
      caption: z.string().trim().min(1).optional(),
    })
    .optional(),
  /** Spec 025 A-08: Pesaing's and Celah topik's opening sentence; absent
   * when it failed, so the page shows its code headline (Spec 024 S-08). */
  intros: z
    .object({
      competitors: z.string().trim().min(1).optional(),
      topics: z.string().trim().min(1).optional(),
    })
    .optional(),
});

export const reportContentSchema = z.object({
  conclusion: z.string(),
  accuracy_status: z.enum([
    "no_clear_issues",
    "needs_confirmation",
    "needs_correction",
    "could_not_assess",
  ]),
  observed_competitors: z.array(observedCompetitorSchema).max(20),
  key_findings: z
    .array(
      keyFindingSchema.extend({ headline: findingHeadlineSchema.optional() }),
    )
    .min(1)
    .max(REPORT_CONTENT_MAX_ITEMS),
  // Spec 021 Part B: the new writer gives a recommendation a title (`action`)
  // and one paragraph (`why`) only, so the other fields are optional in a
  // saved report. Code never fills them in.
  priorities: z
    .array(
      priorityItemSchema.extend({
        timing: priorityItemSchema.shape.timing.optional(),
        basis: z.string().optional(),
        owner: priorityItemSchema.shape.owner.optional(),
        done_when: z.string().optional(),
        caveat: z.string().optional(),
        // Spec 025 A-09: optional, so reports saved before Part A pass.
        playbook_item: z.number().int().min(1).max(9).optional(),
      }),
    )
    .min(1)
    .max(REPORT_CONTENT_MAX_ITEMS),
  details: z.array(reportDetailSchema).length(10),
  two_source_writing: twoSourceWritingSchema.optional(),
});

const assessmentsSchema = z
  .array(
    z.object({
      prompt_id: z.string(),
      recommendation: z.enum(recommendationStatuses),
      comparison: z.enum(comparisonStatuses),
      information: z.enum(informationStatuses),
    }),
  )
  .length(10);

export const reportSynthesisSchema = reportContentSchema
  .pick({
    conclusion: true,
    accuracy_status: true,
  })
  .extend({
    key_findings: z
      .array(keyFindingSchema)
      .min(1)
      .max(REPORT_CONTENT_MAX_ITEMS),
    priorities: z
      .array(priorityItemSchema)
      .min(1)
      .max(REPORT_CONTENT_MAX_ITEMS),
    assessments: assessmentsSchema,
  });

/** Spec 021 B-04: at most six findings and six recommendations. */
export const TWO_SOURCE_WRITING_MAX_ITEMS = 6;

/** Spec 021 B-04 and Spec 025 A-13: the structured output of the new
 * two-source writer, with `playbook_item` given as `item`. Every field is
 * required (nulls where optional) for OpenAI's strict mode; lengths and
 * wording are checked by code afterwards. */
function twoSourceWritingSynthesisShape<
  T extends z.ZodType,
  B extends z.ZodType,
>(item: T, basis: B) {
  return z.object({
    // Spec 023 R-08: the plan before writing, first so it is written first.
    // Never saved. No bounds: the Claude SDK moves array bounds into
    // descriptions, and the check after it would then fail a paid call.
    storyline: z.object({
      main_message: z.string(),
      support: z.array(z.string()),
    }),
    verdict: z.string(),
    conclusion: z.string(),
    accuracy_status: reportContentSchema.shape.accuracy_status,
    key_findings: z
      .array(
        keyFindingSchema.extend({
          headline: z
            .object({
              number: z.string(),
              caption: z.string(),
              basis,
            })
            .nullable(),
        }),
      )
      .min(1)
      .max(TWO_SOURCE_WRITING_MAX_ITEMS),
    priorities: z
      .array(
        z.object({
          order: z.number().int().min(1).max(TWO_SOURCE_WRITING_MAX_ITEMS),
          action: z.string(),
          why: z.string(),
          evidence_prompt_ids: z.array(z.string()).min(1),
          // Spec 025 A-09: the one playbook item it follows.
          playbook_item: item,
        }),
      )
      .min(1)
      .max(TWO_SOURCE_WRITING_MAX_ITEMS),
    assessments: assessmentsSchema,
    competitor_reasons: twoSourceWritingSchema.shape.competitor_reasons,
    takeaways: twoSourceWritingSchema.shape.takeaways,
    plan: z
      .array(
        z.object({
          weeks: z.string(),
          title: z.string(),
          text: z.string(),
          // Spec 025 A-07: the owner's decision for this step, or null.
          decision: z.string().nullable(),
        }),
      )
      .length(3),
    topic_names: twoSourceWritingSchema.shape.topic_names,
    google_readings: twoSourceWritingSchema.shape.google_readings,
    // Spec 025 A-04: one sentence on what the moment's answer means; null
    // when the facts carry no moment.
    moment_caption: z.string().nullable(),
    // Spec 025 A-08: one conclusion sentence each for Pesaing and Celah
    // topik, or null.
    intros: z.object({
      competitors: z.string().nullable(),
      topics: z.string().nullable(),
    }),
  });
}

/** The writer's answer format: `playbook_item` an enum of 1 to 9, which
 * OpenAI's strict mode enforces. */
export const twoSourceWritingSynthesisSchema = twoSourceWritingSynthesisShape(
  z.literal(PLAYBOOK_ITEMS),
  // Spec 027 B-06: the writer is offered the positive bases only.
  z.enum(WRITER_HEADLINE_BASES),
);

/**
 * Spec 025 A-09 as amended (founder, 2026-11-08): the Claude SDK moves an
 * enum into a description, so Claude's format does not enforce it. Claude's
 * answer is parsed with any number here; a value outside 1 to 9 is "no item"
 * (`finishTwoSourceWriting`), never a failed paid call.
 */
export const twoSourceWritingSynthesisClaudeSchema =
  twoSourceWritingSynthesisShape(
    z.number(),
    // Claude is sent the format above; a "not" basis it returns anyway is
    // parsed here and dropped by code (`finishTwoSourceWriting`), never a
    // failed paid call (Spec 027 B-06).
    z.enum(HEADLINE_BASES),
  );

/**
 * Spec 012 R-13 (B2): the direct-ten intermediate synthesis contract permits
 * zero priorities — when no observed gap supports an action the model returns
 * `priorities: []` instead of inventing one. This is a generation-stage
 * contract only: the persisted `reportContentSchema` minimum of one and the
 * historical synthesis minimum are unchanged, and no template wording ever
 * enters a request.
 */
export const directTenReportSynthesisSchema = reportSynthesisSchema.extend({
  priorities: z
    .array(reportSynthesisSchema.shape.priorities.element)
    .min(0)
    .max(REPORT_CONTENT_MAX_ITEMS),
});

/** The synthesis contract a method uses for structured output and response
 * parsing. Direct-ten takes the zero-priority intermediate shape; every other
 * method keeps the shared minimum of one. */
export function reportSynthesisSchemaForMethod(
  questionMethod?: AuditQuestionMethod,
) {
  return questionMethod === "direct-ten"
    ? directTenReportSynthesisSchema
    : reportSynthesisSchema;
}

export type Source = z.infer<typeof sourceSchema>;
export type SimilarBusiness = z.infer<typeof similarBusinessSchema>;
export type BusinessBrief = z.infer<typeof businessBriefSchema>;
export type ExtractionDraft = z.infer<typeof extractionDraftSchema>;
type ParsedAuditPrompt = z.infer<typeof promptSchema>;
export type AuditPrompt = Omit<ParsedAuditPrompt, "category"> & {
  category:
    CanonicalPromptCategory | LegacyPromptCategory | DirectTenPromptCategory;
};
export type PromptPack = z.infer<typeof promptPackSchema>;
type ParsedAuditObservation = z.infer<typeof auditObservationSchema>;
export type AuditObservation = Omit<ParsedAuditObservation, "category"> & {
  category:
    CanonicalPromptCategory | LegacyPromptCategory | DirectTenPromptCategory;
};
export type AuditCallTelemetry = z.infer<typeof auditCallTelemetrySchema>;
export type AuditBudget = z.infer<typeof auditBudgetSchema>;
export type ReportDetail = z.infer<typeof reportDetailSchema>;
export type ObservedCompetitor = z.infer<typeof observedCompetitorSchema>;
export type ReportContent = z.infer<typeof reportContentSchema>;
export type ReportSynthesis = z.infer<typeof reportSynthesisSchema>;
export type DirectTenReportSynthesis = z.infer<
  typeof directTenReportSynthesisSchema
>;
export type TwoSourceWriting = z.infer<typeof twoSourceWritingSchema>;
/** The wider of the two formats (Claude's `playbook_item` is any number),
 * so code handles a value outside the enum. */
export type TwoSourceWritingSynthesis = z.infer<
  typeof twoSourceWritingSynthesisClaudeSchema
>;

export type AuditReport = ReportContent & {
  report_version: "nuave-report-v3";
  // The live route uses plain-id-v1; plain-en-v1 remains supported for the
  // legacy English contract and its tests.
  writing_standard_version: "plain-en-v1" | "plain-id-v1";
  generated_at: string;
  system_label: string;
  provenance: {
    report_prompt_version: string;
    prompt_contract_version: string;
    /** Explicit question method the report was built under (Spec 009);
     * absent only for reports predating the method contract. */
    question_method?: AuditQuestionMethod;
    requested_report_model: string;
    returned_report_model: string;
    report_response_id: string;
    initial_report_response_id: string;
    report_call_count: number;
    language_retry_performed: boolean;
    language_retry_violations: string[];
  };
  method_summary: string;
  facts: {
    discovery: {
      recommended: number;
      mentioned_not_recommended: number;
      absent: number;
      completed: number;
      total: number;
      failed: number;
      recommendation_label: string;
      mention_label: string;
    };
    recognition: {
      recognized: number;
      completed: number;
      total: number;
      failed: number;
      label: string;
    };
    comparison: {
      client_preferred: number;
      competitor_preferred: number;
      compared_no_preference: number;
      label: string;
    };
    information: {
      confirmed: number;
      incomplete: number;
      conflicting: number;
      label: string;
    };
    coverage: {
      completed: number;
      total: number;
      failed: number;
      label: string;
    };
  };
  counts: {
    unbranded_recommended: number;
    unbranded_mentioned: number;
    unbranded_total: number;
    branded_recognized: number;
    branded_total: number;
    failed: number;
  };
  /**
   * Appeared/assessed-denominator measures (AC-17): "appeared" counts
   * appearance === "mentioned" regardless of recommendation status.
   * Comparison and information are "assessed" only when the brand appeared
   * AND that dimension was judged. Recommendation follows the same rule for
   * historical methods; direct-ten (Spec 009 R-07) counts every completed
   * answer, so its denominator stays ten when all ten answers completed.
   */
  measures: {
    overall: { appeared: number; total: number };
    unbranded: { appeared: number; total: number };
    branded: { appeared: number; total: number };
    recommendation: { recommended: number; assessed: number };
    comparison: { client_preferred: number; assessed: number };
    information: {
      confirmed: number;
      incomplete: number;
      conflicting: number;
      assessed: number;
    };
  };
  /** Spec 018: the code-built two-source block (R-13, R-16..R-19). Absent on
   * reports saved before Spec 018, which keep today's renderer (R-29). */
  two_source?: TwoSourceReport;
  operational_telemetry: {
    pricing_version: string;
    cost_limit_usd: number;
    carryover_cost_usd: number;
    call_count: number;
    failed_call_count: number;
    latency_ms: number;
    input_tokens: number;
    cached_input_tokens: number;
    cache_write_input_tokens: number;
    output_tokens: number;
    reasoning_output_tokens: number;
    total_tokens: number;
    web_search_calls: number;
    accounted_cost_usd: number;
    calls: AuditCallTelemetry[];
  };
};
