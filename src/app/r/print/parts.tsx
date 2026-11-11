"use client";

import type { ReactNode } from "react";
import { NuaveLogo } from "@/components/product/journey/NuaveLogo";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import type { TwoSourceReport } from "@/lib/audit/two-source-report";
import {
  mentionState,
  type MentionState,
} from "@/app/audit/report/report-v2-data";
import { footerParts } from "@/lib/report-pdf/fixed-text";
import type { PageListInput, PdfPage } from "@/lib/report-pdf/page-list";
import type { TypeRole } from "@/lib/report-pdf/type-roles";
import { cn } from "@/lib/utils";
import styles from "./designed.module.css";

/**
 * Spec 024: the building blocks every designed page shares (F-02, F-04,
 * G-08): text with its type role, the answer marks drawn as shapes, the
 * legend's states, and the page frame with its header and footer.
 */

const ROLE_CLASS: Record<TypeRole, string> = {
  display: styles.display!,
  "section-number": styles.sectionNumber!,
  "section-title": styles.sectionTitle!,
  "big-number": styles.bigNumber!,
  title: styles.title!,
  statement: styles.statement!,
  heading: styles.heading!,
  lede: styles.lede!,
  text: styles.text!,
  small: styles.small!,
  caption: styles.caption!,
  label: styles.label!,
  footer: styles.footer!,
  "page-number": styles.pageNumber!,
  code: styles.code!,
};

/** A text element with its type role (F-02); the print check reads
 * `data-type` (AC-G2). */
export function T({
  role,
  as: Tag = "p",
  className,
  children,
  ...data
}: {
  role: TypeRole;
  as?: "p" | "h1" | "h2" | "h3" | "span" | "dt" | "dd" | "li" | "div";
  className?: string;
  children: ReactNode;
  /** `data-*` attributes the tests and the print check read; `data-type`
   * always comes from `role`. */
  [attribute: `data-${string}`]: string | number | boolean | undefined;
}) {
  return (
    <Tag {...data} data-type={role} className={cn(ROLE_CLASS[role], className)}>
      {children}
    </Tag>
  );
}

export const monthYear = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const dayMonthYear = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeZone: "UTC",
});

export type Context = {
  two: TwoSourceReport;
  name: string;
  month: string | null;
  pages: PdfPage[];
  data: SavedReportData;
  input: PageListInput;
};

/* ------------------------------ marks ------------------------------ */

/** A question's state for one source, drawn as shapes, never as a font
 * glyph (G-08). */
export function Mark({
  state,
  x,
  y,
  r,
  color,
  ink,
}: {
  state: MentionState;
  x: number;
  y: number;
  r: number;
  color: string;
  /** The colour of the page under the mark (the check's colour). */
  ink: string;
}) {
  const ring = { fill: ink, stroke: color, strokeWidth: 1.5 };
  switch (state) {
    case "recommended":
      return (
        <g>
          <circle cx={x} cy={y} r={r} fill={color} />
          <path
            d={`M ${x - r * 0.42} ${y + r * 0.02} L ${x - r * 0.1} ${y + r * 0.34} L ${x + r * 0.45} ${y - r * 0.3}`}
            fill="none"
            stroke={ink}
            strokeWidth={r * 0.24}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case "mentioned":
      return <circle cx={x} cy={y} r={r} fill={color} />;
    case "cited":
      return (
        <g>
          <circle cx={x} cy={y} r={r - 0.75} {...ring} />
          <circle cx={x} cy={y} r={r * 0.36} fill={color} />
        </g>
      );
    case "none":
    case "listed":
      return <circle cx={x} cy={y} r={r - 0.75} {...ring} />;
    case "noaio":
      return (
        <circle
          cx={x}
          cy={y}
          r={r - 0.75}
          {...ring}
          strokeDasharray="1.6 2.6"
          strokeLinecap="round"
        />
      );
    case "failed":
      return (
        <g>
          <circle cx={x} cy={y} r={r - 0.75} {...ring} strokeDasharray="4 3" />
          <line
            x1={x - r * 0.45}
            y1={y}
            x2={x + r * 0.45}
            y2={y}
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        </g>
      );
  }
}

export function MarkIcon({
  state,
  color,
  ink,
  size = 18,
}: {
  state: MentionState;
  color: string;
  ink: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      <Mark
        state={state}
        x={size / 2}
        y={size / 2}
        r={size / 2 - 1}
        color={color}
        ink={ink}
      />
    </svg>
  );
}

const LEGEND_ORDER: MentionState[] = [
  "recommended",
  "mentioned",
  "cited",
  "none",
  "noaio",
];

export function legendStates(two: TwoSourceReport): MentionState[] {
  const has = (state: MentionState) =>
    two.questions.some(
      (q) =>
        mentionState(q, "chatgpt") === state ||
        mentionState(q, "google") === state,
    );
  // Spec 027 A-05: "listed" is explained only where a dot shows it.
  const order = has("listed")
    ? [...LEGEND_ORDER.slice(0, 3), "listed" as const, ...LEGEND_ORDER.slice(3)]
    : LEGEND_ORDER;
  return has("failed") ? [...order, "failed"] : order;
}

/* ------------------------------ frame ------------------------------ */

export function Frame({
  page,
  label,
  ctx,
  children,
  footer,
}: {
  page: PdfPage;
  label?: string;
  ctx: Context;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      className={cn(styles.page, page.dark && styles.dark)}
      data-pdf-page={page.number}
      data-kind={page.kind}
      data-section={page.section}
      data-label={page.label}
      data-dark={page.dark ? "true" : "false"}
      aria-label={`${page.number}`}
    >
      <header className={styles.header}>
        <NuaveLogo className={styles.logo} />
        {label ? (
          <T role="label" className={styles.headerLabel}>
            {label}
          </T>
        ) : null}
      </header>
      <div className={styles.body}>{children}</div>
      {footer ?? (
        <footer className={styles.foot}>
          <span className={styles.footParts}>
            {footerParts(ctx.name, ctx.month).map((part, i) => (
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
          {page.label ? (
            <T role="page-number" as="span">
              {page.label}
            </T>
          ) : null}
        </footer>
      )}
    </section>
  );
}
