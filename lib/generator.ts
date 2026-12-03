import { randomUUID } from "node:crypto";
import type { QuizCard, Section, StudySet } from "./types";

type ValidatedStudySet = Omit<StudySet, "id" | "createdAt">;

export type ValidationResult =
  | { ok: true; studySet: ValidatedStudySet }
  | { ok: false; errors: string[] };

export type GenerateResult =
  | { ok: true; studySet: StudySet }
  | { ok: false; message: string };

/** Sends a prompt to the AI_Service and returns the raw text of its reply. */
export type AiClient = (prompt: string) => Promise<string>;

const GENERIC_ERROR =
  "We could not generate a study set right now. Please try again.";

export function buildPrompt(sourceText: string): string {
  return [
    "You are a study assistant. Using ONLY the source material below, produce a study set.",
    "Respond with a single JSON object and nothing else (no markdown fences, no commentary).",
    "The JSON must have exactly this shape:",
    "{",
    '  "notes": { "title": string, "sections": [ { "heading": string, "bullets": [string, ...] } ] },',
    '  "cheatSheet": { "title": string, "sections": [ { "heading": string, "bullets": [string, ...] } ] },',
    '  "quizCards": [ { "question": string, "options": [string, string, string, string], "correctIndex": 0|1|2|3, "explanation": string } ]',
    "}",
    "Rules:",
    "- notes: a concise summary of at most 400 words in total.",
    "- cheatSheet: key facts, formulas and definitions in at most 300 words in total.",
    "- quizCards: exactly 10 multiple-choice cards. Each has a non-empty question, exactly 4 options, correctIndex (0-3) pointing at the one correct option, and a non-empty explanation.",
    "",
    "Source material:",
    '"""',
    sourceText,
    '"""',
  ].join("\n");
}

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0;

function validateSections(
  value: unknown,
  label: string,
  errors: string[]
): { title: string; sections: Section[] } | null {
  if (typeof value !== "object" || value === null) {
    errors.push(`${label} must be an object`);
    return null;
  }
  const obj = value as Record<string, unknown>;
  let ok = true;
  if (!isNonEmptyString(obj.title)) {
    errors.push(`${label}.title must be a non-empty string`);
    ok = false;
  }
  if (!Array.isArray(obj.sections) || obj.sections.length === 0) {
    errors.push(`${label}.sections must be a non-empty array`);
    return null;
  }
  const sections: Section[] = [];
  obj.sections.forEach((s, i) => {
    const sec = s as Record<string, unknown> | null;
    if (
      typeof sec !== "object" ||
      sec === null ||
      !isNonEmptyString(sec.heading) ||
      !Array.isArray(sec.bullets) ||
      !sec.bullets.every(isNonEmptyString)
    ) {
      errors.push(
        `${label}.sections[${i}] must have a non-empty heading and an array of non-empty bullet strings`
      );
      ok = false;
      return;
    }
    sections.push({ heading: sec.heading, bullets: sec.bullets as string[] });
  });
  return ok ? { title: obj.title as string, sections } : null;
}

export function validateStudySet(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ["Study set must be an object"] };
  }
  const obj = raw as Record<string, unknown>;

  const notes = validateSections(obj.notes, "notes", errors);
  const cheatSheet = validateSections(obj.cheatSheet, "cheatSheet", errors);

  const quizCards: QuizCard[] = [];
  if (!Array.isArray(obj.quizCards)) {
    errors.push("quizCards must be an array");
  } else {
    if (obj.quizCards.length !== 10) {
      errors.push(
        `quizCards must contain exactly 10 cards (got ${obj.quizCards.length})`
      );
    }
    obj.quizCards.forEach((c, i) => {
      const card = c as Record<string, unknown> | null;
      const problems: string[] = [];
      if (typeof card !== "object" || card === null) {
        errors.push(`quizCards[${i}] must be an object`);
        return;
      }
      if (!isNonEmptyString(card.question)) problems.push("question");
      if (
        !Array.isArray(card.options) ||
        card.options.length !== 4 ||
        !card.options.every(isNonEmptyString)
      )
        problems.push("options (exactly 4 non-empty strings)");
      if (
        typeof card.correctIndex !== "number" ||
        !Number.isInteger(card.correctIndex) ||
        card.correctIndex < 0 ||
        card.correctIndex > 3
      )
        problems.push("correctIndex (integer 0-3)");
      if (!isNonEmptyString(card.explanation)) problems.push("explanation");
      if (problems.length > 0) {
        errors.push(`quizCards[${i}] invalid: ${problems.join(", ")}`);
        return;
      }
      quizCards.push({
        id: `q${i + 1}`,
        question: card.question as string,
        options: card.options as QuizCard["options"],
        correctIndex: card.correctIndex as QuizCard["correctIndex"],
        explanation: card.explanation as string,
      });
    });
  }

  if (errors.length > 0 || !notes || !cheatSheet) {
    return { ok: false, errors: errors.length ? errors : ["Invalid study set"] };
  }
  return { ok: true, studySet: { notes, cheatSheet, quizCards } };
}

/** Default client: OpenAI-compatible chat completions endpoint, configured via server env. */
export const defaultAiClient: AiClient = async (prompt) => {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) throw new Error("AI service is not configured");
  const url =
    process.env.AI_API_URL ?? "https://api.openai.com/v1/chat/completions";
  const model = process.env.AI_MODEL ?? "gpt-4o-mini";
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "<unreadable body>");
    console.error(`AI service error: status ${res.status} body: ${body}`);
    throw new Error(`AI service responded with status ${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("AI service returned no content");
  return content;
};

function parseJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}

export async function generateStudySet(
  sourceText: string,
  client: AiClient = defaultAiClient
): Promise<GenerateResult> {
  const prompt = buildPrompt(sourceText);
  console.error(`AI_API_KEY defined: ${Boolean(process.env.AI_API_KEY)}`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let reply: string | undefined;
    try {
      reply = await client(prompt);
      const result = validateStudySet(parseJson(reply));
      if (result.ok) {
        return {
          ok: true,
          studySet: {
            id: randomUUID(),
            createdAt: new Date().toISOString(),
            ...result.studySet,
          },
        };
      }
      console.error(
        `Attempt ${attempt + 1}: AI reply failed validation: ${result.errors.join("; ")}\nRaw reply: ${reply}`
      );
    } catch (err) {
      // Network, parse, or configuration error: fall through to retry.
      console.error(
        `Attempt ${attempt + 1}: error in generateStudySet: ${err instanceof Error ? err.message : String(err)}` +
          (reply !== undefined ? `\nRaw reply: ${reply}` : "")
      );
    }
  }
  return { ok: false, message: GENERIC_ERROR };
}
