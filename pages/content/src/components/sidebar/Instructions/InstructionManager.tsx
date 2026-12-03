import type React from 'react';
import { useState, useEffect, useCallback, useMemo } from 'react';
// import { generateInstructions } from './instructionGenerator';
import { generateInstructionsJson } from './instructionGeneratorJson';
import { generateInstructionsCompact } from './instructionGeneratorCompact';
import { useUserPreferences, useToolEnablement } from '../../../hooks';
import { useToolStore } from '../../../stores/tool.store';
import { cn } from '@src/lib/utils';
import { logMessage } from '@src/utils/helpers';
import { createLogger } from '@extension/shared/lib/logger';
import {
  loadQuickPrompts,
  addQuickPrompt,
  deleteQuickPrompt,
  type QuickPrompt,
} from '../../../utils/studioFeatures';
import {
  SKILLS_HUB_EVENT,
  buildActiveSkillsBlock,
  fetchBundledSkillsPack,
  loadActiveSkillIds,
  loadCustomSkills,
  mergeAllSkills,
  type StudioSkill,
} from '../../../utils/skillsHub';
import SkillsHubPanel from './SkillsHubPanel';

// Create a global shared state for instructions

const logger = createLogger('InstructionManager');

export const instructionsState = {
  instructions: '',
  updating: false, // Flag to prevent circular updates
  setInstructions: (newInstructions: string) => {
    // Don't update if the value hasn't changed
    if (instructionsState.instructions === newInstructions) {
      return;
    }

    // Prevent recursive updates
    if (instructionsState.updating) {
      logger.warn('[InstructionsState] Prevented recursive update');
      return;
    }

    // Set flag to prevent circular updates
    instructionsState.updating = true;
    instructionsState.instructions = newInstructions;

    logger.debug(`Broadcasting instruction update to ${instructionsState.listeners.length} listeners`);

    // Call all registered listeners when instructions change
    try {
      instructionsState.listeners.forEach((listener, index) => {
        try {
          listener(newInstructions);
        } catch (error) {
          logger.error(`Error in listener ${index}:`, error);
        }
      });
    } finally {
      // Reset flag immediately after all listeners have been called
      instructionsState.updating = false;
    }
  },
  listeners: [] as ((instructions: string) => void)[],
  subscribe: (listener: (instructions: string) => void) => {
    instructionsState.listeners.push(listener);
    logger.debug(`Listener subscribed (total: ${instructionsState.listeners.length})`);
    // Return unsubscribe function
    return () => {
      const index = instructionsState.listeners.indexOf(listener);
      if (index !== -1) {
        instructionsState.listeners.splice(index, 1);
        logger.debug(`Listener unsubscribed (total: ${instructionsState.listeners.length})`);
      }
    };
  },
};

interface InstructionManagerProps {
  adapter: any;
  tools: Array<{ name: string; schema: string; description: string }>;
}

// Button component for consistent styling
interface ActionButtonProps {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  success?: boolean;
  color: 'blue' | 'green' | 'red' | 'amber' | 'purple' | 'slate';
  label: string;
}

const ActionButton: React.FC<ActionButtonProps> = ({ onClick, disabled, loading, success, color, label }) => {
  // Primary Coral CTA for Save, Warm Studio Surface for secondary actions.
  const isPrimary = color === 'green';
  const activeStyles = isPrimary
    ? 'bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5] font-semibold'
    : 'border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] hover:bg-[#FDF3D6] font-semibold';
  const disabledStyles = 'bg-[#E8D7AD] text-[#637877] cursor-not-allowed';

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        'h-7 px-2.5 text-xs rounded-md min-w-[60px] text-center transition-colors duration-150',
        disabled || loading ? disabledStyles : activeStyles,
      )}>
      {loading ? `${label}...` : success ? `${label} ✓` : label}
    </button>
  );
};

const InstructionManager: React.FC<InstructionManagerProps> = ({ adapter, tools }) => {
  // Use Zustand hooks for user preferences and tool enablement
  const { preferences, updatePreferences } = useUserPreferences();
  const { enabledTools: enabledToolsSet, isToolEnabled } = useToolEnablement();

  const [instructions, setInstructions] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isInserting, setIsInserting] = useState(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [insertSuccess, setInsertSuccess] = useState(false);
  const [attachSuccess, setAttachSuccess] = useState(false);

  // Custom instructions state - get from preferences
  const [customInstructions, setCustomInstructions] = useState(preferences.customInstructions || '');
  const [customInstructionsEnabled, setCustomInstructionsEnabled] = useState(preferences.customInstructionsEnabled || false);
  const [isEditingCustom, setIsEditingCustom] = useState(false);

  // Quick Prompt Chips state
  const [quickPrompts, setQuickPrompts] = useState<QuickPrompt[]>(() => loadQuickPrompts());
  const [addingPrompt, setAddingPrompt] = useState(false);
  const [qpLabel, setQpLabel] = useState('');
  const [qpText, setQpText] = useState('');
  const [insertedChipId, setInsertedChipId] = useState<string | null>(null);

  // Antigravity Skills Hub state
  const [bundledSkills, setBundledSkills] = useState<StudioSkill[]>([]);
  const [customSkills, setCustomSkills] = useState<StudioSkill[]>(() => loadCustomSkills());
  const [activeSkillIds, setActiveSkillIds] = useState<string[]>(() => loadActiveSkillIds());

  useEffect(() => {
    let alive = true;
    void fetchBundledSkillsPack().then(pack => {
      if (alive) setBundledSkills(pack);
    });
    const syncPrompts = () => setQuickPrompts(loadQuickPrompts());
    const syncSkills = () => {
      setCustomSkills(loadCustomSkills());
      setActiveSkillIds(loadActiveSkillIds());
    };
    window.addEventListener('artcraft:studio-features-updated', syncPrompts);
    window.addEventListener(SKILLS_HUB_EVENT, syncSkills);
    return () => {
      alive = false;
      window.removeEventListener('artcraft:studio-features-updated', syncPrompts);
      window.removeEventListener(SKILLS_HUB_EVENT, syncSkills);
    };
  }, []);

  const handleInsertQuickPrompt = (qp: QuickPrompt) => {
    try {
      adapter.insertTextIntoInput(qp.text);
      setInsertedChipId(qp.id);
      window.setTimeout(() => setInsertedChipId(null), 1200);
    } catch (error) {
      logger.error('Error inserting quick prompt:', error);
    }
  };

  const handleAddQuickPrompt = () => {
    if (!qpLabel.trim() || !qpText.trim()) return;
    addQuickPrompt(qpLabel, qpText);
    setQuickPrompts(loadQuickPrompts());
    setQpLabel('');
    setQpText('');
    setAddingPrompt(false);
  };

  const handleDeleteQuickPrompt = (id: string) => {
    deleteQuickPrompt(id);
    setQuickPrompts(loadQuickPrompts());
  };

  // Memoize tools to prevent unnecessary regeneration - use deep comparison of tool data
  const toolsSignature = useMemo(() => {
    return tools.map(tool => `${tool.name}:${tool.description || ''}`).sort().join('|');
  }, [tools]);

  // Memoize enabled tools signature to track changes in tool enablement
  const enabledToolsSignature = useMemo(() => {
    const enabledToolNames = tools
      .filter(tool => isToolEnabled(tool.name))
      .map(tool => tool.name)
      .sort()
      .join('|');
    return enabledToolNames;
  }, [tools, isToolEnabled, enabledToolsSet]);

  // Filter tools to only include enabled ones for instruction generation
  const enabledTools = useMemo(() => {
    return tools.filter(tool => isToolEnabled(tool.name));
  }, [tools, isToolEnabled, enabledToolsSet]);

  const activeSkillsBlock = useMemo(() => {
    const merged = mergeAllSkills(bundledSkills, customSkills);
    return buildActiveSkillsBlock(merged, activeSkillIds);
  }, [bundledSkills, customSkills, activeSkillIds]);

  // Memoize custom instructions + active skills key to prevent unnecessary updates
  const customInstructionsKey = useMemo(() => {
    return `${customInstructionsEnabled}:${customInstructions}:${activeSkillsBlock}`;
  }, [customInstructions, customInstructionsEnabled, activeSkillsBlock]);

  // Update local state when preferences change
  useEffect(() => {
    setCustomInstructions(preferences.customInstructions || '');
    setCustomInstructionsEnabled(preferences.customInstructionsEnabled || false);
  }, [preferences]);

  // Generate instructions with custom instructions + active Antigravity skills
  const generateCurrentInstructions = useCallback(() => {
    const userCustom = customInstructionsEnabled ? customInstructions.trim() : '';
    const mergedCustom = [userCustom, activeSkillsBlock].filter(Boolean).join('\n\n');
    const mergedEnabled = Boolean(mergedCustom);

    if (!enabledTools || enabledTools.length === 0) {
      if (activeSkillsBlock) {
        return `[ArtCraft Studio Skills — provided by the user's browser extension]\n\n${mergedCustom}\n\nUser request starts here:\n`;
      }
    }

    return preferences.promptMode === 'full'
      ? generateInstructionsJson(enabledTools, mergedCustom, mergedEnabled)
      : generateInstructionsCompact(enabledTools, mergedCustom, mergedEnabled);
  }, [enabledTools, customInstructions, customInstructionsEnabled, activeSkillsBlock, preferences.promptMode]);

  // Memoize the actual current instructions to prevent unnecessary re-calculations
  const currentInstructions = useMemo(() => {
    return generateCurrentInstructions();
  }, [generateCurrentInstructions]);

  // Update instructions when tools or tool enablement changes or custom instructions change
  useEffect(() => {
    // Also runs with zero tools so the popover gets the "No tools available" text instead of loading forever
    logMessage(`[InstructionManager] Regenerating instructions based on ${enabledTools.length}/${tools.length} enabled tools`);
    setInstructions(currentInstructions);
    // Force update global state to ensure sync
    instructionsState.setInstructions(currentInstructions);

    return () => {
      logMessage('[InstructionManager] Cleaning up instruction generator effect');
    };
  }, [toolsSignature, enabledToolsSignature, customInstructionsKey, currentInstructions, enabledTools.length, tools.length]);

  // Force instruction regeneration and global sync when enablement changes
  const forceInstructionUpdate = useCallback(() => {
    if (tools.length > 0) {
      const newInstructions = generateCurrentInstructions();
      logMessage(`[InstructionManager] Force updating instructions based on ${enabledTools.length}/${tools.length} enabled tools`);
      setInstructions(newInstructions);
      // Force global state update
      instructionsState.setInstructions(newInstructions);
    }
  }, [tools.length, generateCurrentInstructions, enabledTools.length]);

  // Watch for changes in enabled tools count and force update when it changes
  const [previousEnabledCount, setPreviousEnabledCount] = useState(enabledTools.length);
  useEffect(() => {
    if (previousEnabledCount !== enabledTools.length) {
      setPreviousEnabledCount(enabledTools.length);
      // Small delay to ensure store updates have propagated
      setTimeout(() => {
        forceInstructionUpdate();
      }, 50);
    }
  }, [enabledTools.length, previousEnabledCount, forceInstructionUpdate]);

  // Debug effect to monitor instruction changes
  useEffect(() => {
    logMessage(`[InstructionManager] Instructions updated (${instructions.length} chars)`);
  }, [instructions]);

  // Enhanced tool enablement change detection using a simpler approach
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;
    
    // Create a function to check for changes and update instructions
    const checkAndUpdateInstructions = () => {
      if (tools.length > 0) {
        const newInstructions = generateCurrentInstructions();
        if (newInstructions !== instructions) {
          logMessage('[InstructionManager] Detected tool enablement change, updating instructions');
          setInstructions(newInstructions);
          instructionsState.setInstructions(newInstructions);
        }
      }
    };

    // Set up a periodic check (every 500ms) to catch any missed updates
    timeoutId = setInterval(checkAndUpdateInstructions, 500);

    return () => {
      clearInterval(timeoutId);
    };
  }, [tools.length, generateCurrentInstructions, instructions]);

  // Update global state when local state changes - separate effect for reliability
  useEffect(() => {
    // Don't update if we're in the middle of a global state update
    if (instructionsState.updating) {
      return;
    }

    // Always update global state when local instructions change (unless it's from global state update)
    if (instructionsState.instructions !== instructions && instructions) {
      logMessage('[InstructionManager] Updating global state with new instructions');
      instructionsState.setInstructions(instructions);
    }
  }, [instructions]);

  // Update local state when global state changes (sync with MCPPopover)
  useEffect(() => {
    const unsubscribe = instructionsState.subscribe(newInstructions => {
      // Only update local state if it's different from current instructions
      if (newInstructions !== instructions) {
        logMessage('[InstructionManager] Syncing instructions from global state');
        setInstructions(newInstructions);
      }
    });

    return unsubscribe;
  }, []); // Empty dependency array to avoid recreating subscription

  const handleInsertInChat = useCallback(async () => {
    if (!instructions) return;

    setIsInserting(true);
    setInsertSuccess(false);
    try {
      logMessage('Inserting instructions into chat');
      adapter.insertTextIntoInput(instructions);
      setInsertSuccess(true);
      setTimeout(() => setInsertSuccess(false), 2000);
    } catch (error) {
      logger.error('Error inserting instructions:', error);
    } finally {
      setIsInserting(false);
    }
  }, [adapter, instructions]);

  const handleCopyToClipboard = useCallback(async () => {
    if (!instructions) return;

    setIsCopying(true);
    setCopySuccess(false);
    try {
      logMessage('Copying instructions to clipboard');
      await navigator.clipboard.writeText(instructions);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (error) {
      logger.error('Error copying instructions to clipboard:', error);
    } finally {
      setIsCopying(false);
    }
  }, [instructions]);

  const handleAttachAsFile = useCallback(async () => {
    if (!instructions || !adapter.supportsFileUpload()) return;

    setIsAttaching(true);
    setAttachSuccess(false);
    try {
      const isPerplexity = adapter.name === 'Perplexity';
      const isGemini = adapter.name === 'Gemini';
      const fileType = isPerplexity || isGemini ? 'text/plain' : 'text/markdown';
      const fileExtension = isPerplexity || isGemini ? '.txt' : '.md';
      const fileName = `instructions${fileExtension}`;

      logMessage(`Attaching instructions as ${fileName}`);
      const file = new File([instructions], fileName, { type: fileType });
      await adapter.attachFile(file);
      setAttachSuccess(true);
      setTimeout(() => setAttachSuccess(false), 2000);
    } catch (error) {
      logger.error('Error attaching instructions as file:', error);
    } finally {
      setIsAttaching(false);
    }
  }, [adapter, instructions]);

  const handleSave = useCallback(() => {
    setIsEditing(false);
    // Update global state
    instructionsState.setInstructions(instructions);
  }, [instructions]);

  const handleCancel = useCallback(() => {
    const originalInstructions = generateCurrentInstructions();
    setInstructions(originalInstructions);
    // Update global state
    instructionsState.setInstructions(originalInstructions);
    setIsEditing(false);
  }, [generateCurrentInstructions]);

  // Custom instructions handlers
  const handleCustomInstructionsToggle = useCallback(async (enabled: boolean) => {
    setCustomInstructionsEnabled(enabled);
    try {
      updatePreferences({ customInstructionsEnabled: enabled });
      logMessage(`Custom instructions ${enabled ? 'enabled' : 'disabled'}`);
    } catch (error) {
      logMessage(`Error saving custom instructions toggle: ${error}`);
    }
  }, [updatePreferences]);

  const handleCustomInstructionsSave = useCallback(async () => {
    setIsEditingCustom(false);
    try {
      updatePreferences({ customInstructions });
      logMessage('Custom instructions saved');
    } catch (error) {
      logMessage(`Error saving custom instructions: ${error}`);
    }
  }, [customInstructions, updatePreferences]);

  const handleCustomInstructionsCancel = useCallback(() => {
    setCustomInstructions(preferences.customInstructions || '');
    setIsEditingCustom(false);
  }, [preferences]);

  return (
    <div className="space-y-3 pt-0.5">
      {/* Quick Prompt Chips Panel */}
      <div className="rounded-lg bg-[#FFF8E6] shadow-sm border border-[#D6BE85] sidebar-card">
        <div className="px-3 py-1.5 bg-[#F3DFAD] border-b border-[#DFCA96] flex justify-between items-center">
          <span className="text-xs font-bold text-[#172B2D]">Quick Prompts</span>
          <button
            type="button"
            onClick={() => setAddingPrompt(v => !v)}
            className="h-6 px-2 rounded text-[11px] font-bold border border-[#DFCA96] bg-[#FFFDF5] text-[#D95D22] hover:bg-[#FDF3D6]">
            {addingPrompt ? 'Close' : '+ Add'}
          </button>
        </div>
        <div className="p-2.5 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.map(qp => {
              const justInserted = insertedChipId === qp.id;
              return (
                <span
                  key={qp.id}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    justInserted
                      ? 'bg-[#359FA0] border-[#287C7D] text-[#FFFDF5]'
                      : 'bg-[#FFFDF5] border-[#DFCA96] text-[#172B2D] hover:bg-[#FDF3D6]',
                  )}>
                  <button
                    type="button"
                    onClick={() => handleInsertQuickPrompt(qp)}
                    title={qp.text}
                    className="leading-none">
                    {justInserted ? 'Inserted ✓' : qp.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuickPrompt(qp.id)}
                    title={`Delete ${qp.label}`}
                    className={cn(
                      'ml-0.5 leading-none font-bold',
                      justInserted ? 'text-[#FFFDF5]/80' : 'text-[#637877] hover:text-[#C94A38]',
                    )}>
                    ×
                  </button>
                </span>
              );
            })}
          </div>
          {addingPrompt && (
            <div className="space-y-1.5 pt-1 border-t border-[#E8D7AD]">
              <input
                type="text"
                value={qpLabel}
                onChange={e => setQpLabel(e.target.value)}
                placeholder="Chip label (e.g. Review Layout)"
                className="w-full h-7 px-2 text-xs rounded border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] placeholder:text-[#637877] focus:outline-none focus:border-[#359FA0]"
              />
              <textarea
                value={qpText}
                onChange={e => setQpText(e.target.value)}
                placeholder="Prompt text to insert into chat..."
                className="w-full h-16 p-2 text-xs rounded border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] placeholder:text-[#637877] focus:outline-none focus:border-[#359FA0]"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddQuickPrompt}
                  className="h-7 px-3 rounded bg-[#FF8C52] hover:bg-[#F0783D] text-xs font-bold text-[#FFFDF5]">
                  Save Prompt
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Antigravity Skills Hub (117+ local skills & custom .md import) */}
      <SkillsHubPanel adapter={adapter} />

      {/* Custom Instructions Panel */}
      <div className="rounded-lg bg-[#FFF8E6] shadow-sm border border-[#D6BE85] sidebar-card">
        <div className="px-3 py-2 bg-[#F3DFAD] border-b border-[#DFCA96] flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#172B2D]">Custom Instructions</span>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={customInstructionsEnabled}
                onChange={e => handleCustomInstructionsToggle(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#359FA0]"
              />
              <span className="text-[11px] font-medium text-[#3D5557]">Enable</span>
            </label>
          </div>
          <div className="flex items-center gap-1.5">
            {isEditingCustom ? (
              <>
                <ActionButton onClick={handleCustomInstructionsSave} color="green" label="Save" />
                <ActionButton onClick={handleCustomInstructionsCancel} color="red" label="Cancel" />
              </>
            ) : (
              <ActionButton
                onClick={() => setIsEditingCustom(true)}
                color="blue"
                label="Edit"
                disabled={!customInstructionsEnabled}
              />
            )}
          </div>
        </div>

        <div className="p-2.5 bg-[#FFF8E6]">
          {isEditingCustom ? (
            <textarea
              value={customInstructions}
              onChange={e => setCustomInstructions(e.target.value)}
              placeholder="Enter your custom instructions here..."
              className="w-full h-32 p-2.5 text-xs font-mono border border-[#2C4C4F] rounded-md focus:outline-none focus:ring-1 focus:ring-[#359FA0] bg-[#172B2D] text-[#D2E5E6] placeholder:text-[#8AD6D1]/50"
            />
          ) : (
            <div className="max-h-32 overflow-y-auto">
              {customInstructionsEnabled && customInstructions ? (
                <pre className="text-[11px] font-mono bg-[#172B2D] border border-[#2C4C4F] p-2.5 rounded-md overflow-x-auto text-[#D2E5E6] whitespace-pre-wrap">
                  {customInstructions}
                </pre>
              ) : (
                <div className="text-xs text-[#546D6E] italic p-2">
                  {customInstructionsEnabled ? 'No custom instructions set' : 'Custom instructions disabled'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Instructions Panel */}
      <div className="rounded-lg bg-[#FFF8E6] shadow-sm border border-[#D6BE85] sidebar-card">
        <div className="px-3 py-2 bg-[#F3DFAD] border-b border-[#DFCA96] flex justify-between items-center">
          <span className="text-xs font-bold text-[#172B2D]">Active System Instructions</span>
          <div className="flex items-center gap-1.5">
            {isEditing ? (
              <>
                <ActionButton onClick={handleSave} color="green" label="Save" />
                <ActionButton onClick={handleCancel} color="red" label="Cancel" />
              </>
            ) : (
              <>
                <ActionButton onClick={() => setIsEditing(true)} color="blue" label="Edit" />
              </>
            )}
          </div>
        </div>

        <div className="p-2.5 bg-[#FFF8E6]">
          {isEditing ? (
            <textarea
              value={instructions}
              onChange={e => setInstructions(e.target.value)}
              className="w-full h-64 p-2.5 text-xs font-mono border border-[#2C4C4F] rounded-md focus:outline-none focus:ring-1 focus:ring-[#359FA0] bg-[#172B2D] text-[#D2E5E6]"
            />
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <pre className="text-[11px] font-mono bg-[#172B2D] border border-[#2C4C4F] p-2.5 rounded-md overflow-x-auto text-[#D2E5E6] whitespace-pre-wrap">
                {instructions}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InstructionManager;
