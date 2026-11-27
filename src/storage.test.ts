import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { newDrawing, sceneFingerprint, storage } from "./storage";
import type { Scene } from "./storage";
import type { AppState, BinaryFileData } from "@excalidraw/excalidraw/types";

describe("browser-local drawing storage", () => {
  it("creates distinct drawing identities", () => {
    expect(newDrawing().id).not.toBe(newDrawing().id);
  });

  it("round-trips drawings, embedded image data, and viewport without servers", async () => {
    const drawing = newDrawing();
    drawing.title = "A persistent idea";
    drawing.scene = {
      elements: [],
      appState: {
        viewBackgroundColor: "#fff",
        scrollX: 42,
        scrollY: -10,
        zoom: { value: 1.2 as AppState["zoom"]["value"] },
        gridSize: 20,
        gridStep: 5,
        gridModeEnabled: true,
      },
      files: {
        image: { id: "image" as BinaryFileData["id"], dataURL: "data:image/png;base64,aGVsbG8=" as BinaryFileData["dataURL"], mimeType: "image/png", created: 100 },
      },
    };
    await storage.save(drawing);
    expect((await storage.list()).find((item) => item.id === drawing.id)).toEqual(drawing);
    drawing.title = "Renamed idea";
    await storage.save(drawing);
    expect((await storage.list()).find((item) => item.id === drawing.id)?.title).toBe("Renamed idea");
    await storage.remove(drawing.id);
    expect((await storage.list()).some((item) => item.id === drawing.id)).toBe(false);
  });

  it("persists active drawing, theme, and personal library", async () => {
    const settings = { activeId: "my-sketch", theme: "dark" as const, libraryItems: [] };
    await storage.saveSettings(settings);
    expect(await storage.settings()).toEqual(settings);
  });

  it("ignores editor-only rerenders while detecting viewport and file changes", () => {
    const scene: Scene = {
      elements: [],
      files: {},
      appState: { viewBackgroundColor: "#fff", scrollX: 0, scrollY: 0, zoom: { value: 1 as AppState["zoom"]["value"] }, gridSize: 20, gridStep: 5, gridModeEnabled: false },
    };
    expect(sceneFingerprint(structuredClone(scene))).toBe(sceneFingerprint(scene));
    expect(sceneFingerprint({ ...scene, appState: { ...scene.appState, scrollX: 40 } })).not.toBe(sceneFingerprint(scene));
    expect(sceneFingerprint({ ...scene, appState: { ...scene.appState, gridModeEnabled: true } })).not.toBe(sceneFingerprint(scene));
  });
});
