import { NextResponse } from "next/server";
import { generateStudySet } from "@/lib/generator";
import {
  MAX_FILE_BYTES,
  processInput,
  type InputResult,
  type ProcessInputArgs,
} from "@/lib/input-handler";

export const runtime = "nodejs";

type ErrorReason = Extract<InputResult, { ok: false }>["reason"] | "bad-request" | "generation-failed";

const STATUS: Record<ErrorReason, number> = {
  "unsupported-type": 415,
  "too-large": 413,
  "too-short": 422,
  "extraction-failed": 422,
  "bad-request": 400,
  "generation-failed": 502,
};

function errorResponse(reason: ErrorReason, message: string) {
  return NextResponse.json({ error: { reason, message } }, { status: STATUS[reason] });
}

async function readInput(request: Request): Promise<ProcessInputArgs | null | Response> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return null;
    }
    const file = form.get("file");
    if (file instanceof File) {
      // Reject oversized files before reading the body into memory.
      if (file.size > MAX_FILE_BYTES) {
        return errorResponse("too-large", `${file.name}: file exceeds the 10 MB limit.`);
      }
      return {
        kind: "file",
        filename: file.name,
        mimeType: file.type,
        buffer: Buffer.from(await file.arrayBuffer()),
      };
    }
    const text = form.get("text");
    return typeof text === "string" ? { kind: "text", text } : null;
  }

  if (contentType.includes("application/json")) {
    try {
      const body = (await request.json()) as { text?: unknown };
      return typeof body?.text === "string" ? { kind: "text", text: body.text } : null;
    } catch {
      return null;
    }
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const input = await readInput(request);
    if (input instanceof Response) return input;
    if (!input) {
      return errorResponse(
        "bad-request",
        "Send a file as multipart form data or JSON with a text field."
      );
    }

    const processed = await processInput(input);
    if (!processed.ok) return errorResponse(processed.reason, processed.message);

    const generated = await generateStudySet(processed.text);
    if (!generated.ok) return errorResponse("generation-failed", generated.message);

    return NextResponse.json({
      studySet: generated.studySet,
      truncated: processed.truncated,
    });
  } catch {
    return errorResponse(
      "generation-failed",
      "We could not generate a study set right now. Please try again."
    );
  }
}
