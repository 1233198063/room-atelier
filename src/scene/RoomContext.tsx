import { createContext, useContext, useEffect, useLayoutEffect, useMemo, type ReactNode } from "react";
import type { FurnitureColors, Palette, ProjectRoom } from "../types";
import type { Placement } from "../lib/rooms";
import { applyFurnitureColors, applyPalette, cloneMaterials, MATERIALS } from "./materials";

interface RoomFrame { id: string; placement: Placement; palette: Palette }

const RoomContext = createContext<{ data: ProjectRoom; placement: Placement } | null>(null);
/**
 * What furniture and labels need from their room. It stays the same object while the room's
 * contents change, so dragging one piece doesn't re-render every other piece (they're memoized).
 */
const RoomFrameContext = createContext<RoomFrame | null>(null);
const MaterialContext = createContext(MATERIALS);

export function RoomProvider({ data, placement, children }: { data: ProjectRoom; placement: Placement; children: ReactNode }) {
  const materials = useMemo(cloneMaterials, []);
  useLayoutEffect(() => applyPalette(data.palette, materials), [data.palette, materials]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  const scene = useMemo(() => ({ data, placement }), [data, placement]);
  const frame = useMemo(() => ({ id: data.id, placement, palette: data.palette }), [data.id, placement, data.palette]);
  return <RoomContext.Provider value={scene}>
    <RoomFrameContext.Provider value={frame}>
      <MaterialContext.Provider value={materials}>{children}</MaterialContext.Provider>
    </RoomFrameContext.Provider>
  </RoomContext.Provider>;
}

/** Only customized pieces allocate a private set. Unchanged pieces share their room's materials. */
export function FurnitureMaterialProvider({ colors, children }: { colors?: FurnitureColors; children: ReactNode }) {
  return colors ? <CustomFurnitureMaterials colors={colors}>{children}</CustomFurnitureMaterials> : children;
}

function CustomFurnitureMaterials({ colors, children }: { colors: FurnitureColors; children: ReactNode }) {
  const { palette } = useRoomFrame();
  const materials = useMemo(cloneMaterials, []);
  useLayoutEffect(() => applyFurnitureColors(palette, colors, materials), [palette, colors, materials]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  return <MaterialContext.Provider value={materials}>{children}</MaterialContext.Provider>;
}

export function useRoomScene() {
  const value = useContext(RoomContext);
  if (!value) throw new Error("Room scene requires a RoomProvider");
  return value;
}
/** The room's id, placement and palette, without subscribing to its contents. */
export function useRoomFrame() {
  const value = useContext(RoomFrameContext);
  if (!value) throw new Error("Room scene requires a RoomProvider");
  return value;
}
export const useMaterials = () => useContext(MaterialContext);
