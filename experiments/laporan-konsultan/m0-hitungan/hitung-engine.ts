// Spec 031 M0: runs the engine's countFacts on a saved order and prints
// per-question text, card and combined counts as JSON.
import { readFileSync } from "node:fs";
import {
  countFacts,
  type Ask,
  type ChatgptRaw,
  type GoogleRaw,
} from "../../../src/lib/clinic-report/count";

const dir = process.argv[2];
const L = (k: string) =>
  JSON.parse(readFileSync(`${dir}/${k}.json`, "utf8"))[0].results;
const order = L("order")[0];
const intake = JSON.parse(order.intake_json);
const brands = JSON.parse(L("brands")[0].body);
const questions = JSON.parse(L("questions")[0].body).questions.map(
  (q: { code: string; text: string }) => ({
    code: q.code,
    text: q.text,
    named: q.code.startsWith("N"),
  }),
);
const asks = <T>(k: string): Ask<T>[] =>
  L(k).map((r: { item: string; body: string }) => {
    const [code, rep] = r.item.split("-");
    return {
      code,
      repeat: Number(rep),
      result: JSON.parse(r.body).result ?? null,
    };
  });
const clinic = {
  name: intake.name,
  brandPattern: brands.own,
  domain: new URL(intake.website).hostname.replace(/^www\./, ""),
};
const { facts } = countFacts(
  clinic,
  brands.brands,
  questions,
  asks<ChatgptRaw>("ask-chatgpt"),
  asks<GoogleRaw>("ask-google"),
);
const out: Record<string, number[]> = {};
for (const [k, v] of Object.entries(facts.byQuestion))
  out[k] = [v.chatgptTextMentions, v.chatgptCardMentions, v.chatgptMentions];
console.log(JSON.stringify({ own: brands.own, byQuestion: out }));
