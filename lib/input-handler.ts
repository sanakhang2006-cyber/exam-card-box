import JSZip from "jszip";

export type InputResult =
  | { ok: true; text: string; truncated: boolean }
  | {
      ok: false;
      reason: "unsupported-type" | "too-large" | "too-short" | "extraction-failed";
      message: string;
    };

export type ProcessInputArgs =
  | { kind: "file"; filename: string; mimeType: string; buffer: Buffer }
  | { kind: "text"; text: string };

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MIN_TEXT_LENGTH = 200;
export const MAX_TEXT_LENGTH = 30000;

const PDF_MIME = "application/pdf";
const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

export async function extractFromPdf(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return result.text;
  } finally {
    await parser.destroy();
  }
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&amp;/g, "&");
}

export async function extractFromPptx(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const slides = Object.keys(zip.files)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name);
      return m ? { name, n: parseInt(m[1], 10) } : null;
    })
    .filter((s): s is { name: string; n: number } => s !== null)
    .sort((a, b) => a.n - b.n);

  if (slides.length === 0) {
    throw new Error("No slides found in presentation");
  }

  const parts: string[] = [];
  for (const slide of slides) {
    const xml = await zip.files[slide.name].async("string");
    const texts: string[] = [];
    const re = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) !== null) {
      texts.push(decodeXmlEntities(m[1]));
    }
    parts.push(texts.join(" "));
  }
  return parts.join("\n");
}

function fileKind(filename: string, mimeType: string): "pdf" | "pptx" | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".pptx")) return "pptx";
  if (!/\.[^./\\]+$/.test(lower)) {
    if (mimeType === PDF_MIME) return "pdf";
    if (mimeType === PPTX_MIME) return "pptx";
  }
  return null;
}

export async function processInput(input: ProcessInputArgs): Promise<InputResult> {
  let raw: string;

  if (input.kind === "file") {
    const { filename, mimeType, buffer } = input;
    const kind = fileKind(filename, mimeType);
    if (!kind) {
      return {
        ok: false,
        reason: "unsupported-type",
        message: `${filename}: unsupported file type. Supported types: PDF (.pdf) and PowerPoint (.pptx).`,
      };
    }
    if (buffer.length > MAX_FILE_BYTES) {
      return {
        ok: false,
        reason: "too-large",
        message: `${filename}: file exceeds the 10 MB limit.`,
      };
    }
    try {
      raw = kind === "pdf" ? await extractFromPdf(buffer) : await extractFromPptx(buffer);
    } catch {
      return {
        ok: false,
        reason: "extraction-failed",
        message: `${filename}: could not read this file`,
      };
    }
  } else {
    raw = input.text;
  }

  if (raw.length < MIN_TEXT_LENGTH) {
    return {
      ok: false,
      reason: "too-short",
      message: `More content is required: at least ${MIN_TEXT_LENGTH} characters are needed.`,
    };
  }

  if (raw.length > MAX_TEXT_LENGTH) {
    return { ok: true, text: raw.slice(0, MAX_TEXT_LENGTH), truncated: true };
  }
  return { ok: true, text: raw, truncated: false };
}
