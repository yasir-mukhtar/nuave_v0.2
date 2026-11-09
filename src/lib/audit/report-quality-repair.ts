import type { AuditObservation, ReportContent } from "./types";
import { subjectBrandName, type AuditSubject } from "./direct-ten-context-v2";
import type { ReportDiagnosticCode } from "./report-recovery";
import type { HistoricalPromptPackId } from "./measurement-matrix";
import type { AuditQuestionMethod } from "./locked-question-pack";
import { reportAssessmentClassesFor } from "./contracts";

const PROHIBITED_REPORT_CLAIMS = [
  /\b(?:number|no\.?)[ -]?1\b|\b(?:permanent(?:ly)?|always) rank|\btop-ranked\b/i,
  /\b(?:same as|identical to|exactly reproduces?) (?:the )?(?:consumer )?chatgpt(?: app)?\b/i,
  /\bguarantee(?:s|d)?\b/i,
  /\b(?:lost|losing|cost(?:s|ing)?) (?:revenue|sales|money|customers?)\b/i,
  /\bcaused by\b|\bwill (?:cause|increase|improve|boost|drive)\b/i,
] as const;

function hasProhibitedClaim(value: string) {
  if (
    /\b(?:does not|do not|cannot|can't|no|without (?:a )?) guarantee\b/i.test(
      value,
    ) ||
    /\bnot guaranteed\b/i.test(value)
  ) {
    return (
      PROHIBITED_REPORT_CLAIMS.slice(0, 2).some((pattern) =>
        pattern.test(value),
      ) ||
      PROHIBITED_REPORT_CLAIMS.slice(3).some((pattern) => pattern.test(value))
    );
  }
  return PROHIBITED_REPORT_CLAIMS.some((pattern) => pattern.test(value));
}

function neutralConclusion(
  content: ReportContent,
  brief: AuditSubject,
  language: "en" | "id" | undefined,
) {
  const completed = content.details.filter(
    (detail) => detail.run === "completed",
  );
  const appeared = completed.filter(
    (detail) => detail.appearance === "mentioned",
  ).length;
  if (language === "id") {
    return `Audit selesai. ${subjectBrandName(brief)} disebut dalam ${appeared} dari ${completed.length} jawaban yang berhasil diuji. Lihat hasil tiap pertanyaan untuk bukti lengkap.`;
  }
  return `The audit is complete. ${subjectBrandName(brief)} appeared in ${appeared} of ${completed.length} successfully tested answers. See each question result for the retained evidence.`;
}

function safeDetailFinding(
  detail: ReportContent["details"][number],
  language: "en" | "id" | undefined,
) {
  if (language === "id") {
    if (detail.appearance === "absent") {
      return "Bisnis tidak disebut dalam jawaban ini.";
    }
    if (detail.appearance === "mentioned") {
      return "Bisnis disebut dalam jawaban ini.";
    }
    return "Hasil pertanyaan ini tersedia pada bukti yang dipertahankan.";
  }
  if (detail.appearance === "absent") {
    return "The business did not appear in this answer.";
  }
  if (detail.appearance === "mentioned") {
    return "The business appeared in this answer.";
  }
  return "This question result is available in the retained evidence.";
}

function safeEvidenceNote(language: "en" | "id" | undefined) {
  return language === "id"
    ? "Kutipan jawaban di atas berasal langsung dari bukti pengujian yang dipertahankan."
    : "The answer excerpt above comes directly from the retained test evidence.";
}

function detailAssessmentClasses(
  detail: ReportContent["details"][number],
  observations: AuditObservation[],
  historicalFixtureId?: HistoricalPromptPackId,
  questionMethod?: AuditQuestionMethod,
) {
  const observation = observations.find(
    (item) => item.prompt_id === detail.prompt_id,
  );
  return observation
    ? reportAssessmentClassesFor({
        promptId: detail.prompt_id,
        observation,
        historicalFixtureId,
        questionMethod,
      })
    : [];
}

function repairedAccuracyStatus(
  content: ReportContent,
  observations: AuditObservation[],
  historicalFixtureId?: HistoricalPromptPackId,
  questionMethod?: AuditQuestionMethod,
) {
  const information = content.details
    .filter((detail) =>
      detailAssessmentClasses(
        detail,
        observations,
        historicalFixtureId,
        questionMethod,
      ).includes("information"),
    )
    .map((detail) => detail.information);
  if (information.includes("conflicting")) return "needs_correction" as const;
  if (information.includes("incomplete")) return "needs_confirmation" as const;
  if (information.some((value) => value !== "not_assessed")) {
    return "no_clear_issues" as const;
  }
  return "could_not_assess" as const;
}

export type ReportQualityRepair = {
  content: ReportContent;
  diagnostics: ReportDiagnosticCode[];
};

/**
 * Removes model-authored report presentation that cannot be safely supported.
 * Observation facts are never invented or changed here: the protected
 * pre-synthesis gate remains the authority for whether the audit happened.
 */
export function sanitizeRecoverableReportQuality(
  content: ReportContent,
  observations: AuditObservation[],
  brief: AuditSubject,
  language?: "en" | "id",
  historicalFixtureId?: HistoricalPromptPackId,
  questionMethod?: AuditQuestionMethod,
): ReportQualityRepair {
  const diagnostics = new Set<ReportDiagnosticCode>();
  const knownPromptIds = new Set(observations.map((item) => item.prompt_id));

  let conclusion = content.conclusion;
  if (hasProhibitedClaim(conclusion)) {
    conclusion = neutralConclusion(content, brief, language);
    diagnostics.add("prohibited_claim_removed");
  }

  const key_findings = content.key_findings.flatMap((finding) => {
    const evidence_prompt_ids = finding.evidence_prompt_ids.filter((id) =>
      knownPromptIds.has(id),
    );
    if (
      !evidence_prompt_ids.length ||
      hasProhibitedClaim(finding.title) ||
      hasProhibitedClaim(finding.explanation)
    ) {
      if (
        hasProhibitedClaim(finding.title) ||
        hasProhibitedClaim(finding.explanation)
      ) {
        diagnostics.add("prohibited_claim_removed");
      }
      return [];
    }
    // Spec 021 Part B: an unsafe headline caption loses the headline only.
    if (finding.headline && hasProhibitedClaim(finding.headline.caption)) {
      diagnostics.add("prohibited_claim_removed");
      const { headline, ...rest } = finding;
      void headline;
      return [{ ...rest, evidence_prompt_ids }];
    }
    return [{ ...finding, evidence_prompt_ids }];
  });

  const priorities = content.priorities.flatMap((priority) => {
    const authored = [
      priority.action,
      priority.why,
      priority.basis,
      priority.done_when,
      priority.caveat,
    ].filter((text): text is string => text !== undefined);
    if (authored.some(hasProhibitedClaim)) {
      diagnostics.add("prohibited_claim_removed");
      diagnostics.add("unsupported_priority_removed");
      return [];
    }
    return [priority];
  });

  const details = content.details.map((detail) => {
    const findingUnsafe = hasProhibitedClaim(detail.finding);
    const noteUnsafe = hasProhibitedClaim(detail.evidence_note);
    if (findingUnsafe || noteUnsafe)
      diagnostics.add("prohibited_claim_removed");
    return {
      ...detail,
      finding: findingUnsafe
        ? safeDetailFinding(detail, language)
        : detail.finding,
      evidence_note: noteUnsafe
        ? safeEvidenceNote(language)
        : detail.evidence_note,
    };
  });

  let accuracy_status = content.accuracy_status;
  const information = details
    .filter((detail) =>
      detailAssessmentClasses(
        detail,
        observations,
        historicalFixtureId,
        questionMethod,
      ).includes("information"),
    )
    .map((detail) => detail.information);
  const accuracyIsContradictory =
    (accuracy_status === "no_clear_issues" &&
      information.some((status) =>
        ["incomplete", "conflicting"].includes(status),
      )) ||
    (accuracy_status === "needs_correction" &&
      !information.includes("conflicting"));
  if (accuracyIsContradictory) {
    accuracy_status = repairedAccuracyStatus(
      { ...content, details },
      observations,
      historicalFixtureId,
      questionMethod,
    );
    diagnostics.add("minimum_report_fallback_used");
  }

  if (
    (content.key_findings.length > 0 && key_findings.length === 0) ||
    (content.priorities.length > 0 && priorities.length === 0)
  ) {
    diagnostics.add("minimum_report_fallback_used");
  }

  // Spec 021 Part B: an unsafe verdict is left empty (the page then cuts
  // one from the conclusion); any other unsafe item is dropped.
  const writing = content.two_source_writing;
  let two_source_writing = writing;
  if (writing) {
    const safe = (text: string) => {
      const unsafe = hasProhibitedClaim(text);
      if (unsafe) diagnostics.add("prohibited_claim_removed");
      return !unsafe;
    };
    two_source_writing = {
      ...writing,
      verdict: safe(writing.verdict) ? writing.verdict : "",
      competitor_reasons: writing.competitor_reasons.filter((item) =>
        safe(item.reason),
      ),
      takeaways: writing.takeaways.filter(
        (item) => safe(item.title) && safe(item.text),
      ),
      plan: writing.plan
        .filter((step) => safe(step.title) && safe(step.text))
        // Spec 025 A-07: an unsafe decision goes; its step stays.
        .map(({ decision, ...step }) =>
          decision && safe(decision) ? { ...step, decision } : step,
        ),
      topic_names: writing.topic_names.filter((item) => safe(item.topic)),
    };
    // Spec 025 A-04, A-08: an unsafe caption or intro goes (the page shows
    // its fallback); the moment's ids stay.
    const { moment, intros, ...rest } = two_source_writing;
    const competitors =
      intros?.competitors && safe(intros.competitors)
        ? intros.competitors
        : undefined;
    const topics =
      intros?.topics && safe(intros.topics) ? intros.topics : undefined;
    two_source_writing = {
      ...rest,
      ...(moment
        ? {
            moment: {
              prompt_id: moment.prompt_id,
              source: moment.source,
              ...(moment.caption && safe(moment.caption)
                ? { caption: moment.caption }
                : {}),
            },
          }
        : {}),
      ...(competitors || topics
        ? {
            intros: {
              ...(competitors ? { competitors } : {}),
              ...(topics ? { topics } : {}),
            },
          }
        : {}),
    };
  }

  return {
    content: {
      ...content,
      conclusion,
      accuracy_status,
      key_findings,
      priorities,
      details,
      ...(two_source_writing ? { two_source_writing } : {}),
    },
    diagnostics: [...diagnostics],
  };
}
