import { afterEach, describe, expect, it, vi } from "vitest";
import { ClaudeReadError, readFloorPlanWithClaude } from "./floorPlanClaude";

const IMAGE = `data:image/jpeg;base64,${btoa("not really a jpeg")}`;
const READING = {
  units: "metric",
  rooms: [{ name: "Kitchen", kind: "kitchen", box: { left: 100.4, top: 200, right: 400.6, bottom: 500 }, sizeLabel: null }],
  dimensionLines: [],
  openings: [],
};

/** A stand-in for the claude.ai runtime whose `sample.json` answers with `json`. */
function artifact(json: (prompt: string, options: { images: Blob[] }) => Promise<unknown>) {
  vi.stubGlobal("window", { claude: { use: async (name: string) => (name === "sample" ? { json } : null) } });
}

afterEach(() => vi.unstubAllGlobals());

describe("readFloorPlanWithClaude", () => {
  it("sends the plan and the schema, and rounds coordinates to the schema's integers", async () => {
    const json = vi.fn(async () => READING);
    artifact(json);
    const reading = await readFloorPlanWithClaude(IMAGE, new AbortController().signal);
    expect(reading.rooms[0].box).toEqual({ left: 100, top: 200, right: 401, bottom: 500 });
    const [prompt, options] = json.mock.calls[0] as unknown as [string, { images: Blob[] }];
    expect(prompt).toContain("JSON Schema");
    expect(options.images[0].type).toBe("image/jpeg");
    expect(await options.images[0].text()).toBe("not really a jpeg");
  });

  it("tells a view without Claude apart from a failed attempt", async () => {
    artifact(() => Promise.reject({ code: "not_granted", message: "no" }));
    await expect(readFloorPlanWithClaude(IMAGE, new AbortController().signal)).rejects.toMatchObject({ kind: "unavailable" });
    artifact(() => Promise.reject({ code: "rate_limited", message: "slow down" }));
    await expect(readFloorPlanWithClaude(IMAGE, new AbortController().signal)).rejects.toMatchObject({ kind: "failed", message: "rate limited" });
    artifact(async () => ({ rooms: "none" }));
    await expect(readFloorPlanWithClaude(IMAGE, new AbortController().signal)).rejects.toBeInstanceOf(ClaudeReadError);
  });

  it("is unavailable outside an Artifact", async () => {
    vi.stubGlobal("window", {});
    await expect(readFloorPlanWithClaude(IMAGE, new AbortController().signal)).rejects.toMatchObject({ kind: "unavailable" });
  });
});
