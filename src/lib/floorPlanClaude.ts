import * as z from "zod/v4";
import { FLOOR_PLAN_PROMPT, FloorPlanReadingSchema, type FloorPlanReading } from "../../server/floorPlanSchema";
import { capability, isSampleError } from "./claudeHost";

/**
 * Read a floor plan with Claude from inside a claude.ai Artifact, where
 * there is no server: the page asks Claude itself, on the viewer's own
 * account. Same prompt and schema as the server's reader.
 */

export class ClaudeReadError extends Error {
  /** "unavailable": this view can't use Claude at all; "cancelled": superseded; "failed": this attempt went wrong. */
  readonly kind: "unavailable" | "cancelled" | "failed";
  constructor(kind: ClaudeReadError["kind"], message: string) {
    super(message);
    this.kind = kind;
  }
}

/** Codes after which Claude won't answer anywhere in this view. */
const UNAVAILABLE = new Set(["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed", "images_unavailable"]);

const PROMPT = `${FLOOR_PLAN_PROMPT}

Reply with only one JSON object, no other text, matching this JSON Schema:
${JSON.stringify(z.toJSONSchema(FloorPlanReadingSchema))}`;

/** `data:` URLs can't be fetched inside an Artifact, so decode by hand. */
function dataUrlBlob(url: string): Blob {
  const comma = url.indexOf(",");
  const type = url.slice(5, url.indexOf(";"));
  const binary = atob(url.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function readFloorPlanWithClaude(imageDataUrl: string, signal: AbortSignal): Promise<FloorPlanReading> {
  const sample = await capability("sample");
  if (!sample) throw new ClaudeReadError("unavailable", "Claude isn't available in this view.");
  let answer: unknown;
  try {
    answer = await sample.json(PROMPT, { images: [dataUrlBlob(imageDataUrl)], modelTier: "complex", signal });
  } catch (e) {
    if (!isSampleError(e)) throw new ClaudeReadError("failed", String(e));
    if (e.code === "cancelled") throw new ClaudeReadError("cancelled", e.message);
    if (UNAVAILABLE.has(e.code)) throw new ClaudeReadError("unavailable", e.message);
    throw new ClaudeReadError("failed", e.code.replace(/_/g, " "));
  }
  // Every number in a reading is a 0–1000 coordinate; without structured outputs one may come back as 412.5.
  const rounded = JSON.parse(JSON.stringify(answer), (_key, v: unknown) => (typeof v === "number" ? Math.round(v) : v));
  const parsed = FloorPlanReadingSchema.safeParse(rounded);
  if (!parsed.success) throw new ClaudeReadError("failed", "the answer didn't match the expected format");
  return parsed.data;
}
