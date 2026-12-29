import ReactThreeTestRenderer from "@react-three/test-renderer";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dimensions } from "../types";

// Each model render, keyed by the piece's width, so the dragged piece can be told apart.
const { renders, count } = vi.hoisted(() => {
  const renders = new Map<string, number>();
  const count = (kind: string) => ({ width }: Dimensions) => {
    const key = `${kind}:${width}`;
    renders.set(key, (renders.get(key) ?? 0) + 1);
    return null;
  };
  return { renders, count };
});

// Render the scene without a WebGL canvas, a DOM, or anything that doesn't affect what re-renders.
vi.mock("@react-three/fiber", async (orig) => ({
  ...(await orig<typeof import("@react-three/fiber")>()),
  Canvas: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("./floorTexture", async (orig) => {
  const { Texture } = await import("three");
  const stub = () => new Texture();
  return { ...(await orig<object>()), createFloorTexture: stub, createWoodTexture: stub, createGrassTexture: stub, createPavingTexture: stub };
});
vi.mock("./Lights", () => ({ Lights: () => null }));
vi.mock("./CameraRig", () => ({ CameraRig: () => null }));
vi.mock("./Effects", () => ({ Effects: () => null }));
vi.mock("./ScreenLabel", () => ({ ScreenLabel: () => null }));
vi.mock("./Measurements", () => ({ SelectionMeasurements: () => null, RoomDimensions: () => null }));
vi.mock("./models/Chair", () => ({ Chair: count("chair") }));
vi.mock("./models/Desk", () => ({ Desk: count("desk") }));

import { useEditor } from "../store/editorStore";
import { Viewport } from "./Viewport";

const initial = useEditor.getState();
const get = () => useEditor.getState();
const act = (fn: () => void) => ReactThreeTestRenderer.act(async () => fn());
const total = (prefix: string) => [...renders].filter(([k]) => k.startsWith(prefix)).reduce((n, [, v]) => n + v, 0);

beforeEach(() => {
  useEditor.setState({ ...initial, rooms: [{ ...initial.rooms[0], room: { width: 6, depth: 5, height: 2.6 }, furniture: [], openings: [] }],
    activeRoomId: initial.rooms[0].id, roomDisplay: "all", selectedId: null, past: [], future: [] }, true);
});

describe("scene re-rendering", () => {
  // The store is the single source of truth, so every drag step re-renders the scene from it.
  // Memoized pieces keep that cheap; this guards against something quietly defeating the memo
  // (a context value rebuilt per render, say), which would re-render every piece on every step.
  it("re-renders only the dragged piece on each drag step, even with two rooms shown", async () => {
    const first = get().activeRoomId;
    const dragged = get().addFurniture("chair", { dimensions: { width: 0.47, depth: 0.5, height: 0.85 } });
    for (let i = 0; i < 9; i++) get().addFurniture("chair");
    get().addRoom();
    for (let i = 0; i < 10; i++) get().addFurniture("desk"); // in the second room
    get().selectRoom(first);

    await ReactThreeTestRenderer.create(<Viewport />);
    await act(() => get().select(dragged));
    expect(total("chair:")).toBeGreaterThanOrEqual(10); // everything was drawn
    renders.clear();

    get().beginGesture();
    for (let i = 1; i <= 30; i++) {
      await act(() => get().updateFurniture(dragged, { position: [5.5, 0, 0.5 + i * 0.05] }, { history: false }));
    }
    get().endGesture();

    expect(renders.get("chair:0.47")).toBe(30);
    expect(total("chair:")).toBe(30); // the other nine chairs in the room stayed put
    expect(total("desk:")).toBe(0); // and so did the other room
  });
});
