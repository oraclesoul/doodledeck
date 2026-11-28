import { describe, expect, it } from "vitest";
import { normalizeHex, recentPalette, styleTargetIds } from "./editorStyles";

describe("custom drawing controls", () => {
  it("normalizes custom colors without accepting invalid values", () => {
    expect(normalizeHex(" #AbC ")).toBe("#aabbcc");
    expect(normalizeHex("8B5CF6")).toBe("#8b5cf6");
    for (const invalid of ["", "red", "#12", "#gggggg", "#12345678"]) expect(normalizeHex(invalid)).toBeNull();
  });

  it("keeps five unique recent colors in most-recent order", () => {
    expect(recentPalette(["#111111", "#222222"], "#222222")).toEqual(["#222222", "#111111"]);
    expect(recentPalette(["a", "b", "c", "d", "e"], "f")).toEqual(["f", "a", "b", "c", "d"]);
  });

  it("styles selected containers and their text, but not connected arrows or deleted elements", () => {
    const elements = [
      { id: "box", isDeleted: false, boundElements: [{ id: "label", type: "text" as const }, { id: "arrow", type: "arrow" as const }] },
      { id: "label", isDeleted: false, boundElements: null },
      { id: "arrow", isDeleted: false, boundElements: null },
      { id: "deleted", isDeleted: true, boundElements: null },
    ];
    const state = { selectedElementIds: { box: true as const, deleted: true as const }, editingTextElement: null };
    expect([...styleTargetIds(elements, state, true)]).toEqual(["box", "label"]);
    expect([...styleTargetIds(elements, state, false)]).toEqual(["box"]);
  });
});
