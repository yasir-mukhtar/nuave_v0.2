"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { REPORT_FONTS } from "@/app/fonts";
import { NuaveLogo } from "@/components/product/journey/NuaveLogo";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import {
  followsPartA,
  type TwoSourceReport,
} from "@/lib/audit/two-source-report";
import {
  MENTION_LABEL,
  shownObservations,
  SOURCE_LABEL,
  initials,
  mentionState,
  ratingLine,
  sourceSentence,
  topicGapRows,
  verdictFromConclusion,
  type CompetitorRow,
  type MentionState,
  type Source,
} from "@/app/audit/report/report-v2-data";
import { answerMapColumns, type AnswerCell } from "@/lib/report-pdf/answer-map";
import { profileQuestionsNote } from "@/app/audit/report/TwoSourceSections";
import {
  ANSWER_MAP,
  BACK_COVER,
  CLOSING,
  COMPETITORS,
  CORRECTION_LINE,
  DECISION,
  FINDING,
  MOMENT,
  PLAYBOOK_TAG,
  READING_GUIDE,
  countsLineText,
  densityText,
  NOT_TESTED,
  PLAN,
  REAUDIT_ADVICE,
  START,
  STEP,
  SUMMARY,
  TOPICS,
  countOf,
  numbersDateLine,
  volumeText,
  confidentialLabel,
  CONTENTS,
  CONTINUED,
  COVER,
  DIVIDER,
  FRONT_LABEL,
  HOW_TO_READ,
  PAGE_NAME,
  REPORT_NAME,
  SECTION_QUESTIONS,
  SYNTHETIC_LABEL,
  sectionLabel,
  sectionPageLabel,
  sectionTitle,
  type SectionNumber,
} from "@/lib/report-pdf/fixed-text";
import {
  competitorBlocks,
  contentsRows,
  pdfInput,
  reportName,
  reportPdfPages,
  shownPriorities,
  type PageKind,
  type PdfPage,
} from "@/lib/report-pdf/page-list";
import type { TypeRole } from "@/lib/report-pdf/type-roles";
import type { PlaybookLines } from "@/lib/audit/report-playbook";
import {
  TWO_SOURCE_WRITING_LIMITS,
  paragraphs,
  words,
} from "@/lib/audit/two-source-writing";
import { cn } from "@/lib/utils";
import { familyName, pdfFontsReady } from "./font-ready";
import styles from "./designed.module.css";
import {
  AppendixIndexPage,
  AppendixMeasure,
  QuestionPage,
  expandAppendix,
  type AppendixPlan,
  type QuestionPart,
} from "./Appendix";
import {
  Frame,
  MarkIcon,
  T,
  dayMonthYear,
  legendStates,
  monthYear,
  type Context,
} from "./parts";

/**
 * Spec 024 Part 1: the designed 16:9 report PDF, the body `/r/print` shows
 * for a two-source report while the designed print is on (F-04, F-10). The
 * pages come only from the page list (F-05); every fixed string comes from
 * fixed-text.ts (G-05); counts and labels come from the web report's code
 * (G-03). The ready marker waits for the PDF fonts (F-08).
 */

const PDF_FAMILIES = REPORT_FONTS.map((font) =>
  familyName(font.style.fontFamily),
);
const FONT_VARIABLES = REPORT_FONTS.map((font) => font.variable).join(" ");

/* ------------------------------ Sampul ------------------------------ */

/** The cover diagram's box: `outer` is level 5 of the radar, `label` the
 * radius of the question numbers. */
const RING = {
  width: 600,
  height: 568,
  cx: 300,
  cy: 284,
  outer: 228,
  label: 260,
};

/** The question numbers around the ring, as HTML text placed over the
 * drawing, so each keeps its type role (F-02). */
function RingLabels({ two }: { two: TwoSourceReport }) {
  const n = two.questions.length || 1;
  return (
    <div
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      aria-hidden="true"
    >
      {two.questions.map((q, i) => {
        const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
        const x = RING.cx + RING.label * Math.cos(angle);
        const y = RING.cy + RING.label * Math.sin(angle);
        return (
          <span
            key={q.prompt_id}
            style={{
              position: "absolute",
              left: x,
              top: y,
              transform: "translate(-50%, -50%)",
            }}
          >
            <T role="label" as="span">
              {String(q.ordinal).padStart(2, "0")}
            </T>
          </span>
        );
      })}
    </div>
  );
}

/* The cover diagram (founder, 2026-11-08): a decagon, one corner per
 * question, on a 0 to 5 scale. Not named sits below no AI Overview: a
 * missing AI Overview is Google's choice, while an answer that leaves the
 * business out is a result. */
const RADAR_LEVEL: Record<MentionState, number> = {
  failed: 0,
  none: 1,
  listed: 1,
  noaio: 2,
  cited: 3,
  mentioned: 4,
  recommended: 5,
};
const RADAR_ORDER: MentionState[] = [
  "recommended",
  "mentioned",
  "cited",
  "noaio",
  "none",
  "failed",
];

function radarPoint(i: number, n: number, level: number) {
  const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
  const r = (RING.outer * level) / 5;
  return { x: RING.cx + r * Math.cos(angle), y: RING.cy + r * Math.sin(angle) };
}

function CoverRadar({ two }: { two: TwoSourceReport }) {
  const n = two.questions.length || 1;
  const poly = (level: (i: number) => number) =>
    two.questions
      .map((_, i) => {
        const p = radarPoint(i, n, level(i));
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");
  const levelOf = (source: Source) => (i: number) =>
    RADAR_LEVEL[mentionState(two.questions[i]!, source)];
  const series = [
    { source: "google" as const, color: "var(--pdf-dark-ink)", fill: 0.1 },
    { source: "chatgpt" as const, color: "var(--pdf-dark-accent)", fill: 0.28 },
  ];
  return (
    <svg
      className={styles.ring}
      viewBox={`0 0 ${RING.width} ${RING.height}`}
      aria-hidden="true"
      data-cover-ring
    >
      {[1, 2, 3, 4, 5].map((k) => (
        <polygon
          key={k}
          points={poly(() => k)}
          fill="none"
          stroke="var(--pdf-dark-line)"
          strokeWidth={k === 5 ? 1.25 : 1}
        />
      ))}
      {two.questions.map((q, i) => {
        const p = radarPoint(i, n, 5);
        return (
          <line
            key={q.prompt_id}
            x1={RING.cx}
            y1={RING.cy}
            x2={p.x}
            y2={p.y}
            stroke="var(--pdf-dark-line)"
          />
        );
      })}
      {series.map(({ source, color, fill }) => (
        <g key={source} data-radar={source}>
          <polygon
            points={poly(levelOf(source))}
            fill={color}
            fillOpacity={fill}
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {two.questions.map((q, i) => {
            const p = radarPoint(i, n, levelOf(source)(i));
            return (
              <circle key={q.prompt_id} cx={p.x} cy={p.y} r={4} fill={color} />
            );
          })}
        </g>
      ))}
    </svg>
  );
}

/** The scale numbers, along the line between questions 1 and 2. */
function RadarScale() {
  const angle = -Math.PI / 2 + Math.PI / 10;
  return (
    <div
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      aria-hidden="true"
    >
      {[0, 1, 2, 3, 4, 5].map((k) => {
        const r = (RING.outer * k) / 5;
        return (
          <span
            key={k}
            style={{
              position: "absolute",
              left: RING.cx + r * Math.cos(angle) + 6,
              top: RING.cy + r * Math.sin(angle),
              transform: "translate(0, -50%)",
            }}
          >
            <T role="label" as="span">
              {k}
            </T>
          </span>
        );
      })}
    </div>
  );
}

function CoverPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, name, data } = ctx;
  const date = checkedDay(two);
  return (
    <Frame page={page} ctx={ctx} footer={<div aria-hidden="true" />}>
      <div className={styles.cover}>
        <div className={styles.coverLeft}>
          <div className={styles.coverTitle}>
            <T role="label" className={styles.accent}>
              {COVER.eyebrow}
            </T>
            <T role="display" as="h1">
              {COVER.title(two.subject)}
            </T>
            <T role="title" as="p" className={styles.coverName}>
              {name}
            </T>
            {data.synthetic ? (
              <T role="small" className={styles.synthetic}>
                {SYNTHETIC_LABEL}
              </T>
            ) : null}
            {/* Spec 026 C-03: a corrected report's one line, after the
                synthetic block when both show. */}
            {data.correction ? (
              <T role="small" className={styles.correction}>
                {CORRECTION_LINE(
                  dayMonthYear.format(new Date(data.correction.correctedAt)),
                  data.correction.explanation,
                )}
              </T>
            ) : null}
          </div>
          <div className={styles.coverBottom}>
            <dl className={styles.coverMeta}>
              {date ? (
                <div>
                  <T role="label" as="dt">
                    {COVER.checked}
                  </T>
                  <T role="text" as="dd">
                    {date}
                  </T>
                </div>
              ) : null}
              <div>
                <T role="label" as="dt">
                  {COVER.sources}
                </T>
                <T role="text" as="dd">
                  {COVER.sourcesValue}
                </T>
              </div>
              <div>
                <T role="label" as="dt">
                  {COVER.place}
                </T>
                <T role="text" as="dd">
                  {two.places.google.name}
                </T>
              </div>
            </dl>
            <T role="label" className={styles.coverConfidential}>
              {confidentialLabel(name)}
            </T>
          </div>
        </div>
        <div className={styles.coverRight}>
          <div
            style={{
              position: "relative",
              width: RING.width,
              height: RING.height,
            }}
          >
            <CoverRadar two={two} />
            <RingLabels two={two} />
            <RadarScale />
          </div>
          <T role="small" className={styles.ringNote}>
            {COVER.ringNote(two.subject)}
          </T>
          <ul className={styles.legendRow}>
            <li style={{ color: "var(--pdf-dark-accent)" }}>
              <span className={styles.swatch} aria-hidden="true" />
              <T role="small" as="span">
                {COVER.ringChatgpt}
              </T>
            </li>
            <li style={{ color: "var(--pdf-dark-ink)" }}>
              <span className={styles.swatch} aria-hidden="true" />
              <T role="small" as="span">
                {COVER.ringGoogle}
              </T>
            </li>
          </ul>
          <ul className={styles.legendRow} data-legend>
            {RADAR_ORDER.map((state) => (
              <li key={state}>
                <T role="label" as="span" className={styles.accent}>
                  {RADAR_LEVEL[state]}
                </T>
                <T role="small" as="span">
                  {MENTION_LABEL[state]}
                </T>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Frame>
  );
}

/* ---------------------------- Daftar isi ---------------------------- */

function pageName(kind: PageKind): string {
  if (kind === "lampiran_a0" || kind === "lampiran_soal")
    return PAGE_NAME.lampiran;
  if (kind === "divider") return "";
  return PAGE_NAME[kind];
}

function ContentsPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const rows = contentsRows(ctx.pages);
  return (
    <Frame page={page} ctx={ctx} label={FRONT_LABEL.daftar_isi}>
      <div className={styles.contents}>
        <div>
          <T role="label" className={styles.accent}>
            {CONTENTS.eyebrow}
          </T>
          <T role="title" as="h1">
            {CONTENTS.lead}
          </T>
        </div>
        <div>
          <T role="heading" as="h2" className={styles.headingLg}>
            {CONTENTS.heading}
          </T>
          <ol className={styles.rows} data-contents>
            {rows.map((row) => {
              const title = row.section
                ? sectionTitle(row.section, ctx.name)
                : pageName(row.kind);
              return (
                <li
                  key={`${row.section ?? row.kind}`}
                  className={styles.row}
                  data-contents-row={row.section ?? row.kind}
                  data-target={row.page}
                >
                  {row.section ? (
                    <T role="label" as="span" className={styles.accent}>
                      {row.section}
                    </T>
                  ) : (
                    <span className={styles.rowMark} aria-hidden="true" />
                  )}
                  <T role="heading" as="span" className={styles.headingSm}>
                    {title}
                  </T>
                  <T role="label" as="span" className={styles.rowPage}>
                    {String(row.page).padStart(2, "0")}
                  </T>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </Frame>
  );
}

/* ----------------------- Cara membaca laporan ----------------------- */

function checkedDay(two: TwoSourceReport): string | null {
  const at = two.checked_to ?? two.checked_from;
  return at ? dayMonthYear.format(new Date(at)) : null;
}

function HowToReadPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two } = ctx;
  const { chatgpt, google } = two.counts;
  // Spec 025 A-12: the reading guide's lines, merged with Part 1's method
  // and denominator lines so each limit is said once (rule 14).
  const from = two.checked_from
    ? dayMonthYear.format(new Date(two.checked_from))
    : null;
  const to = two.checked_to
    ? dayMonthYear.format(new Date(two.checked_to))
    : null;
  const when =
    from && to && from !== to ? READING_GUIDE.between(from, to) : (to ?? from);
  type Line = { label?: string; text: string };
  const columns: { title: string; texts: Line[] }[] = [
    {
      title: HOW_TO_READ.questionsTitle,
      texts: [
        {
          text: two.search_data_available
            ? HOW_TO_READ.fromSearchData
            : profileQuestionsNote(two.subject),
        },
        { label: READING_GUIDE.askedLabel, text: READING_GUIDE.asked },
        ...(when
          ? [
              {
                label: READING_GUIDE.whereLabel,
                text: READING_GUIDE.where(
                  two.places.google.name,
                  two.places.chatgpt.name,
                  when,
                ),
              },
            ]
          : []),
        {
          text: [
            HOW_TO_READ.chatgptBase(chatgpt.completed),
            HOW_TO_READ.googleBase(google.summaries, google.completed),
            HOW_TO_READ.failed(chatgpt.failed, google.failed),
          ]
            .filter(Boolean)
            .join(" "),
        },
      ],
    },
    {
      title: HOW_TO_READ.termsTitle,
      // Spec 027 B-10, Q-2: no internal terms. Q-2's new "Masuk daftar
      // sumber" line (READING_GUIDE.listed) is not printed: with it, Cara
      // membaca runs 33 px into its footer (the print check), and the page
      // may not be redesigned here. The legend below still names the state.
      texts: [
        { label: READING_GUIDE.namedLabel, text: READING_GUIDE.named },
        {
          label: READING_GUIDE.citedLabel,
          text: followsPartA(two)
            ? READING_GUIDE.cited(two.subject)
            : READING_GUIDE.citedBeforePartA,
        },
        {
          label: READING_GUIDE.recommendedLabel,
          text: READING_GUIDE.recommended(two.subject),
        },
        {
          label: READING_GUIDE.recordedLabel(two.subject),
          text: READING_GUIDE.recorded,
        },
      ],
    },
    {
      title: HOW_TO_READ.limitsTitle,
      texts: [{ text: READING_GUIDE.limits }],
    },
  ];
  return (
    <Frame page={page} ctx={ctx} label={FRONT_LABEL.cara_membaca}>
      <T role="title" as="h1">
        {HOW_TO_READ.title}
      </T>
      <div className={styles.columns}>
        {columns.map((column, i) => (
          <div key={column.title} className={styles.column}>
            <T role="label" className={styles.accent}>
              {String(i + 1).padStart(2, "0")}
            </T>
            <T role="heading" as="h2">
              {column.title}
            </T>
            {column.texts.map((line) =>
              line.label ? (
                <div key={line.label} className={styles.guideLine}>
                  <T role="label">{line.label}</T>
                  <T role="text">{line.text}</T>
                </div>
              ) : (
                <T key={line.text} role="text">
                  {line.text}
                </T>
              ),
            )}
          </div>
        ))}
      </div>
      <div className={styles.legendBlock}>
        <T role="label">{HOW_TO_READ.legend}</T>
        <ul className={styles.legendList} data-legend>
          {legendStates(two).map((state) => (
            <li key={state}>
              <MarkIcon
                state={state}
                color="var(--pdf-light-accent)"
                ink="var(--pdf-light-bg)"
              />
              <T role="text" as="span">
                {MENTION_LABEL[state]}
              </T>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
}

/* ----------------------------- Divider ----------------------------- */

function DividerPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const section = page.section as SectionNumber;
  const inSection = ctx.pages.filter(
    (p) => p.section === section && p.kind !== "divider",
  );
  const kinds = new Set<string>(inSection.map((p) => p.kind));
  if (inSection.some((p) => p.kind === "penutup" && (p.plan?.length ?? 0) > 0))
    kinds.add("penutup_plan");
  const questions = SECTION_QUESTIONS[section].filter((q) =>
    q.answeredBy.some((kind) => kinds.has(kind)),
  );
  return (
    <Frame page={page} ctx={ctx} label={sectionLabel(section)}>
      <div className={styles.divider}>
        <div className={styles.dividerLeft}>
          <T role="section-number">{section}</T>
          <T role="section-title" as="h1">
            {sectionTitle(section, ctx.name)}
          </T>
        </div>
        <div className={styles.dividerRight}>
          {questions.length ? (
            <>
              <T role="label">{DIVIDER.questionsLabel}</T>
              <ol className={styles.questions}>
                {questions.map((q, i) => (
                  <li key={i}>
                    <T role="label" as="span" className={styles.accent}>
                      {String(i + 1).padStart(2, "0")}
                    </T>
                    <T role="heading" as="span">
                      {q.text(ctx.two.subject, ctx.name)}
                    </T>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </div>
      </div>
    </Frame>
  );
}

/* ----------------------------- Penutup ----------------------------- */

function ClosingPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const continued = page.part.index > 1;
  return (
    <Frame page={page} ctx={ctx} label={sectionPageLabel("04", ctx.name)}>
      <div className={styles.closing}>
        <T role="label" className={styles.accent}>
          {continued ? `${CLOSING.eyebrow} · ${CONTINUED}` : CLOSING.eyebrow}
        </T>
        {page.conclusion ? (
          <T role="statement" className={styles.statementLg}>
            {page.conclusion}
          </T>
        ) : null}
        {page.plan?.length ? (
          <ol className={styles.plan} data-plan>
            {page.plan.map((step) => (
              <li key={step.step} style={{ gridColumn: step.step + 1 }}>
                <T role="label" className={styles.accent}>
                  {step.weeks}
                </T>
                <T role="heading" as="h2">
                  {continued ? `${step.title} (${CONTINUED})` : step.title}
                </T>
                <T role="text">{step.text}</T>
                {step.decision ? (
                  <div
                    className={styles.decision}
                    data-decision={step.step + 1}
                  >
                    <T role="label">{DECISION}</T>
                    <T role="text" className={styles.ink}>
                      {step.decision}
                    </T>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </Frame>
  );
}

/* ------------------------- Part 2 helpers ------------------------- */

/** A page's eyebrow, with "lanjutan" on a continued page. */
function eyebrow(text: string, page: PdfPage): string {
  return page.part.index > 1 ? `${text} · ${CONTINUED}` : text;
}

/** A count "X dari Y" that the count check reads (AC-G3): `of` names the
 * denominator (one source's own, or the questions a finding cites). */
function Count({
  count,
  of,
  base,
  role = "text",
  className,
}: {
  count: number;
  of: number;
  base: "chatgpt" | "google_m" | "google_z" | "questions";
  role?: TypeRole;
  className?: string;
}) {
  // A count reads as text, never as an uppercase label.
  return (
    <span data-count={base} data-of={of}>
      <T role={role} as="span" className={className}>
        {countOf(count, of)}
      </T>
    </span>
  );
}

/** The section label of a page inside a section. */
function inSection(page: PdfPage, name: string): string {
  return sectionPageLabel(page.section as SectionNumber, name);
}

/* ----------------------------- Ringkasan ----------------------------- */

function SummaryCard({
  two,
  source,
}: {
  two: TwoSourceReport;
  source: Source;
}) {
  const { chatgpt, google } = two.counts;
  const [count, of] =
    source === "chatgpt"
      ? [chatgpt.named, chatgpt.completed]
      : [google.named, google.summaries];
  return (
    <div className={styles.card} data-source-card={source}>
      <T role="heading" as="h2" className={styles.cardSource}>
        {SOURCE_LABEL[source]}
      </T>
      {of > 0 ? (
        <p
          className={styles.cardNumber}
          data-count={source === "chatgpt" ? "chatgpt" : "google_z"}
          data-of={of}
        >
          <T role="big-number" as="span">
            {count}
          </T>{" "}
          <T role="lede" as="span" className={styles.cardOf}>
            {`dari ${of} ${SUMMARY.unit[source]}`}
          </T>
        </p>
      ) : null}
      <T role="text" className={styles.cardSentence}>
        {sourceSentence(two, source)}
      </T>
      <ol className={styles.dots}>
        {two.questions.map((q) => (
          <li key={q.prompt_id} data-mention={mentionState(q, source)}>
            <MarkIcon
              state={mentionState(q, source)}
              color="var(--pdf-light-accent)"
              ink="var(--pdf-light-bg)"
              size={22}
            />
            <T role="small" as="span">
              {q.ordinal}
            </T>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SummaryPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, data } = ctx;
  const report = data.report;
  const verdict =
    report.two_source_writing?.verdict ||
    verdictFromConclusion(report.conclusion);
  const first = report.two_source_writing?.plan[0];
  return (
    <Frame page={page} ctx={ctx} label={FRONT_LABEL.ringkasan}>
      <div className={styles.summary}>
        <div className={styles.summaryLeft}>
          <T role="label" className={styles.accent}>
            {SUMMARY.eyebrow}
          </T>
          <T role="title" as="h1" className={styles.verdict}>
            {verdict}
          </T>
          {first ? (
            <div className={styles.firstStep} data-first-step>
              <T role="label">{SUMMARY.firstStep}</T>
              <T role="heading" as="h2" className={styles.headingSm}>
                {`${first.title}, ${first.weeks}.`}
              </T>
              <T role="text">{first.text}</T>
            </div>
          ) : null}
          <div className={styles.summaryLegend}>
            <T role="label">{SUMMARY.legend}</T>
            <ul className={styles.legendGrid} data-legend>
              {legendStates(two).map((state) => (
                <li key={state}>
                  <MarkIcon
                    state={state}
                    color="var(--pdf-light-accent)"
                    ink="var(--pdf-light-bg)"
                    size={16}
                  />
                  <T role="small" as="span">
                    {MENTION_LABEL[state]}
                  </T>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className={styles.summaryRight}>
          <SummaryCard two={two} source="chatgpt" />
          <SummaryCard two={two} source="google" />
        </div>
      </div>
    </Frame>
  );
}

/* ---------------------- Saat calon pasien bertanya ---------------------- */

/** A writer headline over its 25-word budget (Spec 025 A-04, A-08) is set
 * in the statement size, so a 1.5 times text still fits its page (Spec 024
 * Q-3 option (a)). */
function longHeadline(text: string): boolean {
  return words(text) > TWO_SOURCE_WRITING_LIMITS.momentCaption;
}

/** Spec 025 A-02 to A-06: one real answer, the businesses it names, the
 * business's own line, what it means, and each source's counts. */
function MomentPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, input } = ctx;
  const v3 = input.v3!;
  const moment = v3.moment!;
  const subject = two.subject;
  const question = two.questions.find((q) => q.ordinal === moment.ordinal);
  const appendixPage = ctx.pages.find(
    (p) => p.kind === "lampiran_soal" && p.question === moment.ordinal,
  )?.number;
  const caption =
    moment.caption.kind === "writer"
      ? moment.caption.text
      : MOMENT.fallback(moment.caption.named, subject);
  const counts = (["chatgpt", "google"] as const).flatMap((source) =>
    v3.counts[source] ? [v3.counts[source]!] : [],
  );
  const density = (["chatgpt", "google"] as const).flatMap((source) =>
    v3.density[source] ? [v3.density[source]!] : [],
  );
  const clinic = moment.clinic;
  return (
    <Frame page={page} ctx={ctx} label={FRONT_LABEL.saat_bertanya}>
      <div className={styles.moment} data-moment={moment.source}>
        <div className={styles.momentLeft}>
          <T role="label" className={styles.accent}>
            {MOMENT.eyebrow(subject)}
          </T>
          <T
            role={longHeadline(caption) ? "statement" : "title"}
            as="h1"
            className={styles.verdict}
            data-caption
          >
            {caption}
          </T>
          {counts.length ? (
            <div className={styles.momentCounts} data-counts>
              <T role="label">{MOMENT.countsTitle}</T>
              {counts.map((line) => (
                <div
                  key={line.source}
                  className={styles.momentCount}
                  data-counts-line={line.source}
                >
                  <T role="text" className={styles.ink}>
                    {countsLineText(line, subject)}
                  </T>
                  <span className={styles.momentBars}>
                    <Bar count={line.leaderAnswers} of={line.denominator} />
                    <Bar count={line.clinicAnswers} of={line.denominator} own />
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {density.length ? (
            <div className={styles.momentWhy} data-density>
              <T role="heading" as="h2" className={styles.headingSm}>
                {MOMENT.whyTitle}
              </T>
              {density.map((item) => (
                <T key={item.source} role="text">
                  {densityText(item, subject)}
                </T>
              ))}
            </div>
          ) : null}
        </div>
        <div className={styles.momentCard} data-moment-card>
          <div className={styles.momentHead}>
            <T role="label" as="span">
              {MOMENT.evidence(moment.source, moment.ordinal)}
            </T>
            {question?.volume !== null && question?.volume !== undefined ? (
              <T role="label" as="span">
                {MOMENT.volume(question.volume)}
              </T>
            ) : null}
          </div>
          <T role="heading" as="p" className={styles.momentQuestion}>
            {moment.question}
          </T>
          {moment.others.length ? (
            <ol className={styles.momentOthers} data-moment-others>
              {moment.others.map((name, i) => (
                <li key={name}>
                  <T role="label" as="span">
                    {i + 1}
                  </T>
                  <T role="heading" as="span" className={styles.headingSm}>
                    {name}
                  </T>
                </li>
              ))}
            </ol>
          ) : (
            <T role="text">{MOMENT.none}</T>
          )}
          {moment.more === "cap" || moment.more > 0 ? (
            <T role="small" className={styles.momentMore}>
              {moment.more === "cap"
                ? MOMENT.moreCapped
                : MOMENT.more(moment.more)}
            </T>
          ) : null}
          <div
            className={cn(
              styles.momentClinic,
              clinic.kind === "not_named" && styles.momentClinicMissing,
            )}
            data-moment-clinic={clinic.kind}
          >
            {clinic.kind === "not_named" ? (
              <>
                <T role="heading" as="p" className={styles.accentText}>
                  {MOMENT.notNamed(subject)}
                </T>
                {clinic.siteCited ? (
                  <T role="small">{MOMENT.siteCited}</T>
                ) : null}
              </>
            ) : clinic.kind === "sentence" ? (
              <>
                <T role="label">{MOMENT.namedSentence(subject)}</T>
                <T role="text" className={styles.ink}>
                  {`“${clinic.text}”`}
                </T>
              </>
            ) : (
              <T role="text" className={styles.ink}>
                {clinic.kind === "card"
                  ? MOMENT.card(subject)
                  : MOMENT.named(subject)}
              </T>
            )}
          </div>
          <T
            role="small"
            className={styles.momentFull}
            data-target={appendixPage}
          >
            {appendixPage
              ? `${MOMENT.fullAnswer(moment.ordinal)} · ${String(appendixPage).padStart(2, "0")}`
              : MOMENT.fullAnswer(moment.ordinal)}
          </T>
        </div>
      </div>
    </Frame>
  );
}

/* ---------------------------- Peta jawaban ---------------------------- */

function Square({ cell, own }: { cell: AnswerCell; own?: boolean }) {
  return (
    <span
      className={cn(
        styles.square,
        cell === "named" && (own ? styles.squareOwn : styles.squareOn),
        cell === "none" && styles.squareNone,
      )}
      data-cell={cell}
      aria-hidden="true"
    />
  );
}

function AnswerMapPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, data, input } = ctx;
  const columns = answerMapColumns(
    two,
    data.observations,
    input.ownNames ?? [ctx.name],
  );
  const volumes = two.questions.some((q) => q.volume !== null);
  const max = Math.max(1, ...two.questions.map((q) => q.volume ?? 0));
  return (
    <Frame page={page} ctx={ctx} label={FRONT_LABEL.peta_jawaban}>
      <T role="title" as="h1" className={styles.pageTitle}>
        {ANSWER_MAP.title}
      </T>
      <table
        className={cn(styles.map, !volumes && styles.mapNoVolume)}
        data-answer-map
      >
        <thead>
          <tr>
            <th className={styles.mapOrdinal} />
            <th>
              <T role="label" as="span">
                {ANSWER_MAP.question}
              </T>
            </th>
            {volumes ? (
              <th>
                <T role="label" as="span">
                  {ANSWER_MAP.volume}
                </T>
              </th>
            ) : null}
            <th className={styles.mapMark}>
              <T role="label" as="span">
                {ANSWER_MAP.chatgpt}
              </T>
            </th>
            <th className={styles.mapMark}>
              <T role="label" as="span">
                {ANSWER_MAP.google}
              </T>
            </th>
            {columns.map((column) => (
              <th key={column.name} className={styles.mapOther}>
                <T role="small" as="span" className={styles.mapOtherName}>
                  {column.name}
                </T>
                <span className={styles.mapLetters}>
                  <T role="label" as="span">
                    {ANSWER_MAP.chatgptShort}
                  </T>
                  <T role="label" as="span">
                    {ANSWER_MAP.googleShort}
                  </T>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {two.questions.map((q) => (
            <tr key={q.prompt_id} data-map-row={q.ordinal}>
              <td className={styles.mapOrdinal}>
                <T role="label" as="span">
                  {`P${q.ordinal}`}
                </T>
              </td>
              <td>
                <T
                  role={q.topic ? "text" : "small"}
                  as="span"
                  className={styles.mapTopic}
                >
                  {q.topic ?? q.question}
                </T>
              </td>
              {volumes ? (
                <td>
                  {q.volume !== null ? (
                    <span className={styles.mapVolume}>
                      <span
                        className={styles.bar}
                        style={{
                          width: `${Math.max(4, (q.volume / max) * 120)}px`,
                        }}
                        aria-hidden="true"
                      />
                      <T role="small" as="span">
                        {volumeText(q.volume)}
                      </T>
                    </span>
                  ) : null}
                </td>
              ) : null}
              {(["chatgpt", "google"] as const).map((source) => (
                <td
                  key={source}
                  className={styles.mapMark}
                  data-mention={mentionState(q, source)}
                >
                  <MarkIcon
                    state={mentionState(q, source)}
                    color="var(--pdf-light-accent)"
                    ink="var(--pdf-light-bg)"
                    size={18}
                  />
                </td>
              ))}
              {columns.map((column) => {
                const cells = column.cells.get(q.ordinal)!;
                return (
                  <td key={column.name} className={styles.mapOther}>
                    <span className={styles.mapLetters}>
                      <Square cell={cells.chatgpt} />
                      <Square cell={cells.google} />
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.mapFoot}>
        <ul className={styles.legendRowLight} data-legend>
          {legendStates(two).map((state) => (
            <li key={state}>
              <MarkIcon
                state={state}
                color="var(--pdf-light-accent)"
                ink="var(--pdf-light-bg)"
                size={14}
              />
              <T role="small" as="span">
                {MENTION_LABEL[state]}
              </T>
            </li>
          ))}
        </ul>
        {columns.length ? (
          <T role="small">{ANSWER_MAP.note(two.subject)}</T>
        ) : null}
      </div>
    </Frame>
  );
}

/* ------------------------------ Temuan ------------------------------ */

function QuestionChips({ ordinals }: { ordinals: readonly number[] }) {
  return (
    <ul className={styles.chips} data-chips>
      {ordinals.map((n) => (
        <li key={n} className={styles.chip} data-chip={n}>
          <T role="label" as="span" className={styles.accent}>
            {FINDING.chip(n)}
          </T>
        </li>
      ))}
    </ul>
  );
}

function ordinalsOf(two: TwoSourceReport, ids: readonly string[]): number[] {
  return ids
    .map((id) => two.questions.find((q) => q.prompt_id === id)?.ordinal)
    .filter((n): n is number => n !== undefined)
    .sort((a, b) => a - b);
}

/** At least one (possibly empty) paragraph, as the page always had. */
function orOne(parts: string[]): string[] {
  return parts.length ? parts : [""];
}

function FindingPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, data, pages } = ctx;
  const findings = data.report.key_findings;
  const total = findings.length + (two.google_finding ? 1 : 0);
  const index = page.googleFinding ? findings.length : page.item!;
  const finding = page.googleFinding ? null : findings[index]!;
  const first = page.part.index === 1;
  const last = page.part.index === page.part.of;
  const headline = finding?.headline;
  const temuan = pages.filter((p) => p.kind === "temuan" && p.part.index === 1);
  return (
    <Frame page={page} ctx={ctx} label={inSection(page, ctx.name)}>
      <div
        className={styles.finding}
        data-finding={page.googleFinding ? "google" : index + 1}
      >
        <T role="label" className={styles.accent}>
          {eyebrow(
            finding
              ? FINDING.eyebrow(index + 1, total)
              : `${FINDING.eyebrow(index + 1, total)} · ${FINDING.google}`,
            page,
          )}
        </T>
        {/* S-03: google_finding's page has its one code-built sentence and
            no title, number or chips. */}
        {finding ? (
          <T role="title" as="h1" className={styles.findingTitle}>
            {finding.title}
          </T>
        ) : null}
        <div
          className={cn(
            styles.findingBody,
            !(first && headline) && styles.findingBodyText,
          )}
        >
          <div className={styles.findingLeft}>
            {first && headline ? (
              <div data-finding-stat>
                <T role="big-number" className={styles.findingNumber}>
                  {headline.number}
                </T>
                <T role="lede" className={styles.findingCaption}>
                  {headline.caption}
                </T>
              </div>
            ) : null}
          </div>
          <div className={styles.findingRight}>
            {/* Spec 027 B-04: a finding's paragraphs, as paragraphs. */}
            {(finding
              ? orOne(paragraphs(page.text ?? ""))
              : [page.text ?? ""]
            ).map((text, i) => (
              <T
                key={i}
                role={finding ? "lede" : "statement"}
                className={styles.findingText}
                data-paragraph={i + 1}
              >
                {text}
              </T>
            ))}
            {finding && last && finding.evidence_prompt_ids.length ? (
              <div className={styles.related}>
                <T role="label">{FINDING.related}</T>
                <QuestionChips
                  ordinals={ordinalsOf(two, finding.evidence_prompt_ids)}
                />
              </div>
            ) : null}
          </div>
        </div>
        <ol className={styles.progress} aria-hidden="true">
          {temuan.map((p, i) => (
            <li
              key={p.number}
              className={cn(i === index && styles.progressOn)}
            />
          ))}
        </ol>
      </div>
    </Frame>
  );
}

/* ------------------------------ Pesaing ------------------------------ */

function Bar({ count, of, own }: { count: number; of: number; own?: boolean }) {
  return (
    <span className={styles.barTrack} aria-hidden="true">
      <span
        className={cn(styles.barFill, own && styles.barOwn)}
        style={{ width: of > 0 ? `${(count / of) * 100}%` : 0 }}
      />
    </span>
  );
}

function CompetitorCounts({
  row,
  two,
}: {
  row: CompetitorRow;
  two: TwoSourceReport;
}) {
  const n = two.counts.chatgpt.completed;
  const z = two.counts.google.summaries;
  const lines = [
    {
      source: "chatgpt" as const,
      count: row.chatgpt,
      of: n,
      base: "chatgpt" as const,
    },
    {
      source: "google" as const,
      count: row.google,
      of: z,
      base: "google_z" as const,
    },
  ];
  return (
    <div className={styles.compCounts}>
      {lines.map((line) => (
        <div
          key={line.source}
          className={styles.compCount}
          data-source={line.source}
        >
          <T role="small" as="span">
            {line.source === "chatgpt" ? ANSWER_MAP.chatgpt : ANSWER_MAP.google}
          </T>
          {line.of > 0 ? (
            <Bar count={line.count} of={line.of} own={Boolean(row.own)} />
          ) : (
            <span />
          )}
          <Count
            count={line.count}
            of={line.of}
            base={line.base}
            className={styles.compNumber}
          />
        </div>
      ))}
      {row.own && n > 0 ? (
        <span className={styles.compOwnNote} data-count="chatgpt" data-of={n}>
          <T role="small" as="span">
            {COMPETITORS.recommended(row.own.recommended, n)}
          </T>
        </span>
      ) : null}
    </div>
  );
}

function Takeaways({
  items,
  wide,
}: {
  items: readonly { title: string; text: string }[];
  wide: boolean;
}) {
  return (
    <ul
      className={cn(styles.takeaways, wide && styles.takeawaysWide)}
      data-takeaways
    >
      {items.map((item, i) => (
        <li key={i} className={styles.takeaway}>
          <T role="text" as="h3" className={styles.takeawayTitle}>
            {item.title}
          </T>
          <T role="small" className={styles.takeawayText}>
            {item.text}
          </T>
        </li>
      ))}
    </ul>
  );
}

function CompetitorsPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, input } = ctx;
  const { view, reasonOf, takeaways } = competitorBlocks(input);
  const share = page.competitors ?? {
    rows: [],
    rarer: false,
    takeaways: false,
  };
  const rows = share.rows.map((i) => view.shown[i]!);
  const left = rows.length > 0 || share.rarer;
  const showTakeaways = share.takeaways && takeaways.length > 0;
  // Spec 025 A-08: the writer's intro states the page's conclusion; the
  // code headline stays the fallback (Spec 024 S-08) and becomes the
  // eyebrow when the intro shows.
  const intro =
    page.part.index === 1 ? (input.v3?.intros.competitors ?? null) : null;
  const head = (
    <>
      {page.part.index > 1 ? (
        <T role="label" className={styles.accent}>
          {eyebrow(PAGE_NAME.pesaing, page)}
        </T>
      ) : null}
      {intro ? (
        <>
          <T role="label" className={styles.accent}>
            {COMPETITORS.title(two.subject)}
          </T>
          <T
            role={longHeadline(intro) ? "statement" : "title"}
            as="h1"
            className={styles.pageTitle}
            data-intro="competitors"
          >
            {intro}
          </T>
        </>
      ) : (
        <T role="title" as="h1" className={styles.pageTitle}>
          {COMPETITORS.title(two.subject)}
        </T>
      )}
    </>
  );
  return (
    <Frame page={page} ctx={ctx} label={inSection(page, ctx.name)}>
      {!left ? (
        <>
          {head}
          {showTakeaways ? <Takeaways items={takeaways} wide /> : null}
        </>
      ) : (
        <div className={cn(styles.comp, showTakeaways && styles.compWithSide)}>
          <div className={styles.compMain}>
            {head}
            {rows.length ? (
              <div className={styles.compTable} data-competitors>
                <div className={styles.compHead}>
                  <T role="label" as="span">
                    {COMPETITORS.name(two.subject)}
                  </T>
                  <T role="label" as="span">
                    {COMPETITORS.mentions}
                  </T>
                  <T role="label" as="span">
                    {COMPETITORS.reason}
                  </T>
                </div>
                {rows.map((row) => {
                  const rating = ratingLine(row.rating, row.reviews);
                  const reason = row.own ? undefined : reasonOf(row.name);
                  return (
                    <div
                      key={row.name}
                      className={cn(
                        styles.compRow,
                        row.own && styles.compRowOwn,
                      )}
                      data-competitor={row.own ? "own" : "other"}
                      data-name={row.name}
                    >
                      <div className={styles.compName}>
                        <span className={styles.initials} aria-hidden="true">
                          <T role="label" as="span">
                            {initials(row.name) || "?"}
                          </T>
                        </span>
                        <span>
                          <T
                            role="text"
                            as="span"
                            className={styles.compNameText}
                          >
                            {row.name}
                          </T>
                          {rating ? (
                            <T role="small" as="span" className={styles.block}>
                              {rating}
                            </T>
                          ) : null}
                        </span>
                      </div>
                      <CompetitorCounts row={row} two={two} />
                      <div data-competitor-reason={reason ? "" : undefined}>
                        {reason ? <T role="text">{reason}</T> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
            {share.rarer && view.rest.length ? (
              <ul className={styles.rarer} data-rarer>
                <li className={styles.rarerLabel}>
                  <T role="small" as="span">
                    {COMPETITORS.rarer}
                  </T>
                </li>
                {view.rest.map((item) => (
                  <li key={item.name} className={styles.rarerChip}>
                    <T role="small" as="span" className={styles.ink}>
                      {item.row
                        ? `${item.name} · ${COMPETITORS.rarerCounts(item.row.chatgpt, two.counts.chatgpt.completed, item.row.google, two.counts.google.summaries)}`
                        : item.name}
                    </T>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {showTakeaways ? <Takeaways items={takeaways} wide={false} /> : null}
        </div>
      )}
    </Frame>
  );
}

/* ----------------------------- Celah topik ----------------------------- */

function TopicsPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, data } = ctx;
  const rows = topicGapRows(two, data.observations, two.subject);
  return (
    <Frame page={page} ctx={ctx} label={inSection(page, ctx.name)}>
      <T role="label" className={styles.accent}>
        {ctx.input.v3?.intros.topics
          ? TOPICS.title(ctx.name)
          : PAGE_NAME.celah_topik}
      </T>
      {ctx.input.v3?.intros.topics ? (
        <T
          role={
            longHeadline(ctx.input.v3.intros.topics) ? "statement" : "title"
          }
          as="h1"
          className={styles.pageTitle}
          data-intro="topics"
        >
          {ctx.input.v3.intros.topics}
        </T>
      ) : (
        <T role="title" as="h1" className={styles.pageTitle}>
          {TOPICS.title(ctx.name)}
        </T>
      )}
      <div className={styles.topics} data-topics>
        <div className={styles.topicHead}>
          <span />
          <T role="label" as="span">
            {TOPICS.topic}
          </T>
          <T role="label" as="span">
            {TOPICS.volume}
          </T>
          <T role="label" as="span" className={styles.center}>
            {TOPICS.chatgpt}
          </T>
          <T role="label" as="span" className={styles.center}>
            {TOPICS.google}
          </T>
          <T role="label" as="span">
            {TOPICS.sites}
          </T>
        </div>
        {rows.map((row) => {
          const q = two.questions.find((x) => x.ordinal === row.ordinal)!;
          return (
            <div
              key={row.ordinal}
              className={styles.topicRow}
              data-topic={row.ordinal}
            >
              <T role="label" as="span" className={styles.accent}>
                {`P${row.ordinal}`}
              </T>
              <T role="heading" as="h2" className={styles.headingSm}>
                {row.topic}
              </T>
              <span>
                {row.volume !== null ? (
                  <T role="text" as="span" className={styles.ink}>
                    {volumeText(row.volume)}
                  </T>
                ) : row.othersNamed > 0 ? (
                  <T role="small" as="span">
                    {TOPICS.othersNamed(row.othersNamed, two.subject)}
                  </T>
                ) : null}
              </span>
              {(["chatgpt", "google"] as const).map((source) => (
                <span
                  key={source}
                  className={styles.center}
                  data-mention={mentionState(q, source)}
                >
                  <MarkIcon
                    state={mentionState(q, source)}
                    color="var(--pdf-light-accent)"
                    ink="var(--pdf-light-bg)"
                    size={18}
                  />
                </span>
              ))}
              <span>
                {row.domains.length ? (
                  <T role="text" as="span" className={styles.block}>
                    {row.domains.join(", ")}
                  </T>
                ) : null}
                <T
                  role="small"
                  as="span"
                  className={cn(styles.block, styles.accentText)}
                >
                  {row.standing}
                </T>
              </span>
            </div>
          );
        })}
      </div>
    </Frame>
  );
}

/* ------------------------------ Rencana ------------------------------ */

/** Spec 025 A-10, A-11: a recommendation's playbook item as one line of
 * small tags, then its Rujukan line. A source the playbook marks as read
 * directly is linked (AC-A9). */
function PlaybookTags({ tag }: { tag: PlaybookLines }) {
  return (
    <div className={styles.playbook} data-playbook>
      <ul className={styles.tags}>
        {(
          [
            [PLAYBOOK_TAG.by, tag.by],
            [PLAYBOOK_TAG.time, tag.time],
            [PLAYBOOK_TAG.check, tag.check],
          ] as const
        ).map(([label, value]) => (
          <li key={label} className={styles.tag}>
            <T role="label" as="span">
              {label}
            </T>
            <T role="small" as="span" className={styles.ink}>
              {value}
            </T>
          </li>
        ))}
      </ul>
      <T role="small" className={styles.basis} data-basis>
        <T role="label" as="span">
          {PLAYBOOK_TAG.basis}
        </T>{" "}
        {tag.basis}
        {tag.links.length ? " " : null}
        {tag.links.map((link, i) => (
          <span key={link.label}>
            {i ? " · " : "("}
            {link.url ? (
              <a href={link.url} className={styles.link}>
                {link.label}
              </a>
            ) : (
              link.label
            )}
            {i === tag.links.length - 1 ? ")" : null}
          </span>
        ))}
      </T>
    </div>
  );
}

function PlanPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const priorities = shownPriorities(ctx.data.report);
  const tags = ctx.input.v3?.tags ?? [];
  const stepPage = (item: number) =>
    ctx.pages.find((p) => p.kind === "langkah" && p.item === item)?.number;
  return (
    <Frame page={page} ctx={ctx} label={inSection(page, ctx.name)}>
      <T role="label" className={styles.accent}>
        {eyebrow(PAGE_NAME.rencana, page)}
      </T>
      <T role="title" as="h1" className={styles.pageTitle}>
        {PLAN.title}
      </T>
      <ol className={styles.planList} data-plan-list>
        <li className={styles.planHead}>
          <span />
          <T role="label" as="span">
            {PLAN.step}
          </T>
          <T role="label" as="span" className={styles.right}>
            {PLAN.page}
          </T>
        </li>
        {(page.steps ?? []).map((i) => {
          const target = stepPage(i);
          return (
            <li
              key={i}
              className={styles.planRow}
              data-plan-row={i + 1}
              data-target={target}
            >
              <span
                className={cn(styles.stepNumber, i === 0 && styles.stepFirst)}
              >
                <T role="label" as="span">
                  {i + 1}
                </T>
              </span>
              <div>
                <T role="heading" as="h2" className={styles.headingSm}>
                  {priorities[i]!.action}
                </T>
                {tags[i] ? <PlaybookTags tag={tags[i]!} /> : null}
              </div>
              <T role="label" as="span" className={styles.right}>
                {target ? String(target).padStart(2, "0") : ""}
              </T>
            </li>
          );
        })}
      </ol>
    </Frame>
  );
}

/* ------------------------------ Langkah ------------------------------ */

function StepPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two } = ctx;
  const priorities = shownPriorities(ctx.data.report);
  const priority = priorities[page.item!]!;
  const ordinals = ordinalsOf(two, priority.evidence_prompt_ids);
  const last = page.part.index === page.part.of;
  const tag = ctx.input.v3?.tags[page.item!] ?? null;
  return (
    <Frame page={page} ctx={ctx} label={inSection(page, ctx.name)}>
      <div className={styles.step} data-step={page.item! + 1}>
        <div className={styles.stepLeft}>
          <T role="label" className={styles.accent}>
            {eyebrow(STEP.eyebrow(page.item! + 1, priorities.length), page)}
          </T>
          <T role="title" as="h1" className={styles.stepTitle}>
            {priority.action}
          </T>
          <T role="lede" className={styles.stepText}>
            {page.text ?? ""}
          </T>
          {last && tag ? (
            <div className={styles.stepPlaybook}>
              <PlaybookTags tag={tag} />
            </div>
          ) : null}
        </div>
        <div className={styles.stepRight}>
          {last && ordinals.length ? (
            <>
              <T role="label">{STEP.related}</T>
              {ordinals.length <= 4 ? (
                <ul className={styles.relatedCards}>
                  {ordinals.map((n) => {
                    const q = two.questions.find((x) => x.ordinal === n)!;
                    return (
                      <li
                        key={n}
                        className={styles.relatedCard}
                        data-related={n}
                      >
                        <T role="label" as="span" className={styles.accent}>
                          {`P${n}`}
                        </T>
                        <span>
                          <T
                            role={q.topic ? "heading" : "text"}
                            as="span"
                            className={styles.block}
                          >
                            {q.topic ?? q.question}
                          </T>
                          {q.volume !== null ? (
                            <T role="small" as="span" className={styles.block}>
                              {`${volumeText(q.volume)} ${TOPICS.volume.toLowerCase()}`}
                            </T>
                          ) : null}
                          <span className={styles.relatedMarks}>
                            {(["chatgpt", "google"] as const).map((source) => (
                              <span
                                key={source}
                                data-mention={mentionState(q, source)}
                              >
                                <MarkIcon
                                  state={mentionState(q, source)}
                                  color="var(--pdf-light-accent)"
                                  ink="var(--pdf-light-bg)"
                                  size={16}
                                />
                                <T role="small" as="span">
                                  {source === "chatgpt"
                                    ? ANSWER_MAP.chatgpt
                                    : ANSWER_MAP.google}
                                </T>
                              </span>
                            ))}
                          </span>
                        </span>
                        <T role="label" as="span" className={styles.accent}>
                          {STEP.see(n)}
                        </T>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <QuestionChips ordinals={ordinals} />
              )}
            </>
          ) : null}
        </div>
      </div>
    </Frame>
  );
}

/* ----------------------------- Titik awal ----------------------------- */

function StartPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const { two, name } = ctx;
  const { chatgpt, google } = two.counts;
  const day = checkedDay(two);
  const stats: {
    key: string;
    count: number;
    of: number;
    base: "chatgpt" | "google_m" | "google_z";
    caption: string;
  }[] = [
    {
      key: "chatgpt_named",
      count: chatgpt.named,
      of: chatgpt.completed,
      base: "chatgpt",
      caption: START.chatgptNamed(name),
    },
    {
      key: "chatgpt_recommended",
      count: chatgpt.recommended,
      of: chatgpt.completed,
      base: "chatgpt",
      caption: START.chatgptRecommended(name),
    },
    {
      key: "google_shown",
      count: google.summaries,
      of: google.completed,
      base: "google_m",
      caption: START.googleShown,
    },
    {
      key: "google_named",
      count: google.named,
      of: google.summaries,
      base: "google_z",
      caption: START.googleNamed(name),
    },
  ];
  return (
    <Frame page={page} ctx={ctx} label={inSection(page, ctx.name)}>
      <div className={styles.start}>
        <div className={styles.startLeft}>
          <T role="label" className={styles.accent}>
            {START.eyebrow}
          </T>
          <T role="title" as="h1" className={styles.startTitle}>
            {START.title}
          </T>
          <T role="text" className={styles.startText}>
            {REAUDIT_ADVICE}
          </T>
        </div>
        <ul className={styles.stats} data-start-stats>
          {stats.map((stat) => (
            <li key={stat.key} data-stat={stat.key}>
              {stat.of > 0 ? (
                <p
                  className={styles.statNumber}
                  data-count={stat.base}
                  data-of={stat.of}
                >
                  <T role="big-number" as="span">
                    {stat.count}
                  </T>{" "}
                  <T role="lede" as="span" className={styles.cardOf}>
                    {`dari ${stat.of}`}
                  </T>
                </p>
              ) : (
                <T role="heading" className={styles.statNumber}>
                  {NOT_TESTED}
                </T>
              )}
              <T role="small">{stat.caption}</T>
            </li>
          ))}
        </ul>
      </div>
      {day ? (
        <T role="small" className={styles.startFoot}>
          {numbersDateLine(day)}
        </T>
      ) : null}
    </Frame>
  );
}

/* -------------------------- Sampul belakang -------------------------- */

function BackCoverPage({ page, ctx }: { page: PdfPage; ctx: Context }) {
  const parts = [
    REPORT_NAME,
    confidentialLabel(ctx.name),
    ...(ctx.month ? [ctx.month] : []),
  ];
  return (
    <section
      className={cn(styles.page, styles.dark)}
      data-pdf-page={page.number}
      data-kind={page.kind}
      data-section={page.section}
      data-label={page.label}
      data-dark="true"
    >
      <div className={styles.body}>
        <div className={styles.back}>
          <svg
            className={styles.backRings}
            viewBox="0 0 700 700"
            aria-hidden="true"
            data-decor
          >
            {[180, 260, 340].map((r) => (
              <circle
                key={r}
                cx={350}
                cy={350}
                r={r}
                fill="none"
                stroke="var(--pdf-dark-line)"
              />
            ))}
          </svg>
          <NuaveLogo className={styles.backLogo} />
          <T role="label">{BACK_COVER.site}</T>
          <T role="statement">{BACK_COVER.sentence}</T>
        </div>
      </div>
      <footer className={cn(styles.foot, styles.backFoot)}>
        <span className={styles.footParts}>
          {parts.map((part, i) => (
            <span key={i} className={styles.footParts}>
              {i > 0 ? (
                <T role="footer" as="span" className={styles.dot}>
                  ·
                </T>
              ) : null}
              <T role="footer" as="span">
                {part}
              </T>
            </span>
          ))}
        </span>
      </footer>
    </section>
  );
}

/* ------------------------------ the PDF ------------------------------ */

function PageView({
  page,
  ctx,
}: {
  page: PdfPage & { appendixPart?: QuestionPart };
  ctx: Context;
}) {
  switch (page.kind) {
    case "lampiran_a0":
      return <AppendixIndexPage page={page} ctx={ctx} />;
    case "lampiran_soal":
      return <QuestionPage page={page} ctx={ctx} part={page.appendixPart} />;
    case "sampul":
      return <CoverPage page={page} ctx={ctx} />;
    case "daftar_isi":
      return <ContentsPage page={page} ctx={ctx} />;
    case "cara_membaca":
      return <HowToReadPage page={page} ctx={ctx} />;
    case "divider":
      return <DividerPage page={page} ctx={ctx} />;
    case "ringkasan":
      return <SummaryPage page={page} ctx={ctx} />;
    case "saat_bertanya":
      return <MomentPage page={page} ctx={ctx} />;
    case "peta_jawaban":
      return <AnswerMapPage page={page} ctx={ctx} />;
    case "temuan":
      return <FindingPage page={page} ctx={ctx} />;
    case "pesaing":
      return <CompetitorsPage page={page} ctx={ctx} />;
    case "celah_topik":
      return <TopicsPage page={page} ctx={ctx} />;
    case "rencana":
      return <PlanPage page={page} ctx={ctx} />;
    case "langkah":
      return <StepPage page={page} ctx={ctx} />;
    case "titik_awal":
      return <StartPage page={page} ctx={ctx} />;
    case "penutup":
      return <ClosingPage page={page} ctx={ctx} />;
    case "sampul_belakang":
      return <BackCoverPage page={page} ctx={ctx} />;
    default:
      // Not reachable: the page list holds only built templates.
      return null;
  }
}

export default function DesignedReport({ data }: { data: SavedReportData }) {
  const [ready, setReady] = useState<"fonts" | "ready" | "failed">("fonts");
  useEffect(() => {
    let live = true;
    // F-08: the data has arrived (this body renders only with it); now the
    // fonts. A failed font keeps the marker unset (Q-9).
    pdfFontsReady(document.fonts, PDF_FAMILIES).then(
      (ok) => live && setReady(ok ? "ready" : "failed"),
      () => live && setReady("failed"),
    );
    return () => {
      live = false;
    };
  }, []);
  const base = useMemo((): Context => {
    const input = pdfInput(data);
    const two = input.two_source;
    const at = two.checked_to ?? two.checked_from;
    return {
      two,
      name: reportName(data),
      month: at ? monthYear.format(new Date(at)) : null,
      pages: reportPdfPages(input).pages,
      // Spec 027 A-01: the appendix prints the answers the pages counted.
      data: {
        ...data,
        observations: shownObservations(data.report, data.observations),
      },
      input,
    };
  }, [data]);
  // L-05: the appendix is split by measuring, once the fonts are in, and the
  // ready marker waits for it (F-08 extended).
  const [plan, setPlan] = useState<AppendixPlan | null>(null);
  const onPlan = useCallback((made: AppendixPlan) => setPlan(made), []);
  const pages = useMemo(
    () => (plan ? expandAppendix(base.pages, plan) : null),
    [base, plan],
  );
  const ctx = useMemo(
    (): Context => (pages ? { ...base, pages } : base),
    [base, pages],
  );
  const done = ready === "ready" && pages !== null;
  return (
    <main
      lang="id"
      className={cn("report-pdf", FONT_VARIABLES, styles.doc)}
      data-saved-report={done ? "ready" : "preparing"}
      data-pdf-fonts={ready}
      data-appendix={pages ? "split" : "measuring"}
      data-pdf-pages={pages?.length ?? 0}
    >
      {ready === "ready" && !pages ? (
        <AppendixMeasure ctx={base} onPlan={onPlan} />
      ) : null}
      {pages?.map((page) => (
        <PageView key={page.number} page={page} ctx={ctx} />
      ))}
    </main>
  );
}
