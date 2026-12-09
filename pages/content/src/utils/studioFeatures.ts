import type { ConnectionType } from '../types/stores';

/* ------------------------------------------------------------------ */
/* 1. Safety Guard (Destructive-tool confirmation + per-tool locks)    */
/* ------------------------------------------------------------------ */
export interface SafetyGuardConfig {
  enabled: boolean;
  lockedTools: string[];
  allowedTools: string[];
}

const SAFETY_STORAGE_KEY = 'artcraft.safetyGuard.v1';
const DESTRUCTIVE_TOOL_RE =
  /(^|[._-])(delete|remove|rm|destroy|drop|purge|kill|terminate|exec|shell|bash|powershell|cmd|write_file|push|force|close_tab|edit\.delete)\b/i;

const DEFAULT_SAFETY_CONFIG: SafetyGuardConfig = {
  enabled: true,
  lockedTools: [],
  allowedTools: [],
};

export function emitStudioFeaturesUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('artcraft:studio-features-updated'));
  }
}

export function loadSafetyGuard(): SafetyGuardConfig {
  try {
    const raw = localStorage.getItem(SAFETY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAFETY_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : true,
      lockedTools: Array.isArray(parsed?.lockedTools) ? parsed.lockedTools.filter((s: unknown) => typeof s === 'string') : [],
      allowedTools: Array.isArray(parsed?.allowedTools) ? parsed.allowedTools.filter((s: unknown) => typeof s === 'string') : [],
    };
  } catch {
    return { ...DEFAULT_SAFETY_CONFIG };
  }
}

export function saveSafetyGuard(next: SafetyGuardConfig): SafetyGuardConfig {
  const clean: SafetyGuardConfig = {
    enabled: Boolean(next.enabled),
    lockedTools: Array.from(new Set(next.lockedTools)),
    allowedTools: Array.from(new Set(next.allowedTools)),
  };
  try {
    localStorage.setItem(SAFETY_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  emitStudioFeaturesUpdated();
  return clean;
}

export function isDestructiveTool(toolName: string, rawContent?: string): boolean {
  if (DESTRUCTIVE_TOOL_RE.test(toolName || '')) return true;
  if (rawContent && /"command"\s*[:=]\s*"?edit\.delete\b/i.test(rawContent)) return true;
  if (rawContent && /"key"\s*:\s*"command"[^}]*"value"\s*:\s*"edit\.delete"/i.test(rawContent)) return true;
  return false;
}

export function shouldRequireConfirmation(toolName: string, rawContent?: string): boolean {
  const cfg = loadSafetyGuard();
  if (!cfg.enabled) return false;
  if (cfg.lockedTools.includes(toolName)) return true;
  if (cfg.allowedTools.includes(toolName)) return false;
  return isDestructiveTool(toolName, rawContent);
}

export function toggleToolSafetyLock(toolName: string): boolean {
  const cfg = loadSafetyGuard();
  const currentlyRequiresConfirm = shouldRequireConfirmation(toolName);
  const locked = new Set(cfg.lockedTools);
  const allowed = new Set(cfg.allowedTools);

  if (currentlyRequiresConfirm) {
    locked.delete(toolName);
    allowed.add(toolName);
  } else {
    allowed.delete(toolName);
    locked.add(toolName);
  }

  saveSafetyGuard({
    enabled: cfg.enabled,
    lockedTools: [...locked],
    allowedTools: [...allowed],
  });
  return !currentlyRequiresConfirm;
}

// Expose synchronous bridge onto window for render_prescript/functionBlock.ts
if (typeof window !== 'undefined') {
  (window as any).__artcraftSafetyGuard = {
    shouldRequireConfirmation,
    isDestructiveTool,
    loadSafetyGuard,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Workspace Presets (1-click toolset + optional instructions)      */
/* ------------------------------------------------------------------ */
export interface WorkspacePreset {
  id: string;
  name: string;
  builtin?: boolean;
  toolNames?: string[];
  matcher?: 'all' | 'design' | 'web' | 'dev';
  customInstructions?: string;
}

const PRESETS_STORAGE_KEY = 'artcraft.workspacePresets.v1';

export const BUILTIN_WORKSPACE_PRESETS: WorkspacePreset[] = [
  { id: 'all', name: 'All', builtin: true, matcher: 'all' },
  { id: 'design', name: 'ArtCraft', builtin: true, matcher: 'design' },
  { id: 'web', name: 'Web QA', builtin: true, matcher: 'web' },
  { id: 'dev', name: 'Dev', builtin: true, matcher: 'dev' },
];

export function matchBuiltinPresetTools(matcher: WorkspacePreset['matcher'], toolNames: string[]): string[] {
  if (!matcher || matcher === 'all') return [...toolNames];
  if (matcher === 'design') {
    const matched = toolNames.filter(n => {
      if (/^(browser|playwright|puppeteer)[._-]/i.test(n)) return false;
      return /(figcraft|designcraft|deckcraft|wordcraft|lightcraft|gridcraft|anicraft|cadcraft|effectcraft|filmcraft|mailcraft|materialcraft|pdfcraft|photocraft|solidcraft|soundcraft|texturecraft|vectorcraft|craft_anything|^rea[._-]|render_preview|doc_render_preview|render_page|render_photo|doc_inspect|inspect_document|command_batch|batch|canvas|create_|set_properties|ui_inspect|ui_screenshot)/i.test(
        n,
      );
    });
    return matched.length > 0 ? matched : [...toolNames];
  }
  if (matcher === 'web') {
    const matched = toolNames.filter(n => /^(browser_|playwright|puppeteer)/i.test(n) || /fetch|http|navigate|click|snapshot/i.test(n));
    return matched.length > 0 ? matched : [...toolNames];
  }
  if (matcher === 'dev') {
    const matched = toolNames.filter(n => /file|fs|git|github|shell|code|repo|terminal|read|write|grep|search/i.test(n));
    return matched.length > 0 ? matched : [...toolNames];
  }
  return [...toolNames];
}

export function loadWorkspacePresets(): WorkspacePreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    const custom: WorkspacePreset[] = raw ? JSON.parse(raw) : [];
    const safeCustom = Array.isArray(custom)
      ? custom.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && !p.builtin)
      : [];
    return [...BUILTIN_WORKSPACE_PRESETS, ...safeCustom];
  } catch {
    return [...BUILTIN_WORKSPACE_PRESETS];
  }
}

export function saveCustomWorkspacePreset(
  name: string,
  toolNames: string[],
  customInstructions?: string,
): WorkspacePreset {
  const cleanName = name.trim().slice(0, 24) || 'Custom';
  const entry: WorkspacePreset = {
    id: `custom_${Date.now()}`,
    name: cleanName,
    builtin: false,
    toolNames: [...toolNames],
    ...(customInstructions ? { customInstructions } : {}),
  };
  const existing = loadWorkspacePresets().filter(p => !p.builtin);
  try {
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify([...existing, entry]));
  } catch {
    // Ignore storage errors
  }
  emitStudioFeaturesUpdated();
  return entry;
}

export function deleteCustomWorkspacePreset(id: string): void {
  const existing = loadWorkspacePresets().filter(p => !p.builtin && p.id !== id);
  try {
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage errors
  }
  emitStudioFeaturesUpdated();
}

/* ------------------------------------------------------------------ */
/* 3. Multi-Server Profiles (1-click MCP Bridge switcher)             */
/* ------------------------------------------------------------------ */
export interface ServerProfile {
  id: string;
  name: string;
  uri: string;
  connectionType: ConnectionType;
  builtin?: boolean;
}

const PROFILES_STORAGE_KEY = 'artcraft.serverProfiles.v1';

export const DEFAULT_SERVER_PROFILES: ServerProfile[] = [
  {
    id: 'local-3006',
    name: 'Local Bridge :3006',
    uri: 'http://localhost:3006/sse',
    connectionType: 'sse',
    builtin: true,
  },
];

export function loadServerProfiles(): ServerProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return [...DEFAULT_SERVER_PROFILES];
    const parsed: ServerProfile[] = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DEFAULT_SERVER_PROFILES];
    const hasDefault = parsed.some(p => p?.id === 'local-3006');
    return hasDefault ? parsed : [...DEFAULT_SERVER_PROFILES, ...parsed];
  } catch {
    return [...DEFAULT_SERVER_PROFILES];
  }
}

export function saveServerProfile(profile: Omit<ServerProfile, 'id'> & { id?: string }): ServerProfile {
  const clean: ServerProfile = {
    id: profile.id || `srv_${Date.now()}`,
    name: profile.name.trim().slice(0, 32) || profile.uri,
    uri: profile.uri.trim(),
    connectionType: profile.connectionType || 'sse',
    builtin: Boolean(profile.builtin),
  };
  const list = loadServerProfiles();
  const idx = list.findIndex(p => p.id === clean.id || (p.uri === clean.uri && p.connectionType === clean.connectionType));
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...clean, id: list[idx].id };
  } else {
    list.push(clean);
  }
  try {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
  emitStudioFeaturesUpdated();
  return clean;
}

export function deleteServerProfile(id: string): void {
  const filtered = loadServerProfiles().filter(p => p.builtin || p.id !== id);
  try {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore storage errors
  }
  emitStudioFeaturesUpdated();
}

/* ------------------------------------------------------------------ */
/* 4. Quick Prompt Chips (1-click editable prompt templates)          */
/* ------------------------------------------------------------------ */
export interface QuickPrompt {
  id: string;
  label: string;
  text: string;
}

const PROMPTS_STORAGE_KEY = 'artcraft.quickPrompts.v1';

export const DEFAULT_QUICK_PROMPTS: QuickPrompt[] = [
  {
    id: 'qp_inspect',
    label: 'Inspect & Continue',
    text: 'Inspect the current document/state first, then continue building cleanly.',
  },
  {
    id: 'qp_audit',
    label: 'Audit Visual',
    text: 'Take a screenshot and audit visual hierarchy, spacing, alignment, and contrast.',
  },
  {
    id: 'qp_tab',
    label: 'Summarize Tab',
    text: 'Read and summarize the key points from my attached browser tab.',
  },
  {
    id: 'qp_fix',
    label: 'Fix Issues',
    text: 'Diagnose the last error, fix the root cause, and verify the result.',
  },
];

export function loadQuickPrompts(): QuickPrompt[] {
  try {
    const raw = localStorage.getItem(PROMPTS_STORAGE_KEY);
    if (!raw) return [...DEFAULT_QUICK_PROMPTS];
    const parsed: QuickPrompt[] = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DEFAULT_QUICK_PROMPTS];
    return parsed.filter(p => p && typeof p.id === 'string' && typeof p.label === 'string' && typeof p.text === 'string');
  } catch {
    return [...DEFAULT_QUICK_PROMPTS];
  }
}

export function addQuickPrompt(label: string, text: string): QuickPrompt {
  const entry: QuickPrompt = {
    id: `qp_${Date.now()}`,
    label: label.trim().slice(0, 28) || 'Quick Prompt',
    text: text.trim(),
  };
  const current = loadQuickPrompts();
  try {
    localStorage.setItem(PROMPTS_STORAGE_KEY, JSON.stringify([...current, entry]));
  } catch {
    // Ignore storage errors
  }
  emitStudioFeaturesUpdated();
  return entry;
}

export function deleteQuickPrompt(id: string): void {
  const next = loadQuickPrompts().filter(p => p.id !== id);
  try {
    localStorage.setItem(PROMPTS_STORAGE_KEY, JSON.stringify(next.length > 0 ? next : DEFAULT_QUICK_PROMPTS));
  } catch {
    // Ignore storage errors
  }
  emitStudioFeaturesUpdated();
}

/* ------------------------------------------------------------------ */
/* 5. Auto-Pilot Guard Config (turn cap & unlimited toggle)           */
/* ------------------------------------------------------------------ */
export interface AutoPilotConfig {
  /** Maximum consecutive auto-submits per user prompt (0 = Unlimited). */
  maxTurns: number;
}

const AUTOPILOT_STORAGE_KEY = 'artcraft.autoPilot.v1';

export const DEFAULT_AUTOPILOT_CONFIG: AutoPilotConfig = {
  maxTurns: 25,
};

export function loadAutoPilotConfig(): AutoPilotConfig {
  try {
    const raw = localStorage.getItem(AUTOPILOT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUTOPILOT_CONFIG };
    const parsed = JSON.parse(raw);
    const val = parsed?.maxTurns;
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 999) {
      return { maxTurns: val };
    }
    return { ...DEFAULT_AUTOPILOT_CONFIG };
  } catch {
    return { ...DEFAULT_AUTOPILOT_CONFIG };
  }
}

export function saveAutoPilotConfig(next: Partial<AutoPilotConfig>): AutoPilotConfig {
  const cur = loadAutoPilotConfig();
  const candidate = next.maxTurns;
  const maxTurns =
    typeof candidate === 'number' && Number.isFinite(candidate)
      ? Math.max(0, Math.min(999, Math.round(candidate)))
      : cur.maxTurns;
  const clean: AutoPilotConfig = { maxTurns };
  try {
    localStorage.setItem(AUTOPILOT_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  emitStudioFeaturesUpdated();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('artcraft:autopilot-config-updated', { detail: clean }));
  }
  return clean;
}
