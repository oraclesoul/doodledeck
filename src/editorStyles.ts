import type { AppState } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

export type StylePatch = Partial<Pick<ExcalidrawElement, "strokeColor" | "backgroundColor" | "strokeWidth" | "opacity" | "roughness" | "fillStyle">>;
type StyleTarget = Pick<ExcalidrawElement, "id" | "isDeleted" | "boundElements">;

export function styleTargetIds(
  elements: readonly StyleTarget[],
  state: Pick<AppState, "selectedElementIds" | "editingTextElement">,
  includeBoundText: boolean,
): Set<string> {
  const ids = new Set(elements.filter((element) => !element.isDeleted && state.selectedElementIds[element.id]).map((element) => element.id));
  if (state.editingTextElement) ids.add(state.editingTextElement.id);
  if (includeBoundText) {
    for (const element of elements) {
      if (ids.has(element.id)) {
        for (const bound of element.boundElements ?? []) {
          if (bound.type === "text") ids.add(bound.id);
        }
      }
    }
  }
  return ids;
}

export function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, "");
  if (/^[\da-f]{3}$/i.test(hex)) return `#${hex.split("").map((digit) => digit + digit).join("").toLowerCase()}`;
  return /^[\da-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
}

export function recentPalette(colors: readonly string[], color: string): string[] {
  return [color, ...colors.filter((item) => item !== color)].slice(0, 5);
}
