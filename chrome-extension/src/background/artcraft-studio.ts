const BRIDGE_BASE_URL = 'http://127.0.0.1:3007';
const SETTINGS_STORAGE_KEY = 'artcraftLiveDrawSettings';

export interface LiveDrawSettings {
  enabled: boolean;
  delayMs: number;
  autoZoomFit: boolean;
  autoPreview: boolean;
}

export type SplitMode = 'studio-42' | 'half-50' | 'dual-tab' | 'restore';

export interface ScreenWorkArea {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
}

export interface StudioPreviewState {
  online: boolean;
  mode: 'bridge' | 'standalone';
  status: 'idle' | 'drawing' | 'offline';
  label: string;
  step: number;
  total: number;
  currentLayer: string;
  delayMs: number;
  previewVersion: number;
  hasPreview: boolean;
  docName?: string;
  pageName?: string;
  layerCount?: number;
  emptyCanvas?: boolean;
  projectOpen?: boolean;
  dataUrl: string | null;
  settings: LiveDrawSettings;
  splitActive: boolean;
  splitMode: SplitMode | null;
  hasVisualTools: boolean;
  lastToolName?: string;
}

export interface TelemetryEntry {
  id: string;
  timestamp: number;
  toolName: string;
  args: Record<string, any>;
  status: 'ok' | 'error';
  durationMs: number;
  resultBytes: number;
  preview: string;
  error?: string;
}

const MAX_TELEMETRY_ENTRIES = 50;
let telemetryLog: TelemetryEntry[] = [];

export function getStudioTelemetry(): TelemetryEntry[] {
  return telemetryLog;
}

export function clearStudioTelemetry(): void {
  telemetryLog = [];
}

export function recordStudioTelemetry(
  toolName: string,
  args: Record<string, any>,
  durationMs: number,
  result: any,
  err?: unknown,
): void {
  let resultBytes = 0;
  let preview = '';
  let errorStr: string | undefined;

  if (err !== undefined) {
    errorStr = err instanceof Error ? err.message : String(err);
    preview = errorStr.slice(0, 240);
  } else {
    const text = extractTextFromMcpResult(result);
    const raw = text || (result !== undefined ? JSON.stringify(result) : '');
    resultBytes = raw ? new TextEncoder().encode(raw).length : 0;
    preview = raw.replace(/\s+/g, ' ').trim().slice(0, 240);
    if (result?.isError) {
      errorStr = preview || 'Tool returned error';
    }
  }

  const entry: TelemetryEntry = {
    id: `tel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    toolName,
    args: args || {},
    status: errorStr ? 'error' : 'ok',
    durationMs: Math.max(0, Math.round(durationMs)),
    resultBytes,
    preview,
    ...(errorStr ? { error: errorStr } : {}),
  };

  telemetryLog = [entry, ...telemetryLog].slice(0, MAX_TELEMETRY_ENTRIES);
}

const DEFAULT_LIVE_DRAW_SETTINGS: LiveDrawSettings = {
  enabled: true,
  delayMs: 50,
  autoZoomFit: true,
  autoPreview: true,
};

let cachedSettings: LiveDrawSettings | null = null;
const cachedMcpToolNames = new Set<string>();

interface SavedBounds {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  state?: chrome.windows.Window['state'];
}

const savedWindowBounds = new Map<number, SavedBounds>();
const activeSplitByWindow = new Map<number, SplitMode>();

let bridgeCacheAt = 0;
let bridgeLastOnline = false;

const standaloneState = {
  status: 'idle' as 'idle' | 'drawing',
  label: '',
  step: 0,
  total: 0,
  currentLayer: '',
  delayMs: DEFAULT_LIVE_DRAW_SETTINGS.delayMs,
  previewVersion: 0,
  hasPreview: false,
  projectOpen: false,
  docName: 'No project open',
  pageName: '',
  layerCount: 0,
  emptyCanvas: true,
  dataUrl: null as string | null,
  lastToolName: '',
};

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

const isPlainObject = (val: unknown): val is Record<string, any> =>
  Boolean(val) && typeof val === 'object' && !Array.isArray(val);

function getByFieldPath(obj: any, fieldPath?: string): any {
  if (obj === null || obj === undefined) return undefined;
  if (!fieldPath) return obj.id;
  const segments = String(fieldPath).split('/');
  let cur = obj;
  for (const seg of segments) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[seg];
  }
  return cur;
}

function resolveRefs(value: any, stepResults: any[], namedResults: Record<string, any>): any {
  if (Array.isArray(value)) {
    return value.map(item => resolveRefs(item, stepResults, namedResults));
  }
  if (!isPlainObject(value)) {
    return value;
  }

  if (Object.prototype.hasOwnProperty.call(value, '$ref') || Object.prototype.hasOwnProperty.call(value, '$step')) {
    let target: any;
    let refLabel: string;
    if (Object.prototype.hasOwnProperty.call(value, '$ref')) {
      refLabel = `$ref:${value.$ref}`;
      target = namedResults[value.$ref];
    } else {
      refLabel = `$step:${value.$step}`;
      target = stepResults[value.$step];
    }

    if (target === undefined) {
      throw new Error(`Reference ${refLabel} could not be resolved (missing prior step result)`);
    }
    if (target && target.__failed) {
      throw new Error(`Reference ${refLabel} points to a failed step: ${target.error}`);
    }

    const fieldPath = value.field !== undefined ? value.field : 'id';
    const resolved = getByFieldPath(target, fieldPath);
    if (resolved === undefined) {
      throw new Error(`Reference ${refLabel} field "${fieldPath}" is undefined`);
    }
    return resolved;
  }

  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = resolveRefs(v, stepResults, namedResults);
  }
  return out;
}

function extractTextFromMcpResult(res: any): string {
  const content = res?.content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((c: any) => c?.type === 'text' && typeof c.text === 'string')
    .map((c: any) => c.text)
    .join('\n');
}

function parseJsonSafe(raw: string): any {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function extractImageDataUrlFromMcpResult(res: any): string | null {
  const content = res?.content;
  if (!Array.isArray(content)) return null;

  for (const item of content) {
    if (item?.type === 'image' && typeof item.data === 'string' && item.data.length > 0) {
      const mime = typeof item.mimeType === 'string' && item.mimeType ? item.mimeType : 'image/png';
      return item.data.startsWith('data:') ? item.data : `data:${mime};base64,${item.data}`;
    }
  }

  const text = extractTextFromMcpResult(res);
  const parsed = parseJsonSafe(text);
  if (parsed && typeof parsed === 'object') {
    const rawDataUrl = parsed.dataUrl || parsed.data_url;
    if (typeof rawDataUrl === 'string' && rawDataUrl.startsWith('data:image/')) {
      return rawDataUrl;
    }
    const rawB64 =
      parsed.png_base64 ||
      parsed.image_base64 ||
      parsed.preview_base64 ||
      parsed.render_base64 ||
      parsed.page_base64 ||
      parsed.thumbnail ||
      parsed.base64 ||
      parsed.image;
    if (typeof rawB64 === 'string' && rawB64.length > 64) {
      return rawB64.startsWith('data:image/') ? rawB64 : `data:image/png;base64,${rawB64}`;
    }
  }

  return null;
}

function extractDocSummary(docObj: any): { docName: string; pageName: string; layerCount: number } | null {
  if (!docObj || typeof docObj !== 'object') return null;
  if (Object.prototype.hasOwnProperty.call(docObj, 'document') && !docObj.document) return null;
  const targetDoc = docObj.document && typeof docObj.document === 'object' ? docObj.document : docObj;
  const docName = typeof targetDoc.name === 'string' && targetDoc.name ? targetDoc.name : typeof targetDoc.title === 'string' && targetDoc.title ? targetDoc.title : 'Untitled';
  const pages = Array.isArray(targetDoc.pages) ? targetDoc.pages : [];
  const activePage = pages.find((p: any) => p?.id === targetDoc.currentPage) || pages[0] || null;
  const pageName = typeof activePage?.name === 'string' && activePage.name ? activePage.name : 'Page 1';
  const nodes = Array.isArray(activePage?.nodes)
    ? activePage.nodes
    : Array.isArray(targetDoc.nodes)
      ? targetDoc.nodes
      : Array.isArray(targetDoc.children)
        ? targetDoc.children
        : [];
  const rawLayerCount =
    typeof activePage?.nodeCount === 'number'
      ? activePage.nodeCount
      : typeof targetDoc.nodeCount === 'number'
        ? targetDoc.nodeCount
        : nodes.length;
  return { docName, pageName, layerCount: Number(rawLayerCount) || 0 };
}

function updateStandaloneImage(dataUrl: string | null): void {
  if (dataUrl) {
    standaloneState.dataUrl = dataUrl;
    standaloneState.hasPreview = true;
    standaloneState.projectOpen = true;
    standaloneState.emptyCanvas = false;
    standaloneState.previewVersion += 1;
  } else {
    if (standaloneState.dataUrl || standaloneState.hasPreview) {
      standaloneState.previewVersion += 1;
    }
    standaloneState.dataUrl = null;
    standaloneState.hasPreview = false;
    standaloneState.emptyCanvas = true;
  }
}

export function updateStudioKnownTools(tools: Array<{ name?: string }>): void {
  cachedMcpToolNames.clear();
  for (const t of tools || []) {
    if (t && typeof t.name === 'string' && t.name.trim()) {
      cachedMcpToolNames.add(t.name.trim());
    }
  }
}

const ARTCRAFT_SUITE_RE =
  /(figcraft|designcraft|deckcraft|wordcraft|lightcraft|gridcraft|anicraft|cadcraft|effectcraft|filmcraft|mailcraft|materialcraft|pdfcraft|photocraft|solidcraft|soundcraft|texturecraft|vectorcraft|craft_anything)/i;

function hasVisualCapabilities(): boolean {
  if (standaloneState.hasPreview) return true;
  for (const name of cachedMcpToolNames) {
    const lower = name.toLowerCase();
    if (
      ARTCRAFT_SUITE_RE.test(lower) ||
      lower.endsWith('screenshot') ||
      lower.endsWith('render_preview') ||
      lower.endsWith('render_page') ||
      lower.endsWith('render_photo') ||
      lower === 'batch' ||
      lower.endsWith('.batch') ||
      lower.endsWith('command_batch') ||
      lower.includes('take_screenshot')
    ) {
      return true;
    }
  }
  return false;
}

function findToolWithSuffix(suffix: string, preferredPrefix = ''): string | null {
  if (preferredPrefix && cachedMcpToolNames.has(`${preferredPrefix}${suffix}`)) {
    return `${preferredPrefix}${suffix}`;
  }
  if (cachedMcpToolNames.has(suffix)) return suffix;
  for (const name of cachedMcpToolNames) {
    if (name.endsWith(`.${suffix}`) || name.endsWith(`_${suffix}`)) {
      return name;
    }
  }
  return null;
}

function findVisualPreviewTool(preferredPrefix = ''): { tool: string; kind: 'screenshot' | 'render' } | null {
  for (const cand of ['screenshot', 'take_screenshot']) {
    const found = findToolWithSuffix(cand, preferredPrefix);
    if (found) return { tool: found, kind: 'screenshot' };
  }
  for (const cand of ['render_preview', 'doc_render_preview', 'render_page', 'render_photo', 'render_frame', 'render_scene']) {
    const found = findToolWithSuffix(cand, preferredPrefix);
    if (found) return { tool: found, kind: 'render' };
  }
  return null;
}

function findInspectTool(preferredPrefix = ''): string | null {
  for (const cand of ['inspect_document', 'doc_inspect', 'inspect_ui']) {
    const found = findToolWithSuffix(cand, preferredPrefix);
    if (found) return found;
  }
  return null;
}

export async function getLiveDrawSettings(): Promise<LiveDrawSettings> {
  if (cachedSettings) return cachedSettings;
  try {
    const stored = await chrome.storage.local.get<Record<string, Partial<LiveDrawSettings> | undefined>>([
      SETTINGS_STORAGE_KEY,
    ]);
    const raw = stored?.[SETTINGS_STORAGE_KEY];
    cachedSettings = {
      enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_LIVE_DRAW_SETTINGS.enabled,
      delayMs:
        typeof raw?.delayMs === 'number' && raw.delayMs >= 0
          ? Math.min(2000, Math.round(raw.delayMs))
          : DEFAULT_LIVE_DRAW_SETTINGS.delayMs,
      autoZoomFit: typeof raw?.autoZoomFit === 'boolean' ? raw.autoZoomFit : DEFAULT_LIVE_DRAW_SETTINGS.autoZoomFit,
      autoPreview: typeof raw?.autoPreview === 'boolean' ? raw.autoPreview : DEFAULT_LIVE_DRAW_SETTINGS.autoPreview,
    };
  } catch {
    cachedSettings = { ...DEFAULT_LIVE_DRAW_SETTINGS };
  }
  standaloneState.delayMs = cachedSettings.delayMs;
  return cachedSettings;
}

async function fetchExternalBridge(
  endpointPath: string,
  method: 'GET' | 'POST',
  body?: unknown,
  timeoutMs = 1500,
): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${BRIDGE_BASE_URL}${endpointPath}`, {
      method,
      cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!resp.ok) {
      bridgeLastOnline = false;
      bridgeCacheAt = Date.now();
      return null;
    }
    bridgeLastOnline = true;
    bridgeCacheAt = Date.now();
    return await resp.json();
  } catch {
    bridgeLastOnline = false;
    bridgeCacheAt = Date.now();
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function isExternalBridgeOnline(): Promise<boolean> {
  const now = Date.now();
  if (now - bridgeCacheAt < 2500) {
    return bridgeLastOnline;
  }
  const data = await fetchExternalBridge('/status', 'GET', undefined, 350);
  return Boolean(data && data.online !== false);
}

export async function saveLiveDrawSettings(patch: Partial<LiveDrawSettings>): Promise<LiveDrawSettings> {
  const cur = await getLiveDrawSettings();
  const next: LiveDrawSettings = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : cur.enabled,
    delayMs:
      typeof patch.delayMs === 'number' && patch.delayMs >= 0
        ? Math.min(2000, Math.round(patch.delayMs))
        : cur.delayMs,
    autoZoomFit: typeof patch.autoZoomFit === 'boolean' ? patch.autoZoomFit : cur.autoZoomFit,
    autoPreview: typeof patch.autoPreview === 'boolean' ? patch.autoPreview : cur.autoPreview,
  };
  cachedSettings = next;
  standaloneState.delayMs = next.delayMs;

  try {
    await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  } catch {
    // Ignore storage errors in restricted environments
  }

  // Opportunistically sync with local :3007 wrapper if running
  void fetchExternalBridge('/settings', 'POST', next, 600);
  return next;
}

export async function handleSplitWindow(
  mode: SplitMode = 'studio-42',
  screen?: Partial<ScreenWorkArea>,
  senderTab?: chrome.tabs.Tab,
): Promise<{ success: boolean; splitActive: boolean; splitMode: SplitMode | null; error?: string }> {
  try {
    const win =
      senderTab?.windowId !== undefined
        ? await chrome.windows.get(senderTab.windowId)
        : await chrome.windows.getCurrent();

    if (!win || win.id === undefined) {
      return { success: false, splitActive: false, splitMode: null, error: 'Window unavailable' };
    }

    const winId = win.id;

    if (mode === 'restore') {
      const prev = savedWindowBounds.get(winId);
      activeSplitByWindow.delete(winId);
      if (prev) {
        savedWindowBounds.delete(winId);
        if (prev.state === 'maximized') {
          await chrome.windows.update(winId, { state: 'maximized' });
        } else {
          await chrome.windows.update(winId, {
            state: 'normal',
            left: prev.left ?? 0,
            top: prev.top ?? 0,
            width: prev.width ?? 1280,
            height: prev.height ?? 800,
          });
        }
      } else {
        await chrome.windows.update(winId, { state: 'maximized' });
      }
      return { success: true, splitActive: false, splitMode: null };
    }

    if (!savedWindowBounds.has(winId)) {
      savedWindowBounds.set(winId, {
        left: win.left,
        top: win.top,
        width: win.width,
        height: win.height,
        state: win.state,
      });
    }

    const availLeft = Math.round(typeof screen?.availLeft === 'number' ? screen.availLeft : 0);
    const availTop = Math.round(typeof screen?.availTop === 'number' ? screen.availTop : 0);
    const availWidth = Math.max(900, Math.round(typeof screen?.availWidth === 'number' ? screen.availWidth : 1920));
    const availHeight = Math.max(540, Math.round(typeof screen?.availHeight === 'number' ? screen.availHeight : 1080));

    const ratio = mode === 'studio-42' ? 0.42 : 0.5;
    const leftWidth = Math.max(460, Math.round(availWidth * ratio));
    const rightWidth = Math.max(420, availWidth - leftWidth);

    await chrome.windows.update(winId, {
      state: 'normal',
      left: availLeft,
      top: availTop,
      width: leftWidth,
      height: availHeight,
    });

    if (mode === 'dual-tab') {
      const tabs = await chrome.tabs.query({ windowId: winId });
      const activeId = senderTab?.id ?? tabs.find(t => t.active)?.id;
      const companion = tabs.find(t => t.id !== undefined && t.id !== activeId);
      if (companion?.id !== undefined) {
        await chrome.windows.create({
          tabId: companion.id,
          left: availLeft + leftWidth,
          top: availTop,
          width: rightWidth,
          height: availHeight,
          focused: false,
        });
      } else {
        await chrome.windows.create({
          left: availLeft + leftWidth,
          top: availTop,
          width: rightWidth,
          height: availHeight,
          focused: false,
        });
      }
    }

    activeSplitByWindow.set(winId, mode);
    return { success: true, splitActive: true, splitMode: mode };
  } catch (err) {
    return {
      success: false,
      splitActive: false,
      splitMode: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function getStudioPreviewState(
  isMcpConnected: boolean,
  windowId?: number,
): Promise<StudioPreviewState> {
  const settings = await getLiveDrawSettings();
  const splitMode = windowId !== undefined ? activeSplitByWindow.get(windowId) ?? null : null;
  const splitActive = Boolean(splitMode);

  // Use cached reachability or probe :3007 gracefully without blocking standalone users
  const now = Date.now();
  const shouldProbe = now - bridgeCacheAt >= 2500 || bridgeLastOnline;
  const bridgeData = shouldProbe ? await fetchExternalBridge('/preview.json', 'GET', undefined, 1200) : null;

  if (bridgeData) {
    return {
      online: Boolean(bridgeData.online ?? true),
      mode: 'bridge',
      status: bridgeData.status === 'drawing' ? 'drawing' : bridgeData.online ? 'idle' : 'offline',
      label: bridgeData.label || '',
      step: Number(bridgeData.step) || 0,
      total: Number(bridgeData.total) || 0,
      currentLayer: bridgeData.currentLayer || '',
      delayMs: Number(bridgeData.delayMs ?? settings.delayMs),
      previewVersion: Number(bridgeData.previewVersion) || 0,
      hasPreview: Boolean(bridgeData.hasPreview && bridgeData.dataUrl),
      docName: bridgeData.docName,
      pageName: bridgeData.pageName,
      layerCount: bridgeData.layerCount,
      emptyCanvas: Boolean(bridgeData.emptyCanvas),
      projectOpen:
        typeof bridgeData.projectOpen === 'boolean'
          ? bridgeData.projectOpen
          : Boolean(bridgeData.hasPreview || (bridgeData.docName && bridgeData.docName !== 'No project open')),
      dataUrl: bridgeData.dataUrl || null,
      settings: bridgeData.settings ? { ...settings, ...bridgeData.settings } : settings,
      splitActive,
      splitMode,
      hasVisualTools: true,
      lastToolName: standaloneState.lastToolName || undefined,
    };
  }

  return {
    online: isMcpConnected,
    mode: 'standalone',
    status: !isMcpConnected ? 'offline' : standaloneState.status,
    label: standaloneState.label,
    step: standaloneState.step,
    total: standaloneState.total,
    currentLayer: standaloneState.currentLayer,
    delayMs: settings.delayMs,
    previewVersion: standaloneState.previewVersion,
    hasPreview: standaloneState.hasPreview,
    docName: standaloneState.docName,
    pageName: standaloneState.pageName,
    layerCount: standaloneState.layerCount,
    emptyCanvas: standaloneState.emptyCanvas,
    projectOpen: standaloneState.projectOpen,
    dataUrl: standaloneState.dataUrl,
    settings,
    splitActive,
    splitMode,
    hasVisualTools: hasVisualCapabilities(),
    lastToolName: standaloneState.lastToolName || undefined,
  };
}

export async function refreshStudioPreview(
  isMcpConnected: boolean,
  windowId: number | undefined,
  callMcpTool: (name: string, toolArgs: Record<string, any>) => Promise<any>,
): Promise<StudioPreviewState> {
  const settings = await getLiveDrawSettings();
  const splitMode = windowId !== undefined ? activeSplitByWindow.get(windowId) ?? null : null;
  const splitActive = Boolean(splitMode);

  const bridgeData = await fetchExternalBridge('/refresh', 'POST', {}, 4500);
  if (bridgeData) {
    return {
      online: Boolean(bridgeData.online ?? true),
      mode: 'bridge',
      status: bridgeData.status === 'drawing' ? 'drawing' : bridgeData.online ? 'idle' : 'offline',
      label: bridgeData.label || '',
      step: Number(bridgeData.step) || 0,
      total: Number(bridgeData.total) || 0,
      currentLayer: bridgeData.currentLayer || '',
      delayMs: Number(bridgeData.delayMs ?? settings.delayMs),
      previewVersion: Number(bridgeData.previewVersion) || 0,
      hasPreview: Boolean(bridgeData.hasPreview && bridgeData.dataUrl),
      docName: bridgeData.docName,
      pageName: bridgeData.pageName,
      layerCount: bridgeData.layerCount,
      emptyCanvas: Boolean(bridgeData.emptyCanvas),
      projectOpen:
        typeof bridgeData.projectOpen === 'boolean'
          ? bridgeData.projectOpen
          : Boolean(bridgeData.hasPreview || (bridgeData.docName && bridgeData.docName !== 'No project open')),
      dataUrl: bridgeData.dataUrl || null,
      settings: bridgeData.settings ? { ...settings, ...bridgeData.settings } : settings,
      splitActive,
      splitMode,
      hasVisualTools: true,
    };
  }

  if (isMcpConnected && standaloneState.status !== 'drawing') {
    const inspectTool = findInspectTool();
    if (inspectTool) {
      try {
        const inspectRes = await callMcpTool(inspectTool, inspectTool.endsWith('inspect_document') ? { outline: true } : {});
        if (inspectRes?.error || inspectRes?.result?.isError) {
          standaloneState.projectOpen = false;
          standaloneState.docName = 'No project open';
          standaloneState.pageName = '';
          standaloneState.layerCount = 0;
          updateStandaloneImage(null);
          return getStudioPreviewState(isMcpConnected, windowId);
        }
        const summary = extractDocSummary(parseJsonSafe(extractTextFromMcpResult(inspectRes)));
        if (summary) {
          standaloneState.projectOpen = true;
          standaloneState.docName = summary.docName;
          standaloneState.pageName = summary.pageName;
          standaloneState.layerCount = summary.layerCount;
          if (summary.layerCount === 0) {
            updateStandaloneImage(null);
            return getStudioPreviewState(isMcpConnected, windowId);
          }
        } else {
          standaloneState.projectOpen = false;
          standaloneState.docName = 'No project open';
          standaloneState.pageName = '';
          standaloneState.layerCount = 0;
          updateStandaloneImage(null);
          return getStudioPreviewState(isMcpConnected, windowId);
        }
      } catch {
        standaloneState.projectOpen = false;
        standaloneState.docName = 'No project open';
        standaloneState.pageName = '';
        standaloneState.layerCount = 0;
        updateStandaloneImage(null);
        return getStudioPreviewState(isMcpConnected, windowId);
      }
    }

    const previewTarget = findVisualPreviewTool();
    if (previewTarget) {
      try {
        const shotArgs = previewTarget.kind === 'screenshot' ? { scale: 0.5, maxSize: 900 } : {};
        const shotRes = await callMcpTool(previewTarget.tool, shotArgs);
        const imgUrl = extractImageDataUrlFromMcpResult(shotRes);
        if (imgUrl) {
          updateStandaloneImage(imgUrl);
        }
      } catch {
        // Ignore preview capture failures on manual sync
      }
    }
  }

  return getStudioPreviewState(isMcpConnected, windowId);
}

export async function executeMcpToolWithLiveDraw(
  toolName: string,
  args: Record<string, any>,
  callMcpTool: (name: string, toolArgs: Record<string, any>) => Promise<any>,
): Promise<any> {
  const startedAt = Date.now();
  try {
    const res = await executeMcpToolWithLiveDrawInner(toolName, args, callMcpTool);
    recordStudioTelemetry(toolName, args, Date.now() - startedAt, res);
    return res;
  } catch (err) {
    recordStudioTelemetry(toolName, args, Date.now() - startedAt, undefined, err);
    throw err;
  }
}

async function executeMcpToolWithLiveDrawInner(
  toolName: string,
  args: Record<string, any>,
  callMcpTool: (name: string, toolArgs: Record<string, any>) => Promise<any>,
): Promise<any> {
  // If local ArtCraft AI Hub wrapper (:3007) is active, let the wrapper drive Live Draw
  if (await isExternalBridgeOnline()) {
    return callMcpTool(toolName, args);
  }

  const settings = await getLiveDrawSettings();
  const dotIdx = toolName.lastIndexOf('.');
  const prefix = dotIdx > 0 ? toolName.slice(0, dotIdx + 1) : '';
  const baseName = dotIdx > 0 ? toolName.slice(dotIdx + 1) : toolName;
  const runCmdTool = cachedMcpToolNames.has(`${prefix}run_command`)
    ? `${prefix}run_command`
    : cachedMcpToolNames.has(`${prefix}command_run`)
      ? `${prefix}command_run`
      : cachedMcpToolNames.has(`${prefix}execute`)
        ? `${prefix}execute`
        : null;
  const previewTarget = findVisualPreviewTool(prefix);
  const screenshotTool = previewTarget?.tool ?? null;
  const shotBaseArgs = previewTarget?.kind === 'screenshot' ? { scale: 0.5, maxSize: 900 } : {};
  const inspectTool = findInspectTool(prefix);

  standaloneState.lastToolName = toolName;

  // Standalone Progressive Live Draw Engine for ArtCraft batch/command_batch tools
  if (
    (baseName === 'batch' || baseName === 'command_batch') &&
    runCmdTool &&
    settings.enabled &&
    Array.isArray(args?.commands) &&
    args.commands.length > 0 &&
    args.commands.length <= 25 &&
    settings.delayMs > 0
  ) {
    const commands = args.commands as Array<{ command: string; as?: string; params?: Record<string, any> }>;
    const onError = args.onError === 'continue' ? 'continue' : 'abort';
    const docRef = args.document;
    const label = typeof args.label === 'string' && args.label ? args.label : 'Live Draw Batch';

    const stepResults = new Array<any>(commands.length);
    const namedResults: Record<string, any> = Object.create(null);
    const outputResults: any[] = [];
    let didZoomFit = false;
    let lastPreviewAt = 0;

    standaloneState.status = 'drawing';
    standaloneState.label = label;
    standaloneState.step = 0;
    standaloneState.total = commands.length;
    standaloneState.currentLayer = '';
    standaloneState.delayMs = settings.delayMs;
    standaloneState.emptyCanvas = false;

    const effectiveDelayMs = Math.min(settings.delayMs, Math.max(10, Math.floor(2500 / commands.length)));

    try {
      for (let i = 0; i < commands.length; i++) {
        const cmd = commands[i] || ({} as any);
        standaloneState.step = i + 1;
        standaloneState.currentLayer =
          cmd?.params?.name || cmd?.params?.text || cmd?.as || cmd?.command || `Step ${i + 1}`;

        let resolvedParams: Record<string, any> = {};
        try {
          resolvedParams = cmd.params ? resolveRefs(cmd.params, stepResults, namedResults) : {};
        } catch (refErr) {
          const errMsg = refErr instanceof Error ? refErr.message : String(refErr);
          if (onError === 'continue') {
            const failObj = { __failed: true, error: errMsg };
            stepResults[i] = failObj;
            if (cmd.as) namedResults[cmd.as] = failObj;
            outputResults.push({ step: i, command: cmd.command, ok: false, error: errMsg });
            continue;
          }
          throw refErr;
        }

        const cmdArgs: Record<string, any> = {
          command: cmd.command,
          params: resolvedParams,
        };
        if (docRef !== undefined) cmdArgs.document = docRef;

        const resp = await callMcpTool(runCmdTool, cmdArgs);
        const text = extractTextFromMcpResult(resp);
        const parsed = parseJsonSafe(text) ?? text;
        const isErr = Boolean(resp?.isError);

        if (isErr) {
          const errText = typeof parsed === 'string' ? parsed : JSON.stringify(parsed);
          if (onError === 'continue') {
            const failObj = { __failed: true, error: errText };
            stepResults[i] = failObj;
            if (cmd.as) namedResults[cmd.as] = failObj;
            outputResults.push({ step: i, command: cmd.command, ok: false, error: errText });
            continue;
          }
          return resp;
        }

        stepResults[i] = parsed;
        if (cmd.as) namedResults[cmd.as] = parsed;
        outputResults.push({ step: i, command: cmd.command, ok: true, result: parsed });

        if (!didZoomFit && settings.autoZoomFit && cmd.command === 'node.create') {
          didZoomFit = true;
          try {
            await callMcpTool(runCmdTool, {
              command: 'view.zoomFit',
              params: {},
              ...(docRef !== undefined ? { document: docRef } : {}),
            });
          } catch {
            // Non-fatal
          }
        }

        if (effectiveDelayMs > 0 && i < commands.length - 1) {
          await sleep(effectiveDelayMs);
        }

        if (settings.autoPreview && screenshotTool && standaloneState.layerCount <= 15 && Date.now() - lastPreviewAt >= 1200) {
          lastPreviewAt = Date.now();
          try {
            const shotRes = await callMcpTool(screenshotTool, {
              ...(docRef !== undefined ? { document: docRef } : {}),
              ...shotBaseArgs,
            });
            const imgUrl = extractImageDataUrlFromMcpResult(shotRes);
            if (imgUrl) updateStandaloneImage(imgUrl);
          } catch {
            // Ignore mid-batch screenshot failure
          }
        }
      }

      // Fire post-batch preview and inspect asynchronously so the tool response returns immediately
      if (settings.autoPreview && screenshotTool) {
        void callMcpTool(screenshotTool, {
          ...(docRef !== undefined ? { document: docRef } : {}),
          ...shotBaseArgs,
        })
          .then(finalShot => {
            const imgUrl = extractImageDataUrlFromMcpResult(finalShot);
            if (imgUrl) updateStandaloneImage(imgUrl);
          })
          .catch(() => {});
      }

      if (inspectTool) {
        void callMcpTool(inspectTool, inspectTool.endsWith('inspect_document') ? { outline: true } : {})
          .then(inspectRes => {
            const summary = extractDocSummary(parseJsonSafe(extractTextFromMcpResult(inspectRes)));
            if (summary) {
              standaloneState.docName = summary.docName;
              standaloneState.pageName = summary.pageName;
              standaloneState.layerCount = summary.layerCount;
              if (summary.layerCount === 0) updateStandaloneImage(null);
            }
          })
          .catch(() => {});
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              label,
              completed: outputResults.length,
              total: commands.length,
              results: outputResults,
            }),
          },
        ],
      };
    } finally {
      standaloneState.status = 'idle';
      standaloneState.currentLayer = '';
    }
  }

  // Standard / Single-Tool Execution + Universal Visual Capture in Standalone Mode
  standaloneState.status = 'drawing';
  standaloneState.label = toolName;
  standaloneState.step = 1;
  standaloneState.total = 1;
  standaloneState.currentLayer = baseName;

  try {
    const res = await callMcpTool(toolName, args);

    // 1) If the tool itself returned an image (Playwright, screenshot, image-gen, etc.), surface it directly!
    const directImage = extractImageDataUrlFromMcpResult(res);
    if (directImage) {
      updateStandaloneImage(directImage);
      return res;
    }

    // 2) If it mutated a visual ArtCraft document and Auto Preview is on, capture canvas preview
    const isVisualMutation =
      [
        'create_node',
        'set_properties',
        'run_command',
        'command_run',
        'command_batch',
        'execute',
        'type_text',
        'insert_table',
        'set_develop',
        'apply_preset',
        'crop',
        'undo',
        'redo',
        'batch',
        'open_file',
        'new_document',
        'open_document',
      ].includes(baseName) && !res?.isError;

    if (isVisualMutation && settings.autoPreview) {
      if (inspectTool) {
        try {
          const inspectRes = await callMcpTool(
            inspectTool,
            inspectTool.endsWith('inspect_document') ? { outline: true } : {},
          );
          const summary = extractDocSummary(parseJsonSafe(extractTextFromMcpResult(inspectRes)));
          if (summary) {
            standaloneState.docName = summary.docName;
            standaloneState.pageName = summary.pageName;
            standaloneState.layerCount = summary.layerCount;
            if (summary.layerCount === 0) {
              updateStandaloneImage(null);
              return res;
            }
          }
        } catch {
          // Non-fatal
        }
      }

      if (screenshotTool) {
        try {
          const shotRes = await callMcpTool(screenshotTool, {
            ...(args?.document !== undefined ? { document: args.document } : {}),
            ...shotBaseArgs,
          });
          const imgUrl = extractImageDataUrlFromMcpResult(shotRes);
          if (imgUrl) updateStandaloneImage(imgUrl);
        } catch {
          // Non-fatal
        }
      }
    }

    return res;
  } finally {
    standaloneState.status = 'idle';
    standaloneState.currentLayer = '';
  }
}

let cachedSkillsPack: { count: number; skills: any[] } | null = null;

export async function getSkillsPack(): Promise<{ count: number; skills: any[] }> {
  if (cachedSkillsPack) return cachedSkillsPack;
  try {
    const url = chrome.runtime.getURL('skills-pack.json');
    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) {
      cachedSkillsPack = { count: 0, skills: [] };
      return cachedSkillsPack;
    }
    const data = await resp.json();
    const skills = Array.isArray(data?.skills) ? data.skills : [];
    cachedSkillsPack = { count: skills.length, skills };
    return cachedSkillsPack;
  } catch {
    return { count: 0, skills: [] };
  }
}
