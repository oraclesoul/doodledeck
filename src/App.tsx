import { useCallback, useEffect, useRef, useState } from "react";
import { Excalidraw, MainMenu, WelcomeScreen, exportToBlob, exportToSvg, serializeAsJSON } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, ExcalidrawProps, LibraryItems } from "@excalidraw/excalidraw/types";
import { ArrowDownToLine, Check, ChevronDown, Eye, EyeOff, FolderOpen, Grid2X2, Maximize, Minus, Moon, Pencil, Plus, Search, ShieldCheck, Sun, Trash2, X } from "lucide-react";
import { captureScene, newDrawing, sceneFingerprint, storage } from "./storage";
import type { Drawing, Scene, Settings } from "./storage";
import StudioTools from "./StudioTools";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [active, setActive] = useState<Drawing | null>(null);
  const activeRef = useRef<Drawing | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const prefs = useRef<Settings>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Saved on this device");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [hidden, setHidden] = useState(false);
  const [gallery, setGallery] = useState(false);
  const [query, setQuery] = useState("");
  const [exportMenu, setExportMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(false);
  const [details, setDetails] = useState(false);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const fingerprint = useRef("");

  const report = useCallback((cause: unknown) => {
    console.error("DoodleDeck:", cause);
    setError(errorMessage(cause));
    setStatus("Not saved — export a backup");
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [saved, settings] = await Promise.all([storage.list(), storage.settings()]);
        if (cancelled) return;
        prefs.current = settings ?? {};
        setTheme(settings?.theme ?? "light");
        const selected = saved.find((item) => item.id === settings?.activeId) ?? saved.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? newDrawing();
        if (!saved.length) await storage.save(selected);
        if (cancelled) return;
        setDrawings(saved.length ? saved : [selected]);
        activeRef.current = selected;
        sceneRef.current = selected.scene;
        setActive(selected);
      } catch (cause) {
        if (!cancelled) report(cause);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [report]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const current = activeRef.current;
    if (!current || revision.current === savedRevision.current) return;
    const savingRevision = revision.current;
    const drawing: Drawing = { ...current, scene: sceneRef.current, updatedAt: Date.now() };
    await storage.save(drawing);
    savedRevision.current = savingRevision;
    if (activeRef.current?.id === drawing.id) {
      activeRef.current = drawing;
      setStatus(revision.current === savingRevision ? "Saved on this device" : "Saving…");
    }
    setDrawings((items) => items.map((item) => item.id === drawing.id ? drawing : item));
  }, []);

  useEffect(() => {
    const save = () => { void flush().catch(report); };
    const visibility = () => { if (document.visibilityState === "hidden") save(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (revision.current !== savedRevision.current) {
        save();
        event.preventDefault();
      }
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", save);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", save);
      window.removeEventListener("beforeunload", beforeUnload);
      clearTimeout(timer.current);
    };
  }, [flush, report]);

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setGallery(false);
        setExportMenu(false);
        setHelp(false);
        setDetails(false);
        setHidden(false);
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
        event.preventDefault();
        setHidden((value) => !value);
      }
    };
    document.addEventListener("keydown", keyboard, true);
    return () => document.removeEventListener("keydown", keyboard, true);
  }, []);

  const onChange: NonNullable<ExcalidrawProps["onChange"]> = useCallback((elements, appState, files) => {
    const scene = captureScene(elements, appState, files);
    sceneRef.current = scene;
    setZoom(appState.zoom.value);
    setGrid(appState.gridModeEnabled);
    const nextFingerprint = sceneFingerprint(scene);
    if (nextFingerprint === fingerprint.current) return;
    fingerprint.current = nextFingerprint;
    revision.current += 1;
    setStatus("Saving…");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush().catch(report); }, 350);
  }, [flush, report]);

  async function savePreferences(changes: Partial<Settings>) {
    prefs.current = { ...prefs.current, ...changes };
    await storage.saveSettings(prefs.current);
  }

  async function selectDrawing(drawing: Drawing, create = false) {
    if (busy) return;
    setBusy(true);
    try {
      await flush();
      if (create) await storage.save(drawing);
      await savePreferences({ activeId: drawing.id });
      if (create) setDrawings((items) => [...items, drawing]);
      revision.current = 0;
      savedRevision.current = 0;
      fingerprint.current = "";
      activeRef.current = drawing;
      sceneRef.current = drawing.scene;
      setApi(null);
      setActive(drawing);
      setGallery(false);
      setStatus("Saved on this device");
    } catch (cause) { report(cause); }
    finally { setBusy(false); }
  }

  async function deleteDrawing(drawing: Drawing) {
    if (!confirm(`Delete “${drawing.title}” from this browser? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await flush();
      const remaining = drawings.filter((item) => item.id !== drawing.id);
      if (activeRef.current?.id === drawing.id) {
        const next = remaining[0] ?? newDrawing();
        if (!remaining.length) {
          await storage.save(next);
          remaining.push(next);
        }
        await savePreferences({ activeId: next.id });
        revision.current = 0;
        savedRevision.current = 0;
        fingerprint.current = "";
        activeRef.current = next;
        sceneRef.current = next.scene;
        setApi(null);
        setActive(next);
      }
      await storage.remove(drawing.id);
      setDrawings(remaining);
    } catch (cause) { report(cause); }
    finally { setBusy(false); }
  }

  function rename(title: string) {
    if (!activeRef.current) return;
    const drawing = { ...activeRef.current, title };
    activeRef.current = drawing;
    setActive(drawing);
    revision.current += 1;
    setStatus("Saving…");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush().catch(report); }, 350);
  }

  async function exportDrawing(format: "png" | "svg" | "excalidraw") {
    if (!api) return;
    try {
      const elements = api.getSceneElements();
      const appState = api.getAppState();
      const files = api.getFiles();
      const name = (activeRef.current?.title.trim() || "Untitled sketch").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-");
      if (format === "excalidraw") {
        download(new Blob([serializeAsJSON(api.getSceneElementsIncludingDeleted(), appState, files, "local")], { type: "application/json" }), `${name}.excalidraw`);
      } else if (format === "png") {
        if (!elements.length) throw new Error("Draw something first, then export an image.");
        const blob = await exportToBlob({ elements, appState: { ...appState, exportBackground: true, exportEmbedScene: true }, files, mimeType: "image/png" });
        download(blob, `${name}.png`);
      } else {
        if (!elements.length) throw new Error("Draw something first, then export an image.");
        const svg = await exportToSvg({ elements, appState: { ...appState, exportBackground: true, exportEmbedScene: true }, files });
        download(new Blob([svg.outerHTML], { type: "image/svg+xml" }), `${name}.svg`);
      }
      setExportMenu(false);
    } catch (cause) {
      console.error("DoodleDeck export:", cause);
      setError(errorMessage(cause));
    }
  }

  function changeZoom(value: number) {
    if (!api) return;
    const state = api.getAppState();
    const next = Math.min(30, Math.max(0.1, value));
    const centerX = state.width / 2;
    const centerY = state.height / 2;
    api.updateScene({ appState: {
      zoom: { value: next as typeof state.zoom.value },
      scrollX: state.scrollX + centerX / next - centerX / state.zoom.value,
      scrollY: state.scrollY + centerY / next - centerY / state.zoom.value,
    } });
  }

  async function switchTheme() {
    const next = theme === "light" ? "dark" : "light";
    try {
      await savePreferences({ theme: next });
      setTheme(next);
    } catch (cause) { report(cause); }
  }

  async function onLibraryChange(libraryItems: LibraryItems) {
    try { await savePreferences({ libraryItems }); }
    catch (cause) { report(cause); }
  }

  async function onRecentColors(recentColors: string[]) {
    try { await savePreferences({ recentColors }); }
    catch (cause) { report(cause); }
  }

  if (loading || !active) {
    return <main className="startup"><div className="brand-icon"><Pencil /></div><h1>DoodleDeck</h1><p>{loading ? "Opening your private studio…" : "Local storage is unavailable."}</p>{error && <><p role="alert">{error}</p><button onClick={() => location.reload()}>Try again</button><p>Allow browser storage and try a regular browser window.</p></>}</main>;
  }

  return (
    <main className={`studio ${theme} ${hidden ? "is-focused" : ""} ${details ? "show-details" : ""}`}>
      <div className="drawing-surface">
        <Excalidraw
          key={active.id}
          excalidrawAPI={setApi}
          initialData={{ ...(active.scene ?? {}), libraryItems: prefs.current.libraryItems ?? [] }}
          onChange={onChange}
          onLibraryChange={onLibraryChange}
          handleKeyboardGlobally
          theme={theme}
          name={active.title || "Untitled sketch"}
          aiEnabled={false}
          validateEmbeddable={false}
          UIOptions={{ canvasActions: { toggleTheme: false, export: false } }}
        >
          <MainMenu>
            <MainMenu.DefaultItems.LoadScene />
            <MainMenu.DefaultItems.SaveToActiveFile />
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.Separator />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.CommandPalette />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
            <MainMenu.Separator />
            <MainMenu.Item onSelect={() => setHelp(true)} icon={<ShieldCheck size={16} />}>About this private studio</MainMenu.Item>
            <MainMenu.DefaultItems.Help />
          </MainMenu>
          <WelcomeScreen>
            <WelcomeScreen.Center>
              <div className="welcome">
                <span className="eyebrow">A LITTLE SPACE FOR BIG IDEAS</span>
                <h1>Make room for<br /><em>your imagination.</em></h1>
                <p>Sketch a thought. Map a plan. Make a happy mess.<br />Your canvas is yours, and it stays right here.</p>
                <div className="welcome-hint"><Pencil size={18} /> Your next idea starts with a tool below</div>
              </div>
            </WelcomeScreen.Center>
          </WelcomeScreen>
        </Excalidraw>
      </div>

      {!hidden && <header className="studio-header">
        <div className="header-left">
          <div className="traffic-lights" aria-hidden="true"><i /><i /><i /></div>
          <div className="brand-icon"><Pencil size={18} /></div>
          <span className="brand-name">DoodleDeck<span>YOUR PRIVATE STUDIO</span></span>
          <span className="header-divider" />
          <button className="button subtle" onClick={() => { void flush().then(() => setGallery(true)).catch(report); }} title="Open your drawings"><FolderOpen size={17} /><span>My drawings</span></button>
        </div>
        <div className="document-heading">
          <input aria-label="Drawing title" value={active.title} onChange={(event) => rename(event.target.value)} onBlur={() => { if (!activeRef.current?.title.trim()) rename("Untitled sketch"); }} maxLength={100} />
          <span className="save-status" role="status"><span className={status.startsWith("Saved") ? "save-dot" : "save-dot pending"} />{status}</span>
        </div>
        <div className="header-right">
          <button className="icon-button" onClick={() => void switchTheme()} title={theme === "light" ? "Use dark theme" : "Use light theme"} aria-label="Toggle theme">{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
          <button className="icon-button" onClick={() => setHidden(true)} title="Hide toolbars (Ctrl/Cmd + \\)" aria-label="Hide toolbars"><EyeOff size={18} /></button>
          <div className="export-wrapper">
            <button className="button primary" onClick={() => setExportMenu((value) => !value)} aria-label="Export" aria-expanded={exportMenu}><ArrowDownToLine size={16} /><span>Export</span><ChevronDown size={13} /></button>
            {exportMenu && <><button className="menu-dismiss" aria-label="Close export menu" onClick={() => setExportMenu(false)} /><div className="export-menu"><span className="eyebrow">TAKE YOUR IDEAS WITH YOU</span><button onClick={() => void exportDrawing("png")}>PNG image <span>Ready to share</span></button><button onClick={() => void exportDrawing("svg")}>SVG vector <span>Crisp at any size</span></button><button onClick={() => void exportDrawing("excalidraw")}>Editable drawing <span>Local backup · .excalidraw</span></button></div></>}
          </div>
        </div>
      </header>}

      {!hidden && api && <StudioTools key={active.id} api={api} details={details} onDetails={(value) => { setDetails(value); api.updateScene({ appState: { openMenu: value ? "shape" : null } }); }} initialRecentColors={prefs.current.recentColors ?? []} onRecentColors={onRecentColors} />}

      <div className="canvas-controls" aria-label="Canvas controls">
        <button className="icon-button restore-button" onClick={() => setHidden((value) => !value)} aria-label={hidden ? "Show toolbars" : "Hide toolbars"} title={hidden ? "Show toolbars (Esc)" : "Focus mode"}>{hidden ? <Eye size={17} /> : <EyeOff size={17} />}</button>
        <span className="control-divider" />
        <button className="icon-button" onClick={() => changeZoom(zoom / 1.2)} aria-label="Zoom out"><Minus size={17} /></button>
        <button className="zoom-value" onClick={() => changeZoom(1)} title="Reset zoom to 100%" aria-label={`Reset zoom, currently ${Math.round(zoom * 100)} percent`}>{Math.round(zoom * 100)}%</button>
        <button className="icon-button" onClick={() => changeZoom(zoom * 1.2)} aria-label="Zoom in"><Plus size={17} /></button>
        <span className="control-divider" />
        <button className="icon-button" onClick={() => api?.scrollToContent(api.getSceneElements(), { fitToViewport: true, viewportZoomFactor: 0.85 })} aria-label="Fit drawing to screen" title="Fit to screen"><Maximize size={16} /></button>
        {!hidden && <button className={`icon-button ${grid ? "selected" : ""}`} onClick={() => api?.updateScene({ appState: { gridModeEnabled: !grid } })} aria-label="Toggle grid" aria-pressed={grid} title="Toggle grid"><Grid2X2 size={16} /></button>}
      </div>
      {!hidden && <footer className="studio-footer"><button onClick={() => setHelp(true)}><ShieldCheck size={14} />Local by design. Yours by default.</button><span><kbd>Space</kbd> to pan <span className="footer-separator">·</span> <kbd>?</kbd> for shortcuts</span></footer>}

      {gallery && <div className="modal-backdrop" onClick={() => setGallery(false)}><section className="gallery modal" role="dialog" aria-modal="true" aria-label="My drawings" onClick={(event) => event.stopPropagation()}>
        <div className="modal-heading"><div><span className="eyebrow">YOUR LITTLE COLLECTION</span><h2>My drawings<span>{drawings.length}</span></h2></div><button className="icon-button" onClick={() => setGallery(false)} aria-label="Close drawings"><X size={20} /></button></div>
        <div className="gallery-actions"><label className="search-field"><Search size={17} /><input autoFocus aria-label="Search drawings" placeholder="Find a sketch…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><button className="button primary" disabled={busy} onClick={() => void selectDrawing(newDrawing(), true)}><Plus size={17} />New drawing</button></div>
        <div className="drawing-list">{drawings.filter((drawing) => drawing.title.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.updatedAt - a.updatedAt).map((drawing) => <div className={`drawing-card ${active.id === drawing.id ? "active" : ""}`} key={drawing.id}>
          <button disabled={busy} onClick={() => void selectDrawing(drawing)}><div className="sketch-preview"><Pencil size={26} /><span>{drawing.scene?.elements.filter((element) => !element.isDeleted).length ?? 0} elements</span></div><div className="sketch-details"><strong>{drawing.title || "Untitled sketch"}</strong><span>{new Date(drawing.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span></div>{active.id === drawing.id && <Check size={16} />}</button>
          <button className="icon-button delete-drawing" disabled={busy} onClick={() => void deleteDrawing(drawing)} aria-label={`Delete ${drawing.title}`}><Trash2 size={16} /></button>
        </div>)}</div>
        {!drawings.some((drawing) => drawing.title.toLowerCase().includes(query.toLowerCase())) && <p className="empty-list">No sketches match your search.</p>}
        <p className="gallery-note"><ShieldCheck size={14} />Stored in this browser only. Export backups before clearing browser data.</p>
      </section></div>}

      {help && <div className="modal-backdrop" onClick={() => setHelp(false)}><section className="modal about-modal" role="dialog" aria-modal="true" aria-label="About DoodleDeck" onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div className="brand-icon"><Pencil /></div><button autoFocus className="icon-button" onClick={() => setHelp(false)} aria-label="Close about"><X size={20} /></button></div><span className="eyebrow">LESS CHROME. MORE CANVAS.</span><h2>A home for your<br />next great idea.</h2><p>DoodleDeck is your private drawing studio, powered by the open-source Excalidraw engine. Shapes, arrows, freehand, text, images, frames, libraries, layers, and exports — without an account.</p><div className="privacy-box"><ShieldCheck size={20} /><div><strong>Your drawings never go to our servers.</strong><p>Drawings, images, and your library are saved in this browser’s IndexedDB. Other devices and browsers cannot see them. Clearing site data removes them. Export editable backups to keep them safe.</p></div></div><p>Collaboration, cloud sharing, and AI services are intentionally not included. External links and browsing community libraries leave this website.</p><p className="about-shortcuts"><kbd>Ctrl/Cmd + \</kbd> focus mode <br /><kbd>Esc</kbd> show toolbars <br /><kbd>Space + drag</kbd> pan the canvas</p><button className="button primary" onClick={() => setHelp(false)}>Back to making things</button></section></div>}

      {error && <aside className="error-banner" role="alert"><div><strong>Something needs your attention</strong><p>{error} If storage is full or blocked, export your drawing before leaving.</p></div><button className="icon-button" onClick={() => setError("")} aria-label="Dismiss error"><X size={18} /></button></aside>}
    </main>
  );
}
