#!/usr/bin/env node
/**
 * Sync local Antigravity / Agent skills (*\/SKILL.md) into chrome-extension/public/skills-pack.json.
 * The generated pack is gitignored by default so personal/private skills stay local while
 * any user of ArtCraft-Studio-MCP can run `pnpm sync-skills` to bundle their own skills.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(REPO_ROOT, 'chrome-extension', 'public', 'skills-pack.json');

function parseArgs(argv) {
  const dirs = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir' && argv[i + 1]) {
      dirs.push(path.resolve(argv[i + 1]));
      i++;
    }
  }
  if (dirs.length > 0) return dirs;

  const home = os.homedir();
  // Later entries override duplicate skill ids from earlier entries when newer/more specific
  return [
    path.join(home, '.agents', 'skills'),
    path.join(home, '.gemini', 'config', 'skills'),
  ];
}

function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized.trim() };
  }
  const endIdx = normalized.indexOf('\n---', 4);
  if (endIdx === -1) {
    return { meta: {}, body: normalized.trim() };
  }
  const fmBlock = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 4).trim();
  const meta = {};
  const lines = fmBlock.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if (val === '>' || val === '|' || val === '>-' || val === '|-') {
      const collected = [];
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

function classifySkill(id, desc) {
  const hay = `${id} ${desc}`.toLowerCase();
  if (/(figcraft|artcraft|craft-anything|reverse-engineer|poster-)/.test(id)) return 'ArtCraft';
  if (/(antislop|unslop|impeccable|taste-skill|tasteskill|soft-skill|minimalist-skill|brutalist-skill|stitch-skill|redesign-skill|style-ui|imagegen-)/.test(id)) {
    return 'Design & Anti-Slop';
  }
  if (/(gsap|three-js|motlab|bang-motion|cartoon-3d|brandkit)/.test(id)) return 'Motion & 3D';
  if (id === 'seo' || id.startsWith('seo-')) return 'SEO & GEO';
  if (/(laravel|api-design|website-|accessibility|best-practices|performance|security|ux-content|dev-browser|jev-|context7|rust-anything|output-skill|ponytail)/.test(id)) {
    return 'Web & Dev';
  }
  if (/(ai-integration|python-ml|yolo-|data-analysis|gis-mapping)/.test(id)) return 'AI & Data';
  if (/(academic-journal|skripsi-|client-project|setup-prd|upwork-|local-client)/.test(id)) return 'Docs & Biz';
  if (/artcraft/.test(hay)) return 'ArtCraft';
  return 'Agents & Ops';
}

function buildCompactSummary(name, description, body, maxLen = 1100) {
  const lines = body.split('\n');
  const picked = [];
  let inFence = false;
  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^(#{1,3}\s+|[-*]\s+|\d+\.\s+|>\s*\[!)/.test(trimmed)) {
      picked.push(trimmed);
    } else if (picked.length < 4 && trimmed.length > 20) {
      picked.push(trimmed);
    }
    if (picked.join('\n').length >= maxLen) break;
  }

  let bodySnippet = picked.join('\n').trim();
  if (!bodySnippet) {
    bodySnippet = body.replace(/```[\s\S]*?```/g, '').trim();
  }
  if (bodySnippet.length > maxLen) {
    bodySnippet = `${bodySnippet.slice(0, maxLen - 3).trimEnd()}...`;
  }

  const header = `### Skill: ${name}${description ? `\nGoal: ${description}` : ''}`;
  return bodySnippet ? `${header}\n${bodySnippet}` : header;
}

const roots = parseArgs(process.argv.slice(2));
const skillsMap = new Map();

for (const root of roots) {
  if (!fs.existsSync(root)) continue;
  const entries = fs.readdirSync(root, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillFile = path.join(root, entry.name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) continue;

    const raw = fs.readFileSync(skillFile, 'utf8');
    const stat = fs.statSync(skillFile);
    const { meta, body } = parseFrontmatter(raw);
    const id = entry.name.trim();
    const name = (meta.name || id).trim();
    const description = (meta.description || '').trim();
    const category = classifySkill(id, description);
    const compact = buildCompactSummary(name, description, body);

    const existing = skillsMap.get(id);
    // If duplicate exists across folders, keep whichever is more detailed / newer
    if (!existing || stat.size >= existing._size) {
      skillsMap.set(id, {
        id,
        name,
        category,
        description,
        compact,
        content: raw.replace(/\r\n/g, '\n').trim(),
        source: 'antigravity',
        _size: stat.size,
      });
    }
  }
}

const skills = Array.from(skillsMap.values())
  .map(({ _size, ...rest }) => rest)
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), count: skills.length, skills }), 'utf8');

console.log(`Synced ${skills.length} Antigravity skills -> ${OUT_PATH} (${(fs.statSync(OUT_PATH).size / 1024).toFixed(1)} KB)`);
