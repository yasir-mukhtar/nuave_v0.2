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

/** One printed part of a question. `both`: the two sources side by side,
 * whole. `single`: one source across the full width, one share of it. */
export type QuestionPart =
  | { layout: "both"; html: Record<Source, string> }
  | {
      layout: "single";
      source: Source;
      html: string;
      index: number;
      of: number;
    };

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
  /** Units of one list or table print inside one wrapper. */
  group?: {
    key: string;
    tag: "ul" | "ol" | "table";
    className: string;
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
function flowUnits(flow: HTMLElement): Unit[] {
  const raw: Omit<Unit, "height">[] = [];
  let key = 0;
  const visit = (el: Element) => {
    const list = el.matches("ul, ol") ? el : null;
    const table = el.matches("table") ? el : el.querySelector(":scope > table");
    if (list) {
      const group = {
        key: `g${key++}`,
        tag: list.tagName.toLowerCase() as "ul" | "ol",
        className: list.getAttribute("class") ?? "",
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
        key: `g${key++}`,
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
      html += `<${group.tag}${cls}${start}>${same.map((u) => u.html).join("")}</${group.tag}>`;
    }
  }
  return html;
}

/**
 * L-05: a flow cut into shares of at most `capacity` px. A paragraph longer
 * than a page is cut between sentences, measured in `scratch` (the flow's
 * own width and styles); a table's head is never left alone at a page end.
 */
function packFlow(
  units: readonly Unit[],
  capacity: number,
  scratch: HTMLElement,
): string[] {
  const shares: Unit[][] = [[]];
  let used = 0;
  const current = () => shares.at(-1)!;
  const newShare = () => {
    shares.push([]);
    used = 0;
  };
  units.forEach((unit, i) => {
    let height = unit.height;
    const group = unit.group;
    // A full-width source list is set two to a row (row by row): a page
    // breaks only between rows, so each row prints as it was measured. The
    // row's height is counted on its first item.
    if (
      group &&
      group.className.includes(styles.qSources!) &&
      scratch.matches(`.${styles.qFlowFull}`)
    ) {
      const first = ((group.start ?? 1) - 1) % 2 === 0;
      if (!first) {
        current().push(unit);
        return;
      }
      const partner = units[i + 1];
      height =
        partner?.group?.key === group.key
          ? unit.height + partner.height
          : unit.height;
      if (current().length && used + height > capacity) newShare();
      current().push(unit);
      used += height;
      return;
    }
    // A table continued on a new page repeats its head.
    const continuesTable =
      group?.tag === "table" &&
      !group.isHead &&
      !current().some((u) => u.group?.key === group.key);
    if (continuesTable) height += group.headHeight ?? 0;
    // A table's head, or the sources heading, stays with what follows it.
    if (group?.isHead || unit.el.matches("[data-sources-head]")) {
      const next = units[i + 1];
      if (current().length && used + height + (next?.height ?? 0) > capacity)
        newShare();
      current().push(unit);
      used += height;
      return;
    }
    if (used + height <= capacity || !current().length) {
      if (height <= capacity || unit.el.tagName !== "P") {
        current().push(unit);
        used += height;
        return;
      }
    } else if (height <= capacity || unit.el.tagName !== "P") {
      newShare();
      if (continuesTable) height = unit.height + (group?.headHeight ?? 0);
      current().push(unit);
      used += height;
      return;
    }
    // A paragraph longer than the room left: cut between sentences.
    const pieces = sentencePieces(unit.el.innerHTML);
    let taken: string[] = [];
    const measure = (parts: string[]) => {
      scratch.innerHTML = `<p>${parts.join(" ")}</p>`;
      const p = scratch.firstElementChild!;
      return p.getBoundingClientRect().height + marginBottom(p);
    };
    const flush = () => {
      if (!taken.length) return;
      const html = `<p>${taken.join(" ")}</p>`;
      const h = measure(taken);
      current().push({ el: unit.el, html, height: h });
      used += h;
      taken = [];
    };
    for (const piece of pieces) {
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
  return shares.filter((s) => s.length).map(shareHtml);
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
  width,
}: {
  ctx: Context;
  question: TwoSourceQuestion;
  source: Source;
  width: "half" | "full";
}) {
  const sources = sourcesOf(ctx, question, source);
  return (
    <div
      className={cn(styles.qFlow, width === "full" && styles.qFlowFull)}
      data-flow={`${question.ordinal}:${source}:${width}`}
      data-type="text"
    >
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
        <ol className={styles.qSources}>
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
    const box = (selector: string) =>
      el.querySelector<HTMLElement>(selector)?.clientHeight ?? 0;
    // The room an answer has on a printed page, read from probe pages that
    // use the printed layout.
    // Room kept spare: the last block's bottom margin, and on full-width
    // pages the rounding of a paragraph cut between sentences.
    const halfRoom = Math.max(0, box("[data-probe=half] [data-q-box]") - 12);
    const fullRoom = Math.max(0, box("[data-probe=full] [data-q-box]") - 24);
    const plan: AppendixPlan = new Map();
    for (const question of ctx.two.questions) {
      const flows = {} as Record<Source, { half?: Unit[]; full?: Unit[] }>;
      for (const source of ["chatgpt", "google"] as const) {
        const get = (w: string) => {
          const flow = el.querySelector<HTMLElement>(
            `[data-flow="${question.ordinal}:${source}:${w}"]`,
          );
          return flow ? flowUnits(flow) : undefined;
        };
        flows[source] = { half: get("half"), full: get("full") };
      }
      const fits = (["chatgpt", "google"] as const).every(
        (s) => !flows[s].half || flowHeight(flows[s].half!) <= halfRoom,
      );
      // jsdom and an unmeasured layout read 0: one page per question.
      if (fits || !halfRoom) {
        plan.set(question.ordinal, [
          {
            layout: "both",
            html: {
              chatgpt: shareHtml(flows.chatgpt.half ?? []),
              google: shareHtml(flows.google.half ?? []),
            },
          },
        ]);
        continue;
      }
      // L-05: too tall together, so each source gets its own pages.
      const parts: QuestionPart[] = [];
      for (const source of ["chatgpt", "google"] as const) {
        const units = flows[source].full;
        const scratch = el.querySelector<HTMLElement>(
          `[data-flow="${question.ordinal}:${source}:full"]`,
        );
        const shares =
          units && scratch
            ? packFlow(
                units,
                fullRoom,
                scratch.parentElement!.querySelector<HTMLElement>(
                  "[data-scratch]",
                )!,
              )
            : [""];
        shares.forEach((html, i) =>
          parts.push({
            layout: "single",
            source,
            html,
            index: i + 1,
            of: shares.length,
          }),
        );
      }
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
          <div data-probe="full">
            <QuestionPage
              ctx={ctx}
              page={probe}
              part={{
                layout: "single",
                source: "chatgpt",
                html: "",
                index: 1,
                of: 1,
              }}
              probe
            />
          </div>
        </>
      ) : null}
      {ctx.two.questions.flatMap((question) =>
        (["chatgpt", "google"] as const)
          .filter((source) => answered(question, source))
          .flatMap((source) =>
            (["half", "full"] as const).map((width) => (
              <div key={`${question.ordinal}${source}${width}`}>
                <Flow
                  ctx={ctx}
                  question={question}
                  source={source}
                  width={width}
                />
                {width === "full" ? (
                  <div
                    className={cn(styles.qFlow, styles.qFlowFull)}
                    data-scratch
                  />
                ) : null}
              </div>
            )),
          ),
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
  full,
  continued,
}: {
  ctx: Context;
  question: TwoSourceQuestion;
  source: Source;
  html: string;
  full: boolean;
  continued: boolean;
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
        {answered(question, source) ? (
          <div
            className={cn(styles.qFlow, full && styles.qFlowFull)}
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
                    {note.kind === "cited"
                      ? APPENDIX.note.cited(note.source, ctx.name)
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
                full={false}
                continued={false}
              />
            ))}
          </div>
        ) : (
          <SourceColumn
            ctx={ctx}
            question={question}
            source={part.source}
            html={part.html}
            full
            continued={part.index > 1}
          />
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
