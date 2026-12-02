import type React from 'react';
import { useState, useEffect, useMemo } from 'react';
import type { Tool } from '@src/types/mcp';
import { useAvailableTools, useToolExecution, useToolEnablement } from '../../../hooks';
import { useToolStore } from '../../../stores/tool.store';
import { logMessage } from '@src/utils/helpers';
import { Icon } from '../ui';
import { cn } from '@src/lib/utils';
import { createLogger } from '@extension/shared/lib/logger';
import { META_TOOLS } from '@src/core/metaTools';
import {
  loadWorkspacePresets,
  saveCustomWorkspacePreset,
  deleteCustomWorkspacePreset,
  matchBuiltinPresetTools,
  shouldRequireConfirmation,
  toggleToolSafetyLock,
  type WorkspacePreset,
} from '../../../utils/studioFeatures';


const logger = createLogger('AvailableTools');

interface ExtendedTool extends Tool {
  displayName?: string;
  originalName?: string;
}


interface AvailableToolsProps {
  tools: Tool[];
  onExecute: (tool: Tool) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

interface ToolItemProps {
  tool: ExtendedTool;
  isEnabled: boolean;
  requiresConfirm: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  onToggleEnabled: () => void;
  onToggleSafety: () => void;
}

const EXPANDED_GROUPS_KEY = 'mcpSuperAssistant.expandedToolGroups';

const loadExpandedGroups = (): Set<string> => {
  try {
    const raw = localStorage.getItem(EXPANDED_GROUPS_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
};

// Single tool row + safety lock pill + expandable schema detail. Local to this file only.
const ToolItem: React.FC<ToolItemProps> = ({
  tool,
  isEnabled,
  requiresConfirm,
  expanded,
  onToggleExpand,
  onToggleEnabled,
  onToggleSafety,
}) => {
  const displayName = tool.displayName || tool.name;

  return (
    <div className="border-b border-[#E8D7AD] last:border-b-0">
      <div
        className="flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer transition-colors duration-150 hover:bg-[#FDF3D6]"
        onClick={onToggleExpand}>
        <div className="flex items-center gap-2 min-w-0">
          <Icon
            name="chevron-right"
            size="sm"
            className={cn('text-[#546D6E] transition-transform shrink-0', expanded ? 'rotate-90' : '')}
          />
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={e => {
              e.stopPropagation();
              onToggleEnabled();
            }}
            onClick={e => e.stopPropagation()}
            className="h-3.5 w-3.5 rounded accent-[#359FA0] shrink-0"
          />
          <span
            className={cn(
              'text-xs font-medium truncate',
              isEnabled ? 'text-[#172B2D]' : 'text-[#637877]',
            )}>
            {displayName}
          </span>
        </div>
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onToggleSafety();
          }}
          title={
            requiresConfirm
              ? 'Safety Guard: Ask confirmation before auto-running (click to allow Auto)'
              : 'Safety Guard: Auto-run allowed (click to require Confirm)'
          }
          className={cn(
            'px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border shrink-0 transition-colors',
            requiresConfirm
              ? 'bg-[#FCE8E4] border-[#E8B2AA] text-[#C94A38] hover:bg-[#F7D7D0]'
              : 'bg-[#E2F4F2] border-[#B6DFDC] text-[#287C7D] hover:bg-[#D5EEEC]',
          )}>
          {requiresConfirm ? 'Ask' : 'Auto'}
        </button>
      </div>

      {expanded && (
        <div className="px-3 py-2 bg-[#FDF3D6] border-t border-[#E8D7AD]">
          {tool.description && (
            <p className="mb-2 text-xs text-[#3D5557]">{tool.description}</p>
          )}
          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#287C7D]">Schema</div>
          <pre className="text-[11px] font-mono p-2 rounded-md max-h-48 overflow-y-auto whitespace-pre-wrap bg-[#172B2D] text-[#D2E5E6] border border-[#2C4C4F]">
            {(() => {
              try {
                const schema = (tool as any).schema || (tool as any).input_schema;
                if (!schema) return 'No schema available';

                const schemaObject = typeof schema === 'string' ? JSON.parse(schema) : schema;
                return JSON.stringify(schemaObject, null, 2);
              } catch (error) {
                logger.error('Error processing tool schema:', error);
                const schema = (tool as any).schema || (tool as any).input_schema;
                return typeof schema === 'string' ? schema : 'Invalid schema format';
              }
            })()}
          </pre>
        </div>
      )}
    </div>
  );
};

const AvailableTools: React.FC<AvailableToolsProps> = ({ tools, onExecute, onRefresh, isRefreshing }) => {
  // Use Zustand hooks for tool management
  const { tools: storeTools } = useAvailableTools();
  const { executions, isExecuting } = useToolExecution();
  const { enabledTools, enableTool, disableTool, enableAllTools, disableAllTools, isToolEnabled, loadToolEnablementState, isLoadingEnablement } = useToolEnablement();
  const setEnabledTools = useToolStore(s => s.setEnabledTools);

  const [searchTerm, setSearchTerm] = useState('');
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set());
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(loadExpandedGroups);
  const [isLoaded, setIsLoaded] = useState(false);

  // Workspace Presets & Safety Guard Reactivity
  const [presets, setPresets] = useState<WorkspacePreset[]>(() => loadWorkspacePresets());
  const [activePresetId, setActivePresetId] = useState<string>('');
  const [addingPreset, setAddingPreset] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [safetyRev, setSafetyRev] = useState(0);

  useEffect(() => {
    const syncFeatures = () => {
      setPresets(loadWorkspacePresets());
      setSafetyRev(r => r + 1);
    };
    window.addEventListener('artcraft:studio-features-updated', syncFeatures);
    return () => window.removeEventListener('artcraft:studio-features-updated', syncFeatures);
  }, []);

  // Use tools from store if available, fallback to props
  const effectiveTools = storeTools.length > 0 ? storeTools : tools;

  // Memoize effective tools length to prevent excessive logging
  const effectiveToolsCount = useMemo(() => effectiveTools.length, [effectiveTools.length]);

  // Reduced debug logging - only log when tool count changes significantly
  useEffect(() => {
    if (effectiveToolsCount > 0) {
      logMessage(`[AvailableTools] ${effectiveToolsCount} tools available`);
    }
  }, [effectiveToolsCount]);

  // Mark component as loaded after initial render
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setIsLoaded(true);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, []);

  // Load tool enablement state on component mount
  useEffect(() => {
    if (effectiveTools.length > 0) {
      loadToolEnablementState();
    }
  }, [effectiveTools.length, loadToolEnablementState]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const toggleToolExpansion = (toolName: string) => {
    const newExpandedTools = new Set(expandedTools);
    if (newExpandedTools.has(toolName)) {
      newExpandedTools.delete(toolName);
    } else {
      newExpandedTools.add(toolName);
    }
    setExpandedTools(newExpandedTools);
  };

  const toggleGroupExpansion = (groupName: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      next.has(groupName) ? next.delete(groupName) : next.add(groupName);
      try {
        localStorage.setItem(EXPANDED_GROUPS_KEY, JSON.stringify([...next]));
      } catch {
        /* ponytail: persistence is best-effort; session-only if storage blocked */
      }
      return next;
    });
  };

  // Group tools by category and filter — memoized. Always sorted so rows never jump on toggle.
  const groupedTools = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const filtered = (effectiveTools || []).filter(
      tool =>
        tool.name.toLowerCase().includes(term) ||
        (tool.description && tool.description.toLowerCase().includes(term)),
    );

    const grouped: Record<string, ExtendedTool[]> = {};
    filtered.forEach(tool => {
      let groupName: string;
      let displayName: string;
      const dotIndex = tool.name.indexOf('.');
      if (META_TOOLS.has(tool.name)) {
        groupName = 'Discovery';
        displayName = tool.name;
      } else if (tool.name.startsWith('browser_')) {
        groupName = 'Browser';
        displayName = tool.name;
      } else if (dotIndex > 0) {
        groupName = tool.name.substring(0, dotIndex);
        displayName = tool.name.substring(dotIndex + 1);
      } else {
        groupName = 'Server';
        displayName = tool.name;
      }
      (grouped[groupName] ||= []).push({
        ...tool,
        displayName,
        originalName: tool.name,
      } as ExtendedTool);
    });

    Object.keys(grouped).forEach(g =>
      grouped[g].sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name)),
    );
    return grouped;
  }, [effectiveTools, searchTerm]);

  const handleExecute = (tool: Tool) => {
    logMessage(`[AvailableTools] Executing tool: ${tool.name}`);
    onExecute(tool);
  };

  const handleRefresh = () => {
    logMessage('[AvailableTools] Refreshing available tools');
    onRefresh();
  };

  // Toggles apply instantly (no staging / Save-Discard flow).
  const handleToggleTool = (toolName: string) => {
    if (isToolEnabled(toolName)) {
      disableTool(toolName);
      logMessage(`[AvailableTools] Tool disabled: ${toolName}`);
    } else {
      enableTool(toolName);
      logMessage(`[AvailableTools] Tool enabled: ${toolName}`);
    }
  };

  const handleEnableAll = () => {
    enableAllTools();
    logMessage('[AvailableTools] All tools enabled');
  };

  const handleDisableAll = () => {
    setActivePresetId('');
    disableAllTools();
    logMessage('[AvailableTools] All tools disabled');
  };

  const handleApplyPreset = (preset: WorkspacePreset) => {
    const allNames = effectiveTools.map(t => t.name);
    const nextNames = preset.builtin
      ? matchBuiltinPresetTools(preset.matcher, allNames)
      : (preset.toolNames || []).filter(n => allNames.includes(n));
    setEnabledTools(nextNames);
    setActivePresetId(preset.id);
    logMessage(`[AvailableTools] Applied preset "${preset.name}" (${nextNames.length} tools)`);
  };

  const handleCreatePreset = () => {
    if (!presetNameInput.trim()) return;
    const saved = saveCustomWorkspacePreset(presetNameInput, Array.from(enabledTools));
    setPresets(loadWorkspacePresets());
    setActivePresetId(saved.id);
    setPresetNameInput('');
    setAddingPreset(false);
  };

  const handleDeletePreset = (id: string) => {
    deleteCustomWorkspacePreset(id);
    setPresets(loadWorkspacePresets());
    if (activePresetId === id) setActivePresetId('');
  };

  // Group-level operations
  const handleToggleGroup = (serverName: string, tools: ExtendedTool[]) => {
    const allEnabled = tools.every(tool => isToolEnabled(tool.originalName || tool.name));

    tools.forEach(tool => {
      const toolName = tool.originalName || tool.name;
      if (allEnabled) {
        disableTool(toolName);
      } else {
        enableTool(toolName);
      }
    });

    logMessage(`[AvailableTools] Group ${serverName} ${allEnabled ? 'disabled' : 'enabled'}`);
  };

  // Calculate total tools count
  const totalToolsCount = useMemo(
    () => Object.values(groupedTools).reduce((acc, tools) => acc + tools.length, 0),
    [groupedTools],
  );
  const enabledCount = useMemo(
    () =>
      Object.values(groupedTools)
        .flat()
        .filter(tool => enabledTools.has(tool.originalName || tool.name)).length,
    [groupedTools, enabledTools],
  );

  const isGroupEnabled = (tools: ExtendedTool[]) => {
    return tools.every(tool => isToolEnabled(tool.originalName || tool.name));
  };

  const isGroupPartiallyEnabled = (tools: ExtendedTool[]) => {
    const enabledCount = tools.filter(tool => isToolEnabled(tool.originalName || tool.name)).length;
    return enabledCount > 0 && enabledCount < tools.length;
  };

  return (
    <div>
      {/* Sticky toolbar: search + refresh, then count + bulk actions */}
      <div className="sticky top-0 z-10 bg-[#FFF0C5] pt-0.5 pb-2 space-y-2">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Icon
              name="search"
              size="sm"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#637877]"
            />
            <input
              type="text"
              placeholder="Search tools..."
              value={searchTerm}
              onChange={handleSearchChange}
              className="w-full h-8 pl-8 pr-2 text-xs rounded-md border border-[#DFCA96] bg-[#FFF8E6] text-[#172B2D] placeholder:text-[#637877] focus:outline-none focus:border-[#359FA0]"
            />
          </div>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            aria-label="Refresh tools"
            title="Refresh tools"
            className="h-8 w-8 flex items-center justify-center rounded-md border border-[#DFCA96] bg-[#FFF8E6] text-[#3D5557] hover:text-[#172B2D] hover:bg-[#FDF3D6] transition-colors duration-150 disabled:opacity-50">
            <Icon name="refresh" size="sm" className={cn(isRefreshing ? 'animate-spin' : '')} />
          </button>
        </div>

        <div className="flex items-center justify-between text-xs text-[#546D6E] tabular-nums">
          <span className="font-medium">
            {enabledCount} of {totalToolsCount} enabled
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={handleEnableAll}
              disabled={isRefreshing || isLoadingEnablement || totalToolsCount === 0}
              className="font-semibold text-[#287C7D] hover:text-[#359FA0] hover:underline disabled:opacity-50 disabled:no-underline">
              Enable all
            </button>
            <button
              onClick={handleDisableAll}
              disabled={isRefreshing || isLoadingEnablement || totalToolsCount === 0}
              className="font-semibold text-[#D95D22] hover:text-[#FF8C52] hover:underline disabled:opacity-50 disabled:no-underline">
              Disable all
            </button>
          </div>
        </div>

        {/* Workspace Presets Strip */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#287C7D] mr-0.5">Presets</span>
          {presets.map(preset => {
            const active = activePresetId === preset.id;
            return (
              <span
                key={preset.id}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors',
                  active
                    ? 'bg-[#359FA0] border-[#287C7D] text-[#FFFDF5]'
                    : 'bg-[#FFF8E6] border-[#DFCA96] text-[#172B2D] hover:bg-[#F3DFAD]',
                )}>
                <button
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="leading-none">
                  {preset.name}
                </button>
                {!preset.builtin && (
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(preset.id)}
                    title={`Delete preset ${preset.name}`}
                    className={cn(
                      'ml-0.5 leading-none font-bold',
                      active ? 'text-[#FFFDF5]/80 hover:text-[#FFFDF5]' : 'text-[#C94A38]',
                    )}>
                    ×
                  </button>
                )}
              </span>
            );
          })}
          <button
            type="button"
            onClick={() => setAddingPreset(v => !v)}
            className="rounded-full border border-[#DFCA96] bg-[#FFFDF5] px-2 py-0.5 text-[10px] font-bold text-[#D95D22] hover:bg-[#FDF3D6]">
            {addingPreset ? 'Close' : '+ Save'}
          </button>
        </div>

        {addingPreset && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <input
              type="text"
              value={presetNameInput}
              onChange={e => setPresetNameInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCreatePreset();
                }
              }}
              placeholder="Preset name (e.g. FigCraft Core)"
              className="flex-1 h-7 px-2 text-xs rounded border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] placeholder:text-[#637877] focus:outline-none focus:border-[#359FA0]"
            />
            <button
              type="button"
              onClick={handleCreatePreset}
              className="h-7 px-2.5 rounded bg-[#FF8C52] hover:bg-[#F0783D] text-[11px] font-bold text-[#FFFDF5]">
              Save
            </button>
          </div>
        )}
      </div>

      {(isRefreshing || isLoadingEnablement) && (
        <div className="flex items-center justify-center gap-2 py-8 text-[#546D6E]">
          <Icon name="refresh" className="w-5 h-5 animate-spin text-[#359FA0]" />
          <span className="text-sm">{isRefreshing ? 'Refreshing tools...' : 'Loading tool preferences...'}</span>
        </div>
      )}

      {!isRefreshing && !isLoadingEnablement && totalToolsCount === 0 && (
        <div className="text-center py-8 text-[#546D6E]">
          {searchTerm ? (
            <>
              <Icon name="search" className="w-8 h-8 mx-auto mb-2 text-[#D6BE85]" />
              <p className="text-sm font-medium text-[#172B2D]">No tools match your search</p>
              <p className="text-xs mt-1">Try a different search term</p>
            </>
          ) : (
            <>
              <Icon name="box" className="w-8 h-8 mx-auto mb-2 text-[#D6BE85]" />
              <p className="text-sm font-medium text-[#172B2D]">{!isLoaded ? 'Loading tools...' : 'No tools available'}</p>
              <p className="text-xs mt-1">
                {isLoaded ? (
                  <>
                    Check your bridge connection or{' '}
                    <button onClick={handleRefresh} className="text-[#287C7D] font-semibold hover:underline">
                      refresh
                    </button>
                  </>
                ) : (
                  'Please wait while we connect to the server'
                )}
              </p>
            </>
          )}
        </div>
      )}

      {!isRefreshing && !isLoadingEnablement && totalToolsCount > 0 && (
        <div className="space-y-2">
          {/* Render grouped tools */}
          {Object.entries(groupedTools).sort(([a], [b]) => a.localeCompare(b)).map(([serverName, tools]) => {
            const groupEnabled = isGroupEnabled(tools);
            const groupPartiallyEnabled = isGroupPartiallyEnabled(tools);
            const groupExpanded = searchTerm.trim() !== '' || expandedGroups.has(serverName);

            return (
              <div key={serverName} className="border border-[#D6BE85] rounded-lg overflow-hidden bg-[#FFF8E6]">
                {/* Group Header */}
                <div
                  className="flex items-center gap-2 px-3 py-2 bg-[#F3DFAD] border-b border-[#DFCA96]/60 cursor-pointer select-none"
                  onClick={() => toggleGroupExpansion(serverName)}>
                  <Icon
                    name="chevron-right"
                    size="sm"
                    className={cn('text-[#3D5557] transition-transform', groupExpanded ? 'rotate-90' : '')}
                  />
                  <input
                    type="checkbox"
                    checked={groupEnabled}
                    ref={el => {
                      if (el) el.indeterminate = groupPartiallyEnabled;
                    }}
                    onChange={() => handleToggleGroup(serverName, tools)}
                    onClick={e => e.stopPropagation()}
                    className="h-3.5 w-3.5 rounded accent-[#359FA0]"
                  />
                  <span className="text-xs font-bold text-[#172B2D]">{serverName}</span>
                  <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E2F4F2] text-[#287C7D] border border-[#B6DFDC] tabular-nums">
                    {tools.filter(t => isToolEnabled(t.originalName || t.name)).length}/{tools.length}
                  </span>
                </div>

                {/* Group Tools */}
                {groupExpanded && (
                  <div className="bg-[#FFF8E6]">
                    {tools.map(tool => {
                      const toolName = tool.originalName || tool.name;
                      // safetyRev dependency ensures lock badge updates cleanly
                      void safetyRev;
                      const reqConfirm = shouldRequireConfirmation(toolName);
                      return (
                        <ToolItem
                          key={toolName}
                          tool={tool}
                          isEnabled={isToolEnabled(toolName)}
                          requiresConfirm={reqConfirm}
                          expanded={expandedTools.has(toolName)}
                          onToggleExpand={() => toggleToolExpansion(toolName)}
                          onToggleEnabled={() => handleToggleTool(toolName)}
                          onToggleSafety={() => {
                            toggleToolSafetyLock(toolName);
                            setSafetyRev(r => r + 1);
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AvailableTools;
