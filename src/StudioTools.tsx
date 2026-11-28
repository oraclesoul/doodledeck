import { useEffect, useRef, useState } from "react";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { ArrowUpRight, Check, Circle, Diamond, Eraser, Frame, Hand, ImagePlus, Library, LockKeyhole, Minus, MousePointer2, Palette, Pencil, Shapes, SlidersHorizontal, Sparkles, Square, Type, UnlockKeyhole, X } from "lucide-react";
import { normalizeHex, recentPalette, styleTargetIds } from "./editorStyles";
import type { StylePatch } from "./editorStyles";

const COLORS = [
  ["Midnight", "#24283b"], ["Slate", "#64748b"], ["White", "#ffffff"], ["Lavender", "#8b5cf6"], ["Ocean", "#3b82f6"],
  ["Coral", "#fb7185"], ["Tangerine", "#f97316"], ["Sunshine", "#facc15"], ["Mint", "#34d399"], ["Lagoon", "#06b6d4"],
  ["Blush", "#ffe4e6"], ["Peach", "#ffedd5"], ["Butter", "#fef9c3"], ["Seafoam", "#d1fae5"], ["Lilac", "#ede9fe"],
] as const;

const SHAPES = [
  { type: "rectangle", label: "Rectangle", Icon: Square, shortcut: "R" },
  { type: "ellipse", label: "Ellipse", Icon: Circle, shortcut: "O" },
  { type: "diamond", label: "Diamond", Icon: Diamond, shortcut: "D" },
  { type: "line", label: "Line", Icon: Minus, shortcut: "L" },
  { type: "frame", label: "Frame", Icon: Frame, shortcut: "F" },
  { type: "laser", label: "Laser pointer", Icon: Sparkles, shortcut: "K" },
] as const;

const TOOLS = [
  { type: "selection", label: "Select", Icon: MousePointer2, shortcut: "V" },
  { type: "freedraw", label: "Draw", Icon: Pencil, shortcut: "P" },
  { type: "text", label: "Text", Icon: Type, shortcut: "T" },
  { type: "arrow", label: "Arrow", Icon: ArrowUpRight, shortcut: "A" },
  { type: "image", label: "Image", Icon: ImagePlus, shortcut: "9" },
  { type: "eraser", label: "Erase", Icon: Eraser, shortcut: "E" },
  { type: "hand", label: "Pan", Icon: Hand, shortcut: "H" },
] as const;

function readControls(elements: readonly ExcalidrawElement[], state: AppState) {
  const selected = elements.filter((element) => !element.isDeleted && (state.selectedElementIds[element.id] || element.id === state.editingTextElement?.id));
  function common<K extends keyof StylePatch>(key: K, fallback: ExcalidrawElement[K]): ExcalidrawElement[K] | null {
    if (!selected.length) return fallback;
    const value = selected[0][key];
    return selected.every((element) => element[key] === value) ? value : null;
  }
  return {
    tool: state.activeTool.type,
    locked: state.activeTool.locked,
    selection: selected.length,
    ink: common("strokeColor", state.currentItemStrokeColor),
    fill: common("backgroundColor", state.currentItemBackgroundColor),
    paper: state.viewBackgroundColor,
    width: common("strokeWidth", state.currentItemStrokeWidth),
    opacity: common("opacity", state.currentItemOpacity),
    roughness: common("roughness", state.currentItemRoughness),
    fillStyle: common("fillStyle", state.currentItemFillStyle),
  };
}

type Props = {
  api: ExcalidrawImperativeAPI;
  details: boolean;
  onDetails: (value: boolean) => void;
  initialRecentColors: string[];
  onRecentColors: (colors: string[]) => Promise<void>;
};

export default function StudioTools({ api, details, onDetails, initialRecentColors, onRecentColors }: Props) {
  const [controls, setControls] = useState(() => readControls(api.getSceneElements(), api.getAppState()));
  const [paletteOpen, setPaletteOpen] = useState(() => matchMedia("(min-width: 900px)").matches);
  const [shapeMenu, setShapeMenu] = useState(false);
  const [target, setTarget] = useState<"ink" | "fill" | "paper">("ink");
  const [recent, setRecent] = useState(initialRecentColors);
  const [hex, setHex] = useState("");
  const [invalidHex, setInvalidHex] = useState(false);
  const popover = useRef<HTMLDivElement>(null);
  const shapeTrigger = useRef<HTMLButtonElement>(null);
  const color = controls[target];

  useEffect(() => api.onChange((elements, state) => {
    const next = readControls(elements, state);
    setControls((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
  }), [api]);

  useEffect(() => {
    setHex(color === "transparent" || color === null ? "" : color);
    setInvalidHex(false);
  }, [color, target]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (shapeMenu) shapeTrigger.current?.focus();
        setShapeMenu(false);
        setPaletteOpen(false);
      }
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !popover.current?.contains(event.target) && !shapeTrigger.current?.contains(event.target)) setShapeMenu(false);
    };
    document.addEventListener("keydown", close, true);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", close, true);
      document.removeEventListener("pointerdown", outside);
    };
  }, [shapeMenu]);

  function applyStyle(patch: StylePatch) {
    const state = api.getAppState();
    const elements = api.getSceneElementsIncludingDeleted();
    const ids = styleTargetIds(elements, state, patch.strokeColor !== undefined || patch.opacity !== undefined);
    api.updateScene({
      elements: elements.map((element) => !element.isDeleted && ids.has(element.id) ? newElementWith(element, patch) : element),
      appState: {
        currentItemStrokeColor: patch.strokeColor ?? state.currentItemStrokeColor,
        currentItemBackgroundColor: patch.backgroundColor ?? state.currentItemBackgroundColor,
        currentItemStrokeWidth: patch.strokeWidth ?? state.currentItemStrokeWidth,
        currentItemOpacity: patch.opacity ?? state.currentItemOpacity,
        currentItemRoughness: patch.roughness ?? state.currentItemRoughness,
        currentItemFillStyle: patch.fillStyle ?? state.currentItemFillStyle,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  }

  function chooseColor(value: string) {
    if (target === "paper") {
      api.updateScene({ appState: { viewBackgroundColor: value }, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    } else {
      applyStyle(target === "ink" ? { strokeColor: value } : { backgroundColor: value });
    }
    if (value !== "transparent") {
      const next = recentPalette(recent, value);
      setRecent(next);
      void onRecentColors(next);
    }
    setInvalidHex(false);
  }

  function commitHex() {
    const normalized = normalizeHex(hex);
    if (!normalized) { setInvalidHex(true); return; }
    chooseColor(normalized);
    setHex(normalized);
  }

  function chooseTool(type: (typeof TOOLS)[number]["type"] | (typeof SHAPES)[number]["type"]) {
    api.setActiveTool({ type });
    setShapeMenu(false);
  }

  const shapeActive = SHAPES.some((shape) => shape.type === controls.tool);
  const ActiveShape = SHAPES.find((shape) => shape.type === controls.tool)?.Icon ?? Shapes;

  return <>
    <div className="creative-dock" role="toolbar" aria-label="Drawing tools">
      {TOOLS.slice(0, 2).map(({ type, label, Icon, shortcut }) => <button className={`dock-tool ${controls.tool === type ? "active" : ""}`} key={type} onClick={() => chooseTool(type)} aria-label={label} aria-pressed={controls.tool === type} title={`${label} (${shortcut})`}><Icon size={25} strokeWidth={1.8} /><span>{label}</span></button>)}
      <div className="shape-picker">
        <button ref={shapeTrigger} className={`dock-tool ${shapeActive ? "active" : ""}`} onClick={() => setShapeMenu((value) => !value)} aria-label="Choose shape" aria-expanded={shapeMenu} aria-controls="shape-chooser"><ActiveShape size={25} strokeWidth={1.8} /><span>Shapes</span><i className="dock-dot" /></button>
      </div>
      {TOOLS.slice(2).map(({ type, label, Icon, shortcut }) => <button className={`dock-tool ${controls.tool === type ? "active" : ""}`} key={type} onClick={() => chooseTool(type)} aria-label={label} aria-pressed={controls.tool === type} title={`${label} (${shortcut})`}><Icon size={25} strokeWidth={1.8} /><span>{label}</span></button>)}
      <span className="dock-divider" />
      <button className={`dock-tool color-tool ${paletteOpen ? "active" : ""}`} onClick={() => { setPaletteOpen((value) => !value); onDetails(false); }} aria-label="Colors and style" aria-expanded={paletteOpen}><Palette size={25} strokeWidth={1.8} /><span>Colors</span><i style={{ background: controls.ink ?? "#8b5cf6" }} /></button>
      <button className="dock-tool" onClick={() => { setPaletteOpen(false); onDetails(false); api.toggleSidebar({ name: "default", tab: "library" }); }} aria-label="Shape library" title="Your shape library"><Library size={25} strokeWidth={1.8} /><span>Library</span></button>
    </div>

    {shapeMenu && <div className="shape-popover" id="shape-chooser" ref={popover} role="group" aria-label="Choose a shape">
      <div className="popover-heading"><span>Build something good.</span><button className="icon-button" onClick={() => { setShapeMenu(false); shapeTrigger.current?.focus(); }} aria-label="Close shape chooser"><X size={18} /></button></div>
      <div className="shape-grid">{SHAPES.map(({ type, label, Icon, shortcut }) => <button key={type} className={controls.tool === type ? "active" : ""} onClick={() => chooseTool(type)} aria-label={label} aria-pressed={controls.tool === type}><Icon size={28} strokeWidth={1.6} /><span>{label}</span><kbd>{shortcut}</kbd></button>)}</div>
      <p>Pick a shape, then drag anywhere on the canvas.</p>
    </div>}

    {paletteOpen ? <section className="color-studio" aria-label="Color studio">
      <div className="color-studio-heading"><div><span className="eyebrow">YOUR CREATIVE TOOLKIT</span><h2>Make it yours<span>.</span></h2></div><button className="icon-button" onClick={() => setPaletteOpen(false)} aria-label="Close color studio"><X size={19} /></button></div>
      <p className="selection-context">{controls.selection ? `Styling ${controls.selection} selected ${controls.selection === 1 ? "element" : "elements"}` : "Set the style for your next idea."}</p>
      <div className="color-targets" role="group" aria-label="Color target">{(["ink", "fill", "paper"] as const).map((item) => <button key={item} className={target === item ? "active" : ""} aria-pressed={target === item} onClick={() => setTarget(item)}><span className={`target-dot ${controls[item] === "transparent" ? "transparent-color" : ""}`} style={{ backgroundColor: controls[item] === "transparent" ? undefined : controls[item] ?? undefined }} />{item === "paper" ? "Canvas" : item === "ink" ? "Ink" : "Fill"}</button>)}</div>
      <div className="color-swatches">{COLORS.map(([name, value]) => <button key={value} style={{ backgroundColor: value }} className={color?.toLowerCase() === value ? "chosen" : ""} aria-label={`${name} ${value}`} aria-pressed={color?.toLowerCase() === value} title={name} onClick={() => chooseColor(value)}>{color?.toLowerCase() === value && <Check size={20} color={["#24283b", "#64748b", "#8b5cf6", "#3b82f6"].includes(value) ? "#fff" : "#24283b"} />}</button>)}</div>
      {target === "fill" && <button className={`no-fill ${color === "transparent" ? "active" : ""}`} onClick={() => chooseColor("transparent")} aria-pressed={color === "transparent"}><span className="transparent-color" />No fill · keep it open</button>}
      <div className="custom-color"><label className="native-color" title="Open full color picker"><input type="color" aria-label="Custom color picker" value={normalizeHex(color ?? "") ?? "#8b5cf6"} onChange={(event) => chooseColor(event.target.value)} /><Palette size={18} /></label><label className="hex-color"><span>{color === null ? "MIXED COLORS" : "CUSTOM HEX"}</span><input aria-label="Hex color" value={hex} placeholder="#8b5cf6" maxLength={7} onChange={(event) => { setHex(event.target.value); setInvalidHex(false); }} onKeyDown={(event) => { if (event.key === "Enter") commitHex(); }} aria-invalid={invalidHex} /></label><button className="apply-color" onClick={commitHex} aria-label="Apply hex color"><Check size={18} /></button></div>
      {invalidHex && <p className="color-error" role="alert">Enter a valid color, like #8b5cf6 or #abc.</p>}
      {recent.length > 0 && <div className="recent-colors"><span>Recently used</span><div>{recent.map((value) => <button key={value} style={{ backgroundColor: value }} aria-label={`Recent color ${value}`} title={value} onClick={() => chooseColor(value)} />)}</div></div>}
      {target !== "paper" && <div className="style-options">
        <div className="style-row"><span>Line weight</span><div className="weight-options">{[1, 2, 4, 8].map((width) => <button key={width} aria-label={`${width}px line weight`} className={controls.width === width ? "active" : ""} aria-pressed={controls.width === width} onClick={() => applyStyle({ strokeWidth: width })}><i style={{ height: width }} /></button>)}</div></div>
        <label className="opacity-control"><span>Opacity <strong>{controls.opacity === null ? "Mixed" : `${controls.opacity}%`}</strong></span><input type="range" aria-label="Element opacity" min={0} max={100} step={5} value={controls.opacity ?? 100} onChange={(event) => applyStyle({ opacity: Number(event.target.value) })} /></label>
        <div className="style-row"><span>Finish</span><div className="finish-options"><button className={controls.roughness === 0 ? "active" : ""} aria-pressed={controls.roughness === 0} onClick={() => applyStyle({ roughness: 0 })}>Clean</button><button className={controls.roughness !== null && controls.roughness > 0 ? "active" : ""} aria-pressed={controls.roughness !== null && controls.roughness > 0} onClick={() => applyStyle({ roughness: 1 })}>Sketch</button></div></div>
        {target === "fill" && <div className="style-row"><span>Fill style</span><div className="finish-options"><button className={controls.fillStyle === "solid" ? "active" : ""} aria-pressed={controls.fillStyle === "solid"} onClick={() => applyStyle({ fillStyle: "solid" })}>Solid</button><button className={controls.fillStyle === "hachure" ? "active" : ""} aria-pressed={controls.fillStyle === "hachure"} onClick={() => applyStyle({ fillStyle: "hachure" })}>Shaded</button></div></div>}
      </div>}
      <div className="toolkit-footer"><button onClick={() => { onDetails(!details); setPaletteOpen(false); }}><SlidersHorizontal size={16} />More settings</button><button aria-label="Keep drawing tool active" aria-pressed={controls.locked} title="Keep the selected tool active after drawing (Q)" onClick={() => api.updateScene({ appState: { activeTool: { ...api.getAppState().activeTool, locked: !controls.locked } } })}>{controls.locked ? <LockKeyhole size={17} /> : <UnlockKeyhole size={17} />}</button></div>
    </section> : !details && <button className="color-studio-pill" onClick={() => { setPaletteOpen(true); onDetails(false); }} aria-label="Open color studio"><span style={{ background: controls.ink ?? "#8b5cf6" }} /><Palette size={18} />Make it yours<Sparkles size={15} /></button>}
    {details && <button className="close-details button" onClick={() => onDetails(false)}><X size={16} />Close advanced settings</button>}
  </>;
}
