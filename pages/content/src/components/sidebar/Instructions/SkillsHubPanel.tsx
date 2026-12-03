import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@src/lib/utils';
import {
  SKILLS_HUB_EVENT,
  buildActiveSkillsBlock,
  buildSingleSkillPrompt,
  deleteCustomSkill,
  fetchBundledSkillsPack,
  importSkillsFromFiles,
  loadActiveSkillIds,
  loadCustomSkills,
  mergeAllSkills,
  saveActiveSkillIds,
  toggleActiveSkillId,
  type StudioSkill,
} from '../../../utils/skillsHub';

interface SkillsHubPanelProps {
  adapter: any;
}

const SkillsHubPanel: React.FC<SkillsHubPanelProps> = ({ adapter }) => {
  const [bundled, setBundled] = useState<StudioSkill[]>([]);
  const [custom, setCustom] = useState<StudioSkill[]>(() => loadCustomSkills());
  const [activeIds, setActiveIds] = useState<string[]>(() => loadActiveSkillIds());
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [feedbackId, setFeedbackId] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void fetchBundledSkillsPack().then(pack => {
      if (alive) setBundled(pack);
    });
    const onUpdate = () => {
      setCustom(loadCustomSkills());
      setActiveIds(loadActiveSkillIds());
    };
    window.addEventListener(SKILLS_HUB_EVENT, onUpdate);
    return () => {
      alive = false;
      window.removeEventListener(SKILLS_HUB_EVENT, onUpdate);
    };
  }, []);

  const allSkills = useMemo(() => mergeAllSkills(bundled, custom), [bundled, custom]);
  const activeSet = useMemo(() => new Set(activeIds), [activeIds]);
  const activeCount = useMemo(() => allSkills.filter(s => activeSet.has(s.id)).length, [allSkills, activeSet]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of allSkills) {
      counts.set(s.category, (counts.get(s.category) || 0) + 1);
    }
    return Array.from(counts.keys()).sort();
  }, [allSkills]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allSkills.filter(skill => {
      if (selectedCategory === '__ACTIVE__' && !activeSet.has(skill.id)) return false;
      if (selectedCategory !== 'ALL' && selectedCategory !== '__ACTIVE__' && skill.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        skill.name.toLowerCase().includes(q) ||
        skill.id.toLowerCase().includes(q) ||
        skill.category.toLowerCase().includes(q) ||
        skill.description.toLowerCase().includes(q)
      );
    });
  }, [allSkills, activeSet, search, selectedCategory]);

  const showNotice = (msg: string) => {
    setImportNotice(msg);
    window.setTimeout(() => setImportNotice(null), 2400);
  };

  const handleToggle = (id: string) => {
    setActiveIds(toggleActiveSkillId(id));
  };

  const handleClearActive = () => {
    setActiveIds(saveActiveSkillIds([]));
  };

  const handleInsertAllActive = () => {
    const block = buildActiveSkillsBlock(allSkills, activeIds);
    if (!block) return;
    try {
      adapter.insertTextIntoInput(`${block}\n\n`);
      setFeedbackId('__all__');
      window.setTimeout(() => setFeedbackId(null), 1400);
    } catch {
      // Ignore adapter errors
    }
  };

  const handleInsertSingle = (skill: StudioSkill) => {
    try {
      adapter.insertTextIntoInput(buildSingleSkillPrompt(skill));
      setFeedbackId(`ins:${skill.id}`);
      window.setTimeout(() => setFeedbackId(null), 1400);
    } catch {
      // Ignore adapter errors
    }
  };

  const handleAttachSingle = async (skill: StudioSkill) => {
    if (!adapter?.supportsFileUpload?.()) return;
    try {
      const isGemini = adapter.name === 'Gemini' || adapter.name === 'Perplexity';
      const ext = isGemini ? '.txt' : '.md';
      const mime = isGemini ? 'text/plain' : 'text/markdown';
      const file = new File([skill.content], `${skill.id}-skill${ext}`, { type: mime });
      await adapter.attachFile(file);
      setFeedbackId(`att:${skill.id}`);
      window.setTimeout(() => setFeedbackId(null), 1400);
    } catch {
      // Ignore upload errors
    }
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const count = await importSkillsFromFiles(files);
    setCustom(loadCustomSkills());
    e.target.value = '';
    showNotice(count > 0 ? `Imported ${count} skill${count > 1 ? 's' : ''}` : 'No valid skill files found');
  };

  const chipClass = (active: boolean) =>
    cn(
      'px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors whitespace-nowrap',
      active
        ? 'bg-[#359FA0] border-[#287C7D] text-[#FFFDF5]'
        : 'bg-[#FFFDF5] border-[#DFCA96] text-[#546D6E] hover:text-[#172B2D] hover:bg-[#FDF3D6]',
    );

  return (
    <div className="rounded-lg bg-[#FFF8E6] shadow-sm border border-[#D6BE85] sidebar-card">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".md,.txt,.json"
        className="hidden"
        onChange={handleImportFiles}
      />

      {/* Header */}
      <div className="px-3 py-1.5 bg-[#F3DFAD] border-b border-[#DFCA96] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-bold text-[#172B2D] truncate">Skills Hub</span>
          <span
            title={`${activeCount} active of ${allSkills.length} installed Antigravity skills`}
            className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#E2F4F2] text-[#287C7D] border border-[#B6DFDC] tabular-nums shrink-0">
            {activeCount} on · {allSkills.length}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import custom SKILL.md or skills-pack.json"
            className="h-6 px-2 rounded text-[10.5px] font-bold border border-[#DFCA96] bg-[#FFFDF5] text-[#287C7D] hover:bg-[#FDF3D6]">
            + Import
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={handleInsertAllActive}
              title="Insert active skills ruleset directly into Gemini chat"
              className="h-6 px-2 rounded text-[10.5px] font-bold bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5]">
              {feedbackId === '__all__' ? 'Inserted ✓' : `Insert (${activeCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(c => !c)}
            title={collapsed ? 'Expand Skills Hub' : 'Collapse Skills Hub'}
            className="px-1 py-0.5 rounded text-[10px] font-bold text-[#3D5557] hover:text-[#172B2D]">
            {collapsed ? '▼' : '▲'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-2.5 space-y-2">
          {importNotice && (
            <div className="px-2 py-1 rounded text-[10.5px] font-semibold bg-[#E2F4F2] border border-[#B6DFDC] text-[#287C7D]">
              {importNotice}
            </div>
          )}

          {/* Search */}
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={`Search ${allSkills.length} skills (figcraft, antislop, laravel, seo)...`}
            className="w-full h-7 px-2.5 text-xs rounded border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] placeholder:text-[#637877] focus:outline-none focus:border-[#359FA0]"
          />

          {/* Category Filter Chips */}
          <div className="flex flex-wrap gap-1">
            <button type="button" onClick={() => setSelectedCategory('ALL')} className={chipClass(selectedCategory === 'ALL')}>
              All ({allSkills.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategory('__ACTIVE__')}
              className={chipClass(selectedCategory === '__ACTIVE__')}>
              Active ({activeCount})
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={chipClass(selectedCategory === cat)}>
                {cat}
              </button>
            ))}
          </div>

          {/* Active Hint Bar */}
          {activeCount > 0 && (
            <div className="flex items-center justify-between px-2 py-1 rounded bg-[#FDF3D6] border border-[#E8D7AD] text-[10px]">
              <span className="text-[#3D5557] font-medium truncate">
                {activeCount} skill auto-injected into System Instructions
              </span>
              <button
                type="button"
                onClick={handleClearActive}
                className="ml-2 font-bold text-[#D95D22] hover:underline shrink-0">
                Clear
              </button>
            </div>
          )}

          {/* Skills List */}
          {allSkills.length === 0 ? (
            <div className="p-2.5 rounded border border-dashed border-[#D6BE85] bg-[#FFFDF5] text-[11px] text-[#546D6E]">
              Belum ada skills pack terbundel. Jalankan <code className="font-mono font-bold text-[#172B2D]">pnpm sync-skills</code>{' '}
              atau klik <strong className="text-[#287C7D]">+ Import</strong> untuk memuat file <code className="font-mono">.md</code>.
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-3 text-center text-[11px] text-[#546D6E]">
              Tidak ada skill yang cocok dengan filter saat ini.
            </div>
          ) : (
            <div className="max-h-[250px] overflow-y-auto overscroll-contain space-y-1.5 pr-0.5">
              {filtered.map(skill => {
                const isActive = activeSet.has(skill.id);
                const canAttach = Boolean(adapter?.supportsFileUpload?.());
                return (
                  <div
                    key={skill.id}
                    className={cn(
                      'rounded-md border px-2 py-1.5 transition-colors',
                      isActive ? 'bg-[#E2F4F2]/55 border-[#359FA0]' : 'bg-[#FFFDF5] border-[#DFCA96]',
                    )}>
                    <div className="flex items-start justify-between gap-1.5">
                      <label className="flex items-start gap-1.5 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={isActive}
                          onChange={() => handleToggle(skill.id)}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mt-0.5 h-3.5 w-3.5 rounded border inline-flex items-center justify-center shrink-0 transition-colors',
                            isActive
                              ? 'bg-[#359FA0] border-[#287C7D]'
                              : 'bg-[#FFF8E6] border-[#C9B178]',
                          )}>
                          {isActive && (
                            <svg width="9" height="9" viewBox="0 0 12 12" fill="none">
                              <path
                                d="M2.5 6.2L5 8.7L9.5 3.5"
                                stroke="#FFFDF5"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-[11px] font-bold text-[#172B2D] truncate">{skill.name}</span>
                            <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-[#F3DFAD] text-[#546D6E]">
                              {skill.category}
                            </span>
                          </div>
                          {skill.description && (
                            <p className="text-[10px] text-[#546D6E] line-clamp-2 mt-0.5 leading-snug">
                              {skill.description}
                            </p>
                          )}
                        </div>
                      </label>

                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleInsertSingle(skill)}
                          title={`Insert full "${skill.name}" SKILL.md into chat`}
                          className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5]">
                          {feedbackId === `ins:${skill.id}` ? '✓' : '+ Chat'}
                        </button>
                        {canAttach && (
                          <button
                            type="button"
                            onClick={() => handleAttachSingle(skill)}
                            title={`Attach full "${skill.name}" as file`}
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-bold border border-[#DFCA96] bg-[#FFF8E6] text-[#172B2D] hover:bg-[#FDF3D6]">
                            {feedbackId === `att:${skill.id}` ? '✓' : 'File'}
                          </button>
                        )}
                        {skill.source === 'custom' && (
                          <button
                            type="button"
                            onClick={() => deleteCustomSkill(skill.id)}
                            title={`Delete custom skill ${skill.name}`}
                            className="px-1 py-0.5 rounded text-[10px] font-bold text-[#637877] hover:text-[#C94A38]">
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SkillsHubPanel;
