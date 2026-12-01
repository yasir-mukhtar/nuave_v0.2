/**
 * Spec 030: load a saved clinic order from local replay fixtures
 * (`scripts/clinic-replay/export.sh`) into the inputs the report steps use,
 * with no database and no provider.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type {
  ChatgptRaw,
  CountedFacts,
  GoogleRaw,
  ReportQuestion,
} from "../../src/lib/clinic-report/count";
import type { Ask } from "../../src/lib/clinic-report/evidence";
import type { LogoRead, ProfileFact } from "../../src/lib/clinic-report/facts";
import {
  siteFacts,
  type SiteFacts,
} from "../../src/lib/clinic-report/site-facts";
import { WORDS_TO_CHECK } from "../../src/lib/clinic-report/pipeline";
import { readProfile } from "../../src/lib/clinic-report/report-tables";

export const FIXTURES = process.env.CLINIC_FIXTURES_DIR ?? ".clinic-fixtures";

type Row = { kind: string; item: string; body: string; created_at: string };

function rows(dir: string, kind: string): Row[] {
  const file = join(dir, `${kind}.json`);
  if (!existsSync(file)) return [];
  return JSON.parse(readFileSync(file, "utf8"))[0].results as Row[];
}

function one<T>(dir: string, kind: string): T | null {
  const r = rows(dir, kind)[0];
  return r ? (JSON.parse(r.body) as T) : null;
}

export type SavedOrder = {
  id: string;
  clinic: string;
  area: string;
  website: string;
  startedAt: string;
  questions: ReportQuestion[];
  facts: CountedFacts;
  ownBrand: string;
  ownPattern: string;
  site: SiteFacts & { unread?: string[] };
  pages: Array<{ url: string; title: string; text: string }>;
  profiles: ProfileFact[];
  ownProfile: Record<string, unknown> | null;
  searchVolume: Array<{ keyword: string; volume: number | null }>;
  logos: LogoRead[] | null;
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
};

export function savedOrderIds(): string[] {
  if (!existsSync(FIXTURES)) return [];
  return readdirSync(FIXTURES).filter((d) => /^[0-9a-f]{32}$/.test(d));
}

export function loadSavedOrder(id: string): SavedOrder {
  const dir = join(FIXTURES, id);
  const order = rows(dir, "order")[0] as unknown as {
    intake_json: string;
    started_at: string;
  };
  const intake = JSON.parse(order.intake_json) as {
    name: string;
    website: string;
    area: { name: string };
  };
  const brands = one<{
    own: string;
    brands: Array<{ brand: string; pattern: string }>;
  }>(dir, "brands")!;
  const profiles =
    one<
      Array<{
        name: string;
        own: boolean;
        profile: Record<string, unknown> | null;
      }>
    >(dir, "profiles") ?? [];
  const logos = one<{ read?: { logo?: LogoRead[] } }>(dir, "logos");
  const volume = one<unknown>(dir, "search-volume");
  const asks = <T>(kind: string): Ask<T>[] =>
    rows(dir, kind).map((r) => {
      const [code, repeat] = r.item.split("-");
      return {
        code,
        repeat: Number(repeat),
        result: (JSON.parse(r.body) as { result: T | null }).result,
      };
    });
  return {
    id,
    clinic: intake.name,
    area: intake.area.name,
    website: intake.website,
    startedAt: order.started_at,
    questions: one<{ questions: ReportQuestion[] }>(dir, "questions")!
      .questions,
    facts: one<{ facts: CountedFacts }>(dir, "counts")!.facts,
    ownBrand:
      brands.brands.find((b) => b.pattern === brands.own)?.brand ?? intake.name,
    ownPattern: brands.own,
    // Recomputed from the saved pages, so a fix to the site-facts code shows
    // in the replay; the saved lists of unread pages are kept.
    site: recomputeSite(dir, one<SiteFacts>(dir, "site-facts")!),
    pages:
      one<Array<{ url: string; title: string; text: string }>>(
        dir,
        "site-pages",
      ) ?? [],
    profiles: profiles.map((p) => readProfile(p.name, p.own, p.profile)),
    ownProfile: profiles.find((p) => p.own)?.profile ?? null,
    searchVolume: Array.isArray(volume)
      ? (volume as Array<{ keyword: string; volume: number | null }>)
      : [],
    logos: logos?.read?.logo ?? null,
    chatgpt: asks<ChatgptRaw>("ask-chatgpt"),
    google: asks<GoogleRaw>("ask-google"),
  };
}

type PageRecord = {
  url: string;
  plain: string | null;
  rendered: string | null;
};

function recomputeSite(dir: string, saved: SiteFacts): SiteFacts {
  const pages = rows(dir, "page").map((r) => JSON.parse(r.body) as PageRecord);
  if (!pages.length) return saved;
  const keyOf = (url: string) =>
    url.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "_");
  return {
    ...saved,
    ...siteFacts(
      pages
        .filter((p) => p.plain)
        .map((p) => ({ key: keyOf(p.url), html: p.plain! })),
      pages
        .filter((p) => p.rendered)
        .map((p) => ({ key: keyOf(p.url), text: p.rendered! })),
      WORDS_TO_CHECK,
    ),
  };
}
