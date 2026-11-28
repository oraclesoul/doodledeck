import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState, BinaryFiles, LibraryItems } from "@excalidraw/excalidraw/types";

export type Scene = {
  elements: readonly ExcalidrawElement[];
  appState: Pick<AppState, "viewBackgroundColor" | "scrollX" | "scrollY" | "zoom" | "gridSize" | "gridStep" | "gridModeEnabled">;
  files: BinaryFiles;
};

export type Drawing = {
  id: string;
  title: string;
  updatedAt: number;
  scene: Scene | null;
};

export type Settings = {
  activeId?: string;
  theme?: "light" | "dark";
  libraryItems?: LibraryItems;
  recentColors?: string[];
};

let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("doodledeck", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("drawings", { keyPath: "id" });
        request.result.createObjectStore("settings");
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          database = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => { database = undefined; reject(request.error); };
      request.onblocked = () => {
        database = undefined;
        reject(new Error("Close other DoodleDeck tabs to finish opening local storage."));
      };
    });
  }
  return database;
}

async function transaction<T>(
  storeName: "drawings" | "settings",
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? request.error ?? new Error("Local storage transaction failed."));
    tx.onerror = () => reject(tx.error ?? request.error ?? new Error("Could not access local storage."));
  });
}

export const storage = {
  list: () => transaction<Drawing[]>("drawings", "readonly", (store) => store.getAll()),
  save: (drawing: Drawing) => transaction("drawings", "readwrite", (store) => store.put(drawing)),
  remove: (id: string) => transaction("drawings", "readwrite", (store) => store.delete(id)),
  settings: () => transaction<Settings | undefined>("settings", "readonly", (store) => store.get("preferences")),
  saveSettings: (settings: Settings) => transaction("settings", "readwrite", (store) => store.put(settings, "preferences")),
};

export function newDrawing(): Drawing {
  return { id: crypto.randomUUID(), title: "Untitled sketch", updatedAt: Date.now(), scene: null };
}

export function captureScene(
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles,
): Scene {
  return {
    elements,
    files,
    appState: {
      viewBackgroundColor: appState.viewBackgroundColor,
      scrollX: appState.scrollX,
      scrollY: appState.scrollY,
      zoom: appState.zoom,
      gridSize: appState.gridSize,
      gridStep: appState.gridStep,
      gridModeEnabled: appState.gridModeEnabled,
    },
  };
}

export function sceneFingerprint(scene: Scene): string {
  return JSON.stringify([
    scene.elements.map((element) => [element.id, element.version, element.versionNonce, element.index, element.isDeleted]),
    scene.appState,
    Object.keys(scene.files).sort(),
  ]);
}
