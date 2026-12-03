import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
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
} from '../../utils/skillsHub';

interface PopoverSkillsViewProps {
  onInsertText: (text: string) => Promise<boolean>;
  onAttachFile?: (file: File) => Promise<boolean>;
  canAttach: boolean;
  fileMimeType: string;
  fileExtension: string;
}

const PopoverSkillsView: React.FC<PopoverSkillsViewProps> = ({
  onInsertText,
  onAttachFile,
  canAttach,
  fileMimeType,
  fileExtension,
}) => {
  const [bundled, setBundled] = useState<StudioSkill[]>([]);
  const [custom, setCustom] = useState<StudioSkill[]>(() => loadCustomSkills());
  const [activeIds, setActiveIds] = useState<string[]>(() => loadActiveSkillIds());
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
    const set = new Set<string>();
    for (const s of allSkills) set.add(s.category);
    return Array.from(set).sort();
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

  const flash = (key: string) => {
    setFeedback(key);
    window.setTimeout(() => setFeedback(null), 1300);
  };

  const handleToggle = (id: string) => {
    setActiveIds(toggleActiveSkillId(id));
  };

  const handleClear = () => {
    setActiveIds(saveActiveSkillIds([]));
  };

  const handleInsertSingle = async (skill: StudioSkill) => {
    const ok = await onInsertText(buildSingleSkillPrompt(skill));
    if (ok) flash(`ins:${skill.id}`);
  };

  const handleAttachSingle = async (skill: StudioSkill) => {
    if (!onAttachFile || !canAttach) return;
    const file = new File([skill.content], `${skill.id}-skill${fileExtension}`, { type: fileMimeType });
    const ok = await onAttachFile(file);
    if (ok) flash(`att:${skill.id}`);
  };

  const handleInsertActive = async () => {
    const block = buildActiveSkillsBlock(allSkills, activeIds);
    if (!block) return;
    const ok = await onInsertText(`${block}\n\n`);
    if (ok) flash('__insert_all__');
  };

  const handleAttachActive = async () => {
    if (!onAttachFile || !canAttach) return;
    const block = buildActiveSkillsBlock(allSkills, activeIds);
    if (!block) return;
    const file = new File([block], `antigravity_active_skills${fileExtension}`, { type: fileMimeType });
    const ok = await onAttachFile(file);
    if (ok) flash('__attach_all__');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const count = await importSkillsFromFiles(files);
    setCustom(loadCustomSkills());
    e.target.value = '';
    setNotice(count > 0 ? `Imported ${count} skill${count > 1 ? 's' : ''}` : 'No valid skill files found');
    window.setTimeout(() => setNotice(null), 2400);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0, colorScheme: 'light' }}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".md,.txt,.json"
        style={{ display: 'none' }}
        onChange={handleImport}
      />

      {/* Search & Import row */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={`Search ${allSkills.length} Antigravity skills (figcraft, antislop, laravel, seo)...`}
          style={{
            flex: 1,
            height: 30,
            padding: '0 10px',
            fontSize: 12,
            borderRadius: 7,
            border: '1px solid #DFCA96',
            background: '#FFFDF5',
            color: '#172B2D',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Import .md, SKILL.md, atau skills-pack.json"
          style={{
            height: 30,
            padding: '0 10px',
            fontSize: 11.5,
            fontWeight: 700,
            borderRadius: 7,
            border: '1px solid #359FA0',
            background: '#E2F4F2',
            color: '#287C7D',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}>
          + Import .md
        </button>
      </div>

      {notice && (
        <div
          style={{
            padding: '4px 9px',
            borderRadius: 6,
            fontSize: 11,
            fontWeight: 600,
            background: '#E2F4F2',
            border: '1px solid #B6DFDC',
            color: '#287C7D',
          }}>
          {notice}
        </div>
      )}

      {/* Category Filter Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {[
          { key: 'ALL', label: `All (${allSkills.length})` },
          { key: '__ACTIVE__', label: `Active (${activeCount})` },
          ...categories.map(c => ({ key: c, label: c })),
        ].map(chip => {
          const active = selectedCategory === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => setSelectedCategory(chip.key)}
              style={{
                padding: '3px 9px',
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 600,
                border: `1px solid ${active ? '#287C7D' : '#DFCA96'}`,
                background: active ? '#359FA0' : '#FFFDF5',
                color: active ? '#FFFDF5' : '#546D6E',
                cursor: 'pointer',
              }}>
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* 2-Column Spacious Skills Grid */}
      {allSkills.length === 0 ? (
        <div
          style={{
            flex: 1,
            minHeight: 220,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: 16,
            borderRadius: 8,
            border: '1px dashed #D6BE85',
            background: '#FFFDF5',
            fontSize: 12,
            color: '#546D6E',
          }}>
          Belum ada skills pack lokal. Jalankan pnpm sync-skills atau klik + Import .md untuk memuat SKILL.md.
        </div>
      ) : filtered.length === 0 ? (
        <div
          style={{
            flex: 1,
            minHeight: 220,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            color: '#546D6E',
          }}>
          Tidak ada skill yang cocok dengan pencarian Anda.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            maxHeight: 268,
            minHeight: 220,
            overflowY: 'auto',
            paddingRight: 2,
            alignContent: 'start',
          }}>
          {filtered.map(skill => {
            const isActive = activeSet.has(skill.id);
            return (
              <div
                key={skill.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '8px 9px',
                  borderRadius: 8,
                  border: `1px solid ${isActive ? '#359FA0' : '#DFCA96'}`,
                  background: isActive ? '#E2F4F2' : '#FFFDF5',
                  minWidth: 0,
                  boxSizing: 'border-box',
                }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 7, cursor: 'pointer', minWidth: 0 }}>
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={() => handleToggle(skill.id)}
                    style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}
                  />
                  <span
                    aria-hidden="true"
                    style={{
                      width: 15,
                      height: 15,
                      marginTop: 1,
                      borderRadius: 4,
                      border: `1.5px solid ${isActive ? '#287C7D' : '#C9B178'}`,
                      background: isActive ? '#359FA0' : '#FFF8E6',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      transition: 'all 120ms ease',
                    }}>
                    {isActive && (
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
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
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: '#172B2D',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          maxWidth: '100%',
                        }}
                        title={skill.name}>
                        {skill.name}
                      </span>
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: '#F3DFAD',
                          color: '#546D6E',
                        }}>
                        {skill.category}
                      </span>
                    </div>
                    {skill.description && (
                      <div
                        style={{
                          marginTop: 3,
                          fontSize: 10.5,
                          lineHeight: 1.32,
                          color: '#546D6E',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                        title={skill.description}>
                        {skill.description}
                      </div>
                    )}
                  </div>
                </label>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 5 }}>
                  <button
                    type="button"
                    onClick={() => handleInsertSingle(skill)}
                    title={`Sisipkan full SKILL.md "${skill.name}" ke chat`}
                    style={{
                      padding: '3px 8px',
                      borderRadius: 5,
                      border: 'none',
                      background: '#FF8C52',
                      color: '#FFFDF5',
                      fontSize: 10,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}>
                    {feedback === `ins:${skill.id}` ? 'Inserted ✓' : '+ Chat'}
                  </button>
                  {canAttach && onAttachFile && (
                    <button
                      type="button"
                      onClick={() => handleAttachSingle(skill)}
                      title={`Lampirkan full "${skill.name}" sebagai file`}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 5,
                        border: '1px solid #DFCA96',
                        background: '#FFF8E6',
                        color: '#172B2D',
                        fontSize: 10,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}>
                      {feedback === `att:${skill.id}` ? 'Attached ✓' : 'File'}
                    </button>
                  )}
                  {skill.source === 'custom' && (
                    <button
                      type="button"
                      onClick={() => deleteCustomSkill(skill.id)}
                      title={`Hapus custom skill ${skill.name}`}
                      style={{
                        padding: '2px 6px',
                        borderRadius: 5,
                        border: 'none',
                        background: 'transparent',
                        color: '#C94A38',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}>
                      ×
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Action Bar */}
      <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
        <button
          type="button"
          onClick={handleClear}
          disabled={activeCount === 0}
          style={{
            padding: '9px 12px',
            fontSize: 12,
            fontWeight: 600,
            borderRadius: 8,
            border: '1px solid #DFCA96',
            background: '#FFF8E6',
            color: activeCount === 0 ? '#9AA9A8' : '#172B2D',
            cursor: activeCount === 0 ? 'not-allowed' : 'pointer',
          }}>
          Clear ({activeCount})
        </button>
        <button
          type="button"
          onClick={handleInsertActive}
          disabled={activeCount === 0}
          style={{
            flex: 1,
            padding: '9px 0',
            fontSize: 12.5,
            fontWeight: 700,
            borderRadius: 8,
            border: `1px solid ${activeCount === 0 ? '#DFCA96' : '#D95D22'}`,
            background: activeCount === 0 ? '#E8D7AD' : '#FF8C52',
            color: activeCount === 0 ? '#637877' : '#FFFDF5',
            cursor: activeCount === 0 ? 'not-allowed' : 'pointer',
          }}>
          {feedback === '__insert_all__' ? 'Inserted Active Skills ✓' : `Insert Active (${activeCount})`}
        </button>
        {canAttach && onAttachFile && (
          <button
            type="button"
            onClick={handleAttachActive}
            disabled={activeCount === 0}
            style={{
              padding: '9px 14px',
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 8,
              border: '1px solid #DFCA96',
              background: '#FFF8E6',
              color: activeCount === 0 ? '#9AA9A8' : '#172B2D',
              cursor: activeCount === 0 ? 'not-allowed' : 'pointer',
            }}>
            {feedback === '__attach_all__' ? 'Attached ✓' : 'Attach File'}
          </button>
        )}
      </div>
    </div>
  );
};

export default PopoverSkillsView;
