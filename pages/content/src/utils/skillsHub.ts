export interface StudioSkill {
  id: string;
  name: string;
  category: string;
  description: string;
  compact: string;
  content: string;
  source: 'antigravity' | 'custom';
}

const ACTIVE_SKILLS_KEY = 'artcraft.activeSkillIds.v1';
const CUSTOM_SKILLS_KEY = 'artcraft.customSkills.v1';

export const SKILLS_HUB_EVENT = 'artcraft:skills-hub-updated';

let packCache: StudioSkill[] | null = null;
let packFetchPromise: Promise<StudioSkill[]> | null = null;

function emitSkillsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SKILLS_HUB_EVENT));
  }
}

export async function fetchBundledSkillsPack(): Promise<StudioSkill[]> {
  if (packCache) return packCache;
  if (packFetchPromise) return packFetchPromise;

  packFetchPromise = new Promise<StudioSkill[]>(resolve => {
    try {
      chrome.runtime.sendMessage({ type: 'artcraft:get-skills-pack' }, (resp: any) => {
        if (chrome.runtime.lastError || !resp?.success || !Array.isArray(resp.skills)) {
          resolve([]);
          return;
        }
        packCache = resp.skills as StudioSkill[];
        resolve(packCache);
      });
    } catch {
      resolve([]);
    }
  }).finally(() => {
    packFetchPromise = null;
  });

  return packFetchPromise;
}

export function loadActiveSkillIds(): string[] {
  try {
    const raw = localStorage.getItem(ACTIVE_SKILLS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

export function saveActiveSkillIds(ids: string[]): string[] {
  const clean = Array.from(new Set(ids));
  try {
    localStorage.setItem(ACTIVE_SKILLS_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors
  }
  emitSkillsUpdated();
  return clean;
}

export function toggleActiveSkillId(id: string): string[] {
  const current = new Set(loadActiveSkillIds());
  if (current.has(id)) current.delete(id);
  else current.add(id);
  return saveActiveSkillIds([...current]);
}

export function loadCustomSkills(): StudioSkill[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SKILLS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((s): s is StudioSkill => Boolean(s && typeof s.id === 'string' && typeof s.name === 'string'))
      : [];
  } catch {
    return [];
  }
}

export function saveCustomSkills(skills: StudioSkill[]): StudioSkill[] {
  try {
    localStorage.setItem(CUSTOM_SKILLS_KEY, JSON.stringify(skills));
  } catch {
    // Ignore quota errors
  }
  emitSkillsUpdated();
  return skills;
}

export function deleteCustomSkill(id: string): StudioSkill[] {
  const next = loadCustomSkills().filter(s => s.id !== id);
  const active = loadActiveSkillIds().filter(aid => aid !== id);
  saveActiveSkillIds(active);
  return saveCustomSkills(next);
}

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized.trim() };
  }
  const endIdx = normalized.indexOf('\n---', 4);
  if (endIdx === -1) {
    return { meta: {}, body: normalized.trim() };
  }
  const fm = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 4).trim();
  const meta: Record<string, string> = {};
  const lines = fm.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if (val === '>' || val === '|' || val === '>-' || val === '|-') {
      const collected: string[] = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1].trim() === '')) {
        i++;
        const part = lines[i].trim();
        if (part) collected.push(part);
      }
      val = collected.join(' ').trim();
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    meta[m[1]] = val;
  }
  return { meta, body };
}

function makeCompactSummary(name: string, description: string, body: string, maxLen = 1000): string {
  const lines = body.split('\n');
  const picked: string[] = [];
  let inFence = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !trimmed) continue;
    if (/^(#{1,3}\s+|[-*]\s+|\d+\.\s+)/.test(trimmed) || (picked.length < 3 && trimmed.length > 20)) {
      picked.push(trimmed);
    }
    if (picked.join('\n').length >= maxLen) break;
  }
  let snippet = picked.join('\n').trim() || body.slice(0, maxLen).trim();
  if (snippet.length > maxLen) snippet = `${snippet.slice(0, maxLen - 3).trimEnd()}...`;
  return `### Skill: ${name}${description ? `\nGoal: ${description}` : ''}\n${snippet}`;
}

export async function importSkillsFromFiles(fileList: FileList | File[]): Promise<number> {
  const existing = new Map(loadCustomSkills().map(s => [s.id, s]));
  let importedCount = 0;

  for (const file of Array.from(fileList)) {
    const text = await file.text();
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith('.json')) {
      try {
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.skills) ? parsed.skills : [];
        for (const item of list) {
          if (item && typeof item.id === 'string' && typeof item.content === 'string') {
            existing.set(item.id, {
              id: item.id,
              name: String(item.name || item.id),
              category: String(item.category || 'Custom'),
              description: String(item.description || ''),
              compact: String(item.compact || item.content.slice(0, 1000)),
              content: item.content,
              source: 'custom',
            });
            importedCount++;
          }
        }
      } catch {
        // Ignore malformed JSON file
      }
      continue;
    }

    const { meta, body } = parseFrontmatter(text);
    const relPath = (file as any).webkitRelativePath as string | undefined;
    const folderSlug =
      relPath && relPath.includes('/')
        ? relPath.split('/').slice(-2, -1)[0]
        : file.name.replace(/\.(md|txt)$/i, '');
    const id = (meta.name || folderSlug || `skill-${Date.now()}`)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-');
    const name = meta.name || folderSlug || id;
    const description = meta.description || '';

    existing.set(id, {
      id,
      name,
      category: 'Custom',
      description,
      compact: makeCompactSummary(name, description, body),
      content: text.trim(),
      source: 'custom',
    });
    importedCount++;
  }

  saveCustomSkills(Array.from(existing.values()));
  return importedCount;
}

export function mergeAllSkills(bundled: StudioSkill[], custom: StudioSkill[]): StudioSkill[] {
  const byId = new Map<string, StudioSkill>();
  for (const s of bundled) byId.set(s.id, s);
  for (const c of custom) byId.set(c.id, c);
  return Array.from(byId.values()).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

export function buildActiveSkillsBlock(allSkills: StudioSkill[], activeIds: string[]): string {
  if (!activeIds.length || !allSkills.length) return '';
  const activeSet = new Set(activeIds);
  const selected = allSkills.filter(s => activeSet.has(s.id));
  if (!selected.length) return '';

  const sections = selected.map(s => s.compact || `### Skill: ${s.name}\n${s.description}`).join('\n\n');
  return `<active_skills count="${selected.length}">\nFollow these active Antigravity skills for the user's request:\n\n${sections}\n</active_skills>`;
}

export function buildSingleSkillPrompt(skill: StudioSkill): string {
  return `<skill name="${skill.name}" category="${skill.category}">\nApply the full workflow and rules from this Antigravity skill:\n\n${skill.content}\n</skill>\n\n`;
}
