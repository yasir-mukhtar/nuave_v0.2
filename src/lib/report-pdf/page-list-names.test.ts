import { describe, expect, it } from "vitest";
import { findNames } from "@/lib/audit/find-names";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import { reportFixture } from "./fixtures.test-helper";
import { appendixNotes } from "./appendix";
import { competitorBlocks, pdfInput, reportName } from "./page-list";

// Spec 026 B-04: the PDF reads the saved matching names when the report has
// them (`pdfInput`), and today's names otherwise. Synthetic fixture only.

const PHRASE = "Klinik Dokter Gigi Terdekat";
const DENTES = "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok";

function saved(matchNames?: string[]): SavedReportData {
  const data = reportFixture({
    name: PHRASE,
    aliases: ["MHDC Clinic"],
    chatgptNamed: [1],
  });
  const two = data.report.two_source!;
  return {
    ...data,
    report: {
      ...data.report,
      two_source: {
        ...two,
        ...(matchNames ? { match_names: matchNames } : {}),
      },
    },
  };
}

const answer = `Coba **MHDC Clinic** atau **${DENTES}**.`;

describe("Spec 026 B-04: pdfInput reads the saved matching names", () => {
  it("with match_names, the search-phrase name is not highlighted and the owner's row is still found", () => {
    const data = saved(["MHDC Clinic"]);
    const input = pdfInput(data);
    expect(input.ownNames).toEqual(["MHDC Clinic"]);
    // The answers mark exactly what findNames finds in them.
    expect(findNames(answer, input.ownNames!).map((m) => m.name)).toEqual([
      "MHDC Clinic",
    ]);
    const { view } = competitorBlocks(input);
    expect(view.shown.filter((row) => row.own)).toHaveLength(1);
    // The PDF's own label is unchanged, on the cover and on Pesaing's
    // owner row, although the search-phrase name never decides a match.
    expect(reportName(data)).toBe(PHRASE);
    expect(input.ownLabel).toBe(PHRASE);
    expect(view.shown.find((row) => row.own)?.name).toBe(PHRASE);
  });

  it("without match_names (a report saved before Part B), the names are today's", () => {
    const data = saved();
    const input = pdfInput(data);
    expect(input.ownNames).toEqual([PHRASE, "MHDC Clinic"]);
    expect(input.ownLabel).toBeUndefined();
    expect(findNames(answer, input.ownNames!).map((m) => m.name)).toEqual([
      "MHDC Clinic",
      PHRASE,
    ]);
    const { view } = competitorBlocks(input);
    expect(view.shown.find((row) => row.own)?.name).toBe(PHRASE);
  });
});

describe("Spec 026 B-04: the appendix never says a named answer names no business", () => {
  function answerThree(named: boolean) {
    const data = reportFixture({
      name: PHRASE,
      aliases: ["MHDC Clinic"],
      chatgptNamed: named ? [3] : [],
      answerWithoutBusiness: true,
    });
    return data;
  }

  it("an answer counted as named only through the phrase gets no no_business note", () => {
    const data = answerThree(true);
    const two = { ...data.report.two_source!, match_names: ["MHDC Clinic"] };
    const question = two.questions.find((q) => q.ordinal === 3)!;
    expect(question.chatgpt.named).toBe("named");
    const notes = appendixNotes(two, question, data.observations, [
      "MHDC Clinic",
    ]);
    expect(notes).not.toContainEqual({
      kind: "no_business",
      source: "chatgpt",
    });
  });

  it("an answer that names nothing still gets the note with match_names", () => {
    const data = answerThree(false);
    const two = { ...data.report.two_source!, match_names: ["MHDC Clinic"] };
    const question = two.questions.find((q) => q.ordinal === 3)!;
    expect(question.chatgpt.named).not.toBe("named");
    const notes = appendixNotes(two, question, data.observations, [
      "MHDC Clinic",
    ]);
    expect(notes).toContainEqual({ kind: "no_business", source: "chatgpt" });
  });

  it("without match_names the notes follow today's names", () => {
    const data = answerThree(true);
    const two = data.report.two_source!;
    const question = two.questions.find((q) => q.ordinal === 3)!;
    const notes = appendixNotes(two, question, data.observations, [
      PHRASE,
      "MHDC Clinic",
    ]);
    expect(notes).not.toContainEqual({
      kind: "no_business",
      source: "chatgpt",
    });
  });

  it("G-03: without match_names, a named answer with no exact spelling of a name keeps today's note", () => {
    // A report saved before Part B. Its "named" outcome ignored punctuation,
    // but the appendix finds names by their exact spelling, so today's PDF
    // prints the note for this answer. Part B must not change that PDF.
    const data = answerThree(true);
    const two = data.report.two_source!;
    expect(two.match_names).toBeUndefined();
    const question = two.questions.find((q) => q.ordinal === 3)!;
    expect(question.chatgpt.named).toBe("named");
    const variant = "Klinik Dokter-Gigi Terdekat";
    const observations = data.observations.map((o) =>
      o.prompt_id === question.prompt_id
        ? { ...o, raw_answer: o.raw_answer.split(PHRASE).join(variant) }
        : o,
    );
    const text = observations.find(
      (o) => o.prompt_id === question.prompt_id,
    )!.raw_answer;
    expect(text).toContain(variant);
    expect(text).not.toContain(PHRASE);
    const notes = appendixNotes(two, question, observations, [
      PHRASE,
      "MHDC Clinic",
    ]);
    expect(notes).toContainEqual({ kind: "no_business", source: "chatgpt" });
  });
});
