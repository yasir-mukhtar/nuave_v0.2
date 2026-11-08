"use client";

import { useLayoutEffect, useRef } from "react";
import { AnswerMarkdown } from "@/app/audit/report/AnswerMarkdown";
import {
  MENTION_LABEL,
  SOURCE_LABEL,
  mentionState,
  type Source,
} from "@/app/audit/report/report-v2-data";
import { SUPPORT_EMAIL } from "@/lib/legal";
import type {
  TwoSourceQuestion,
  TwoSourceReport,
} from "@/lib/audit/two-source-report";
import { urlDomain } from "@/lib/audit/two-source-report";
import { answered, appendixNotes } from "@/lib/report-pdf/appendix";
import {
  APPENDIX,
  APPENDIX_INDEX,
  CONTINUED,
  appendixLabel,
  sectionPageLabel,
  volumeText,
} from "@/lib/report-pdf/fixed-text";
import type { PdfPage } from "@/lib/report-pdf/page-list";
import { cn } from "@/lib/utils";
import styles from "./designed.module.css";
import { Frame, MarkIcon, T, dayMonthYear, type Context } from "./parts";

/**
 * Spec 024 Part 3: the appendix. A0 lists every question (L-01); A1 to A10
 * hold each question with the full ChatGPT answer and the full Google text,
 * their cited sources as numbered lists, the empty and failed states (L-03)
 * and the code-built notes (L-04). A question too tall for one page is split
 * by measuring in the browser (L-05, L-06), at a paragraph, a list item, a
 * table row or, inside a paragraph longer than a page, a sentence; nothing is
 * cut or set smaller. The ready marker waits until the split has finished.
 */

/* ------------------------------ the plan ------------------------------ */

/** One column of a split question: a share of one source's flow, under
 * that source's heading ("lanjutan" after its first column). */
export type QuestionColumn = {
  source: Source;
  html: string;
  continued: boolean;
};

/** One printed part of a question. `both`: the two sources side by side,
 * whole. `columns`: a question too tall for that, set in columns two a page
 * (founder, 2026-11-08: long text goes in columns): ChatGPT's columns, then
 * Google's, so a source can start in the other's last free column. */
export type QuestionPart =
  | { layout: "both"; html: Record<Source, string> }
  | { layout: "columns"; columns: [QuestionColumn, QuestionColumn | null] };

export type AppendixPlan = Map<number, QuestionPart[]>;

/** The parts that replace each question's page in the page list, with
 * their labels ("A3 · 1/2"), renumbered (L-05: only the appendix moves). */
export function expandAppendix(
  pages: readonly PdfPage[],
  plan: AppendixPlan,
): (PdfPage & { appendixPart?: QuestionPart })[] {
  const out: (PdfPage & { appendixPart?: QuestionPart })[] = [];
  for (const page of pages) {
    if (page.kind !== "lampiran_soal") {
      out.push({ ...page });
      continue;
    }
    const parts = plan.get(page.question!) ?? [];
    const list = parts.length ? parts : [undefined];
    list.forEach((part, i) =>
      out.push({
        ...page,
        part: { index: i + 1, of: list.length },
        label: appendixLabel(page.question!, i + 1, list.length),
        appendixPart: part,
      }),
    );
  }
  return out.map((page, i) => ({ ...page, number: i + 1 }));
}

/* ----------------------------- measuring ----------------------------- */

type Unit = {
  el: Element;
  html: string;
  height: number;
  /** The source whose flow the unit belongs to. */
  source?: Source;
  /** Units of one list or table print inside one wrapper. */
  group?: {
    key: string;
    tag: "ul" | "ol" | "table";
    className: string;
    /** A source list says whose it is (`data-sources-of`). */
    sourcesOf?: string;
    start?: number;
    head?: string;
    headHeight?: number;
    isHead?: boolean;
  };
};

/** Sentences of a paragraph's HTML, split only between sentences. A tag cut
 * at a split is closed by the browser when the piece is set. */
function sentencePieces(html: string): string[] {
  return html.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(*])/).filter(Boolean);
}

function marginBottom(el: Element): number {
  return parseFloat(getComputedStyle(el).marginBottom) || 0;
}

/** The flow's units, in order, each with its height on the page (the
 * distance to the next unit's top, so the gaps are counted once). */
function flowUnits(flow: HTMLElement, source: Source): Unit[] {
  const raw: Omit<Unit, "height">[] = [];
  let key = 0;
  const visit = (el: Element) => {
    const list = el.matches("ul, ol") ? el : null;
    const table = el.matches("table") ? el : el.querySelector(":scope > table");
    if (list) {
      const group = {
        key: `${source}-g${key++}`,
        tag: list.tagName.toLowerCase() as "ul" | "ol",
        className: list.getAttribute("class") ?? "",
        sourcesOf: list.getAttribute("data-sources-of") ?? undefined,
      };
      const start = Number(list.getAttribute("start") ?? "1") || 1;
      [...list.children].forEach((li, i) =>
        raw.push({
          el: li,
          html: li.outerHTML,
          group: { ...group, start: start + i },
        }),
      );
    } else if (table) {
      const head = table.querySelector(":scope > thead");
      const group = {
        key: `${source}-g${key++}`,
        tag: "table" as const,
        className: table.getAttribute("class") ?? "",
        head: head?.outerHTML,
        headHeight: head?.getBoundingClientRect().height ?? 0,
      };
      if (head)
        raw.push({ el: head, html: "", group: { ...group, isHead: true } });
      for (const row of table.querySelectorAll(":scope > tbody > tr"))
        raw.push({ el: row, html: row.outerHTML, group });
    } else {
      raw.push({ el, html: el.outerHTML });
    }
  };
  for (const child of flow.children) {
    if (child.matches("[data-answer-body]"))
      for (const block of child.children) visit(block);
    else visit(child);
  }
  const top = flow.getBoundingClientRect().top;
  const tops = raw.map((u) => u.el.getBoundingClientRect().top - top);
  const last = raw.at(-1);
  const end = last
    ? last.el.getBoundingClientRect().bottom - top + marginBottom(last.el)
    : 0;
  return raw.map((u, i) => ({
    ...u,
    source,
    height: Math.max(0, (tops[i + 1] ?? end) - tops[i]!),
  }));
}

function flowHeight(units: readonly Unit[]): number {
  return units.reduce((sum, u) => sum + u.height, 0);
}

/** The HTML of one share of a flow: units of one list or table go back
 * into one wrapper; a table continued on a new page repeats its head. */
function shareHtml(units: readonly Unit[]): string {
  let html = "";
  let i = 0;
  while (i < units.length) {
    const unit = units[i]!;
    const group = unit.group;
    if (!group) {
      html += unit.html;
      i += 1;
      continue;
    }
    const same: Unit[] = [];
    while (i < units.length && units[i]!.group?.key === group.key) {
      same.push(units[i]!);
      i += 1;
    }
    const cls = group.className ? ` class="${group.className}"` : "";
    if (group.tag === "table") {
      const rows = same.filter((u) => !u.group?.isHead);
      html += `<div data-table><table${cls}>${group.head ?? ""}<tbody>${rows.map((u) => u.html).join("")}</tbody></table></div>`;
    } else {
      const start =
        group.tag === "ol" ? ` start="${same[0]!.group!.start}"` : "";
      const whose = group.sourcesOf
        ? ` data-sources-of="${group.sourcesOf}"`
        : "";
      html += `<${group.tag}${cls}${whose}${start}>${same.map((u) => u.html).join("")}</${group.tag}>`;
    }
  }
  return html;
}

/** Units that never end a page: a table's head, the sources heading and
 * the answer's headings stay with what follows them. */
function keepsWithNext(unit: Unit): boolean {
  return Boolean(
    unit.group?.isHead ||
    unit.el.matches(
      "[data-inline-head], [data-sources-head], h1, h2, h3, h4, h5, h6",
    ),
  );
}

/** The room a heading needs for the start of a paragraph after it: about
 * three lines of answer text. */
const FIRST_LINES = 72;

/** How a block longer than a page is cut: a paragraph between sentences, a
 * code block between lines. Other blocks are kept whole. */
function cutter(el: Element) {
  if (el.tagName === "P")
    return { tag: "p", pieces: sentencePieces(el.innerHTML), join: " " };
  if (el.tagName === "PRE")
    return {
      tag: "pre",
      pieces: el.innerHTML
        .split("\n")
        .filter((line, i, all) => line || i < all.length - 1),
      join: "\n",
    };
  return null;
}

/**
 * L-05: a flow cut into shares of at most `capacity` px. A table continued
 * in a new share repeats its head, and the head's height is counted there.
 * A block longer than the room is cut (`cutter`) and its pieces measured in
 * `scratch`, which has the flow's own width and styles.
 */
function packFlow(
  units: readonly Unit[],
  capacity: number,
  scratch: HTMLElement,
): Unit[][] {
  const shares: Unit[][] = [[]];
  let used = 0;
  const current = () => shares.at(-1)!;
  const newShare = () => {
    shares.push([]);
    used = 0;
  };
  /** The head a table row brings into the current share, if it starts the
   * table there. */
  const headExtra = (unit: Unit) =>
    unit.group?.tag === "table" &&
    !unit.group.isHead &&
    !current().some((u) => u.group?.key === unit.group!.key)
      ? (unit.group.headHeight ?? 0)
      : 0;
  const place = (unit: Unit) => {
    used += unit.height + headExtra(unit);
    current().push(unit);
  };
  units.forEach((unit, i) => {
    if (keepsWithNext(unit)) {
      // What follows, up to the first unit that can end a share (a heading
      // before a table brings the table's head and its first row).
      let need = unit.height;
      for (let k = i + 1; k < units.length; k += 1) {
        const following = units[k]!;
        // A paragraph or code block can be cut, so a heading needs room
        // for its first lines only.
        need += cutter(following.el)
          ? Math.min(following.height, FIRST_LINES)
          : following.height;
        if (!keepsWithNext(following)) break;
      }
      if (current().length && used + need > capacity) newShare();
      place(unit);
      return;
    }
    if (used + unit.height + headExtra(unit) <= capacity) {
      place(unit);
      return;
    }
    const cut = cutter(unit.el);
    // Fits on a page of its own, or cannot be cut: start a new share.
    if (!cut || unit.height <= capacity) {
      if (current().length) newShare();
      place(unit);
      return;
    }
    // Longer than the room left: cut it, piece by piece.
    let taken: string[] = [];
    const measure = (parts: string[]) => {
      scratch.innerHTML = `<${cut.tag}>${parts.join(cut.join)}</${cut.tag}>`;
      const el = scratch.firstElementChild!;
      return el.getBoundingClientRect().height + marginBottom(el);
    };
    const flush = () => {
      if (!taken.length) return;
      const html = `<${cut.tag}>${taken.join(cut.join)}</${cut.tag}>`;
      const height = measure(taken);
      current().push({ el: unit.el, html, height, source: unit.source });
      used += height;
      taken = [];
    };
    for (const piece of cut.pieces) {
      const next = [...taken, piece];
      if (
        used + measure(next) > capacity &&
        (taken.length || current().length)
      ) {
        flush();
        newShare();
        taken = [piece];
      } else {
        taken = next;
      }
    }
    flush();
    scratch.innerHTML = "";
  });
  return shares.filter((s) => s.length);
}

/* --------------------------- the flows' parts --------------------------- */

type Sourced = { title: string; url: string };

function sourcesOf(
  ctx: Context,
  question: TwoSourceQuestion,
  source: Source,
): Sourced[] {
  if (source === "google") return question.google.references;
  const observation = ctx.data.observations.find(
    (o) => o.prompt_id === question.prompt_id,
  );
  return observation?.sources ?? [];
}

function answerText(
  ctx: Context,
  question: TwoSourceQuestion,
  source: Source,
): string {
  if (source === "google") return question.google.text;
  return (
    ctx.data.observations.find((o) => o.prompt_id === question.prompt_id)
      ?.raw_answer ?? ""
  );
}

/** A source's flow: the full answer, then its numbered sources (L-02, L-06),
 * or the line that there are none. Measured and printed with the same
 * markup, so a share prints exactly as it was measured. */
function Flow({
  ctx,
  question,
  source,
}: {
  ctx: Context;
  question: TwoSourceQuestion;
  source: Source;
}) {
  const sources = sourcesOf(ctx, question, source);
  // Google's flow opens with its own heading, used when it starts partway
  // down a column after ChatGPT's last share.
  const head =
    source === "google" ? (
      <div data-inline-head className={styles.qInlineHead}>
        <SourceHead
          ctx={ctx}
          question={question}
          source={source}
          continued={false}
        />
      </div>
    ) : null;
  if (!answered(question, source))
    return (
      <div
        className={styles.qFlow}
        data-flow={`${question.ordinal}:${source}`}
        data-type="text"
      >
        {head}
        <StateCard ctx={ctx} question={question} source={source} />
      </div>
    );
  return (
    <div
      className={styles.qFlow}
      data-flow={`${question.ordinal}:${source}`}
      data-type="text"
    >
      {head}
      <AnswerMarkdown
        raw={answerText(ctx, question, source)}
        names={ctx.input.ownNames ?? [ctx.name]}
        bare
      />
      <div data-sources-head>
        <T role="label" className={styles.qSourcesHead}>
          {APPENDIX.sources}
        </T>
      </div>
      {sources.length ? (
        <ol className={styles.qSources} data-sources-of={source}>
          {sources.map((item, i) => (
            <li key={i}>
              <T role="text" as="span" className={styles.qSourceHost}>
                {urlDomain(item.url) || item.url}
              </T>
              {item.title ? (
                <T role="small" as="span" className={styles.block}>
                  {item.title}
                </T>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <T role="small" className={styles.qNoSources}>
          {APPENDIX.noSources}
        </T>
      )}
    </div>
  );
}

/**
 * Renders every answered flow at both widths, out of sight, measures it and
 * hands back the plan. Shown only while the plan is made; it is not inside a
 * PDF page and leaves the document before the ready marker is set.
 */
export function AppendixMeasure({
  ctx,
  onPlan,
}: {
  ctx: Context;
  onPlan: (plan: AppendixPlan) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    /** A probe box's content height (its padding left out). */
    const box = (selector: string) => {
      const found = el.querySelector<HTMLElement>(selector);
      if (!found) return 0;
      const style = getComputedStyle(found);
      return (
        found.clientHeight -
        (parseFloat(style.paddingTop) || 0) -
        (parseFloat(style.paddingBottom) || 0)
      );
    };
    // The flows are measured at the printed column's width, read from the
    // probe page, so a layout change cannot make the plan differ from the
    // print.
    const column = el.querySelector<HTMLElement>(
      "[data-probe=half] [data-q-box]",
    );
    if (column?.clientWidth)
      for (const flow of el.querySelectorAll<HTMLElement>(
        "[data-flow], [data-scratch]",
      ))
        flow.style.width = `${column.clientWidth}px`;
    // The room an answer has on a printed page, read from probe pages that
    // use the printed layout.
    // Room kept spare: the last block's bottom margin, and in a column of a
    // single-source page the rounding of a paragraph cut between sentences.
    const halfRoom = Math.max(0, box("[data-probe=half] [data-q-box]") - 12);
    const columnRoom = Math.max(0, box("[data-probe=half] [data-q-box]") - 24);
    const plan: AppendixPlan = new Map();
    for (const question of ctx.two.questions) {
      const flows = {} as Record<Source, { half?: Unit[] }>;
      for (const source of ["chatgpt", "google"] as const) {
        const flow = el.querySelector<HTMLElement>(
          `[data-flow="${question.ordinal}:${source}"]`,
        );
        flows[source] = {
          half: flow ? flowUnits(flow, source) : undefined,
        };
      }
      /** A source's answer without Google's own heading (used only when
       * Google starts partway down a column). */
      const answer = (s: Source) =>
        (flows[s].half ?? []).filter(
          (u) => !u.el.matches("[data-inline-head]"),
        );
      const fits = (["chatgpt", "google"] as const).every(
        (s) => !answered(question, s) || flowHeight(answer(s)) <= halfRoom,
      );
      // jsdom and an unmeasured layout read 0: one page per question.
      if (fits || !halfRoom) {
        plan.set(question.ordinal, [
          {
            layout: "both",
            html: {
              chatgpt: shareHtml(answer("chatgpt")),
              google: shareHtml(answer("google")),
            },
          },
        ]);
        continue;
      }
      // L-05: too tall together. The two flows run as one, ChatGPT then
      // Google (an unanswered source is its card), cut into column-high
      // shares that print two a page; Google starts under its own heading
      // wherever ChatGPT ends.
      const scratch = el.querySelector<HTMLElement>(
        `[data-scratch="${question.ordinal}"]`,
      );
      const shares = scratch
        ? packFlow(
            [...(flows.chatgpt.half ?? []), ...(flows.google.half ?? [])],
            columnRoom,
            scratch,
          )
        : [];
      const seen = new Set<Source>();
      const columns: QuestionColumn[] = shares.map((share) => {
        const first = share[0]!;
        const source = first.source ?? "chatgpt";
        const opens = first.el.matches("[data-inline-head]");
        const column = {
          source,
          html: shareHtml(opens ? share.slice(1) : share),
          continued: !opens && seen.has(source),
        };
        for (const unit of share) if (unit.source) seen.add(unit.source);
        return column;
      });
      const parts: QuestionPart[] = [];
      for (let k = 0; k < columns.length; k += 2)
        parts.push({
          layout: "columns",
          columns: [columns[k]!, columns[k + 1] ?? null],
        });
      plan.set(question.ordinal, parts);
    }
    onPlan(plan);
  }, [ctx, onPlan]);
  const probe = ctx.pages.find((p) => p.kind === "lampiran_soal");
  return (
    <div ref={root} className={styles.measure} aria-hidden="true">
      {probe ? (
        <>
          <div data-probe="half">
            <QuestionPage ctx={ctx} page={probe} part={undefined} probe />
          </div>
        </>
      ) : null}
      {ctx.two.questions.flatMap((question) =>
        (["chatgpt", "google"] as const).map((source) => (
          <div key={`${question.ordinal}${source}`}>
            <Flow ctx={ctx} question={question} source={source} />
            {source === "chatgpt" ? (
              <div
                className={styles.qFlow}
                data-scratch={`${question.ordinal}`}
              />
            ) : null}
          </div>
        )),
      )}
    </div>
  );
}

/* ------------------------------- A0 ------------------------------- */

function StateCell({
  question,
  source,
}: {
  question: TwoSourceQuestion;
  source: Source;
}) {
  const state = mentionState(question, source);
  return (
    <span className={styles.a0State} data-mention={state}>
      <MarkIcon
        state={state}
        color="var(--pdf-light-accent)"
        ink="var(--pdf-light-bg)"
        size={16}
      />
      <T role="small" as="span">
        {MENTION_LABEL[state]}
      </T>
    </span>
  );
}

function sentDay(two: TwoSourceReport): string | null {
  const at = two.checked_to ?? two.checked_from;
  return at ? dayMonthYear.format(new Date(at)) : null;
}

export function AppendixIndexPage({
  page,
  ctx,
}: {
  page: PdfPage;
  ctx: Context;
}) {
  const { two } = ctx;
  const target = (ordinal: number) =>
    ctx.pages.find((p) => p.kind === "lampiran_soal" && p.question === ordinal);
  const day = sentDay(two);
  return (
    <Frame page={page} ctx={ctx} label={sectionPageLabel("05", ctx.name)}>
      <div className={styles.a0Head}>
        <div>
          <T role="label" className={styles.accent}>
            {APPENDIX_INDEX.eyebrow}
          </T>
          <T role="title" as="h1" className={styles.pageTitle}>
            {APPENDIX_INDEX.title}
          </T>
          <T role="text" className={styles.a0Lede}>
            {APPENDIX_INDEX.lede(two.questions.length)}
          </T>
        </div>
        <dl className={styles.a0Meta}>
          {day ? (
            <div>
              <T role="label" as="dt">
                {APPENDIX_INDEX.sent}
              </T>
              <T role="text" as="dd">
                {day}
              </T>
            </div>
          ) : null}
          <div>
            <T role="label" as="dt">
              {APPENDIX_INDEX.chatgpt}
            </T>
            <T role="text" as="dd">
              {APPENDIX_INDEX.from(two.places.chatgpt.name)}
            </T>
          </div>
          <div>
            <T role="label" as="dt">
              {APPENDIX_INDEX.google}
            </T>
            <T role="text" as="dd">
              {APPENDIX_INDEX.from(two.places.google.name)}
            </T>
          </div>
        </dl>
      </div>
      <table className={styles.a0} data-appendix-index>
        <thead>
          <tr>
            {[
              APPENDIX_INDEX.number,
              APPENDIX_INDEX.question,
              APPENDIX_INDEX.topic,
              APPENDIX_INDEX.chatgpt,
              APPENDIX_INDEX.google,
              APPENDIX_INDEX.page,
            ].map((label) => (
              <th key={label}>
                <T role="label" as="span">
                  {label}
                </T>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {two.questions.map((q) => (
            <tr key={q.prompt_id} data-a0-row={q.ordinal}>
              <td>
                <T role="label" as="span">
                  {String(q.ordinal).padStart(2, "0")}
                </T>
              </td>
              <td>
                <T role="small" as="span" className={styles.a0Question}>
                  {`“${q.question}”`}
                </T>
              </td>
              <td>
                <T role="small" as="span" className={styles.block}>
                  {q.topic ?? ""}
                </T>
                {q.volume !== null ? (
                  <T role="small" as="span" className={styles.block}>
                    {APPENDIX.volumeValue(volumeText(q.volume))}
                  </T>
                ) : null}
              </td>
              <td>
                <StateCell question={q} source="chatgpt" />
              </td>
              <td>
                <StateCell question={q} source="google" />
              </td>
              <td data-target={target(q.ordinal)?.number}>
                <T role="label" as="span">
                  {`A${q.ordinal}`}
                </T>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}

/* ---------------------------- A1 to A10 ---------------------------- */

function helpHref(two: TwoSourceReport, question: TwoSourceQuestion) {
  // D-8: today's help path (Spec 018), the same address and subject as the
  // web report's "Minta bantuan".
  const order = two.order_number ? ` ${two.order_number}` : "";
  const subject = `Minta bantuan pesanan${order}, pertanyaan ${question.ordinal}`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

function observedTime(value: string | null | undefined): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(value));
}

function SourceHead({
  ctx,
  question,
  source,
  continued,
}: {
  ctx: Context;
  question: TwoSourceQuestion;
  source: Source;
  continued: boolean;
}) {
  const state = mentionState(question, source);
  const observation = ctx.data.observations.find(
    (o) => o.prompt_id === question.prompt_id,
  );
  const time = observedTime(
    source === "chatgpt"
      ? observation?.observed_at
      : question.google.observed_at,
  );
  const place =
    source === "chatgpt"
      ? ctx.two.places.chatgpt.name
      : ctx.two.places.google.name;
  return (
    <div className={styles.qHead}>
      <T role="heading" as="h2" className={styles.qSourceName}>
        {continued
          ? `${SOURCE_LABEL[source]} · ${CONTINUED}`
          : SOURCE_LABEL[source]}
      </T>
      <span className={styles.qHeadMeta}>
        <span className={styles.chip}>
          <T role="label" as="span" className={styles.accent}>
            {MENTION_LABEL[state]}
          </T>
        </span>
        <T role="small" as="span">
          {[time, APPENDIX.from(place)].filter(Boolean).join(" · ")}
        </T>
      </span>
    </div>
  );
}

function StateCard({
  ctx,
  question,
  source,
}: {
  ctx: Context;
  question: TwoSourceQuestion;
  source: Source;
}) {
  const failed = mentionState(question, source) === "failed";
  return (
    <div className={styles.qCard} data-state-card={failed ? "failed" : "noaio"}>
      <T role="heading" as="h3">
        {failed ? APPENDIX.failedTitle : APPENDIX.noOverviewTitle}
      </T>
      <T role="text">
        {failed ? APPENDIX.failedText(source) : APPENDIX.noOverviewText}
      </T>
      {failed ? (
        <a
          className={styles.qHelp}
          href={helpHref(ctx.two, question)}
          data-help-link
        >
          <T role="label" as="span" className={styles.accent}>
            {APPENDIX.help}
          </T>
        </a>
      ) : null}
    </div>
  );
}

function SourceColumn({
  ctx,
  question,
  source,
  html,
  continued,
  measured = false,
}: {
  ctx: Context;
  question: TwoSourceQuestion;
  source: Source;
  html: string;
  continued: boolean;
  /** A column of a split question prints exactly what was measured into
   * it: the end of one source, a card, the start of the next. */
  measured?: boolean;
}) {
  return (
    <div className={styles.qColumn} data-source-column={source}>
      <SourceHead
        ctx={ctx}
        question={question}
        source={source}
        continued={continued}
      />
      <div className={styles.qBox} data-q-box>
        {measured || answered(question, source) ? (
          <div
            className={styles.qFlow}
            data-type="text"
            data-answer-share={source}
            // The answer as AnswerMarkdown rendered it (allowed elements
            // only, no raw HTML), split between blocks (L-05).
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <StateCard ctx={ctx} question={question} source={source} />
        )}
      </div>
    </div>
  );
}

export function QuestionPage({
  page,
  ctx,
  part,
  probe = false,
}: {
  page: PdfPage;
  ctx: Context;
  part: QuestionPart | undefined;
  probe?: boolean;
}) {
  const { two } = ctx;
  const question = two.questions.find((q) => q.ordinal === page.question)!;
  const first = page.part.index === 1;
  const notes = first
    ? appendixNotes(
        two,
        question,
        ctx.data.observations,
        ctx.input.ownNames ?? [ctx.name],
      )
    : [];
  const day = sentDay(two);
  const body = (
    <div className={styles.q}>
      <aside className={styles.qLeft}>
        <T role="big-number" className={styles.qNumber}>
          {String(question.ordinal).padStart(2, "0")}
        </T>
        {!first ? (
          <T role="label" className={styles.accent}>
            {CONTINUED}
          </T>
        ) : null}
        <T role="label" className={styles.qLabel}>
          {APPENDIX.question}
        </T>
        <T role="heading" as="h1" className={styles.qQuestion}>
          {`“${question.question}”`}
        </T>
        <T role="small">{question.label_text}</T>
        <dl className={styles.qFacts}>
          <div>
            <T role="label" as="dt">
              {APPENDIX.topic}
            </T>
            <T role="small" as="dd">
              {question.topic ?? APPENDIX.noVolume}
            </T>
          </div>
          <div>
            <T role="label" as="dt">
              {APPENDIX.volume}
            </T>
            <T role="small" as="dd">
              {question.volume !== null
                ? APPENDIX.volumeValue(volumeText(question.volume))
                : APPENDIX.noVolume}
            </T>
          </div>
          {day ? (
            <div>
              <T role="label" as="dt">
                {APPENDIX.sent}
              </T>
              <T role="small" as="dd">
                {day}
              </T>
            </div>
          ) : null}
        </dl>
        {notes.length ? (
          <div className={styles.qNotes} data-notes>
            <T role="label" className={styles.accent}>
              {APPENDIX.notes}
            </T>
            <ul>
              {notes.map((note, i) => (
                <li key={i} data-note={note.kind}>
                  <T role="small" as="span">
                    {note.kind === "cited" || note.kind === "no_business"
                      ? APPENDIX.note[note.kind](note.source, ctx.name)
                      : note.kind === "noaio" || note.kind === "no_volume"
                        ? APPENDIX.note[note.kind]
                        : APPENDIX.note[note.kind](note.source)}
                  </T>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <ol className={styles.qProgress} aria-hidden="true">
          {two.questions.map((q) => (
            <li
              key={q.ordinal}
              className={cn(
                q.ordinal === question.ordinal && styles.qProgressOn,
              )}
            >
              <T role="page-number" as="span">
                {`P${q.ordinal}`}
              </T>
            </li>
          ))}
        </ol>
      </aside>
      <div className={styles.qRight}>
        {!part || part.layout === "both" ? (
          <div className={styles.qBoth}>
            {(["chatgpt", "google"] as const).map((source) => (
              <SourceColumn
                key={source}
                ctx={ctx}
                question={question}
                source={source}
                html={part?.layout === "both" ? part.html[source] : ""}
                continued={false}
              />
            ))}
          </div>
        ) : (
          <div className={styles.qBoth}>
            {part.columns.map((column, k) =>
              column ? (
                <SourceColumn
                  key={k}
                  ctx={ctx}
                  question={question}
                  source={column.source}
                  html={column.html}
                  continued={column.continued}
                  measured
                />
              ) : (
                <div key={k} />
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
  void probe;
  return (
    <Frame page={page} ctx={ctx} label={sectionPageLabel("05", ctx.name)}>
      {body}
    </Frame>
  );
}
