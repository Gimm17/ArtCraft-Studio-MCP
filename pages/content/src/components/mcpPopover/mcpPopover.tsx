import type React from 'react';
import { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useCurrentAdapter, useUserPreferences, useMCPState } from '../../hooks';
import PopoverPortal from './PopoverPortal';
import TabPickerPanel from './TabPickerPanel';
import PopoverSkillsView from './PopoverSkillsView';
import { instructionsState } from '../sidebar/Instructions/InstructionManager';
import { AutomationService } from '../../services/automation.service';
import { createLogger } from '@extension/shared/lib/logger';
import { telemetry } from '../../utils/telemetry';
import { loadQuickPrompts, type QuickPrompt } from '../../utils/studioFeatures';
import {
  SKILLS_HUB_EVENT,
  fetchBundledSkillsPack,
  loadActiveSkillIds,
  loadCustomSkills,
  mergeAllSkills,
  type StudioSkill,
} from '../../utils/skillsHub';


const logger = createLogger('mcpPopover');

export interface MCPToggleState {
  mcpEnabled: boolean;
  autoInsert: boolean;
  autoSubmit: boolean;
  autoExecute: boolean;
}

// Hook to detect dark mode
const useThemeDetector = () => {
  const [isDarkMode, setIsDarkMode] = useState(
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return isDarkMode;
};

// CSS for ArtCraft Studio Warm Compact Studio inline trigger, popover, hover overlay & flyout
const styles = `
.mcp-popover-container {
  position: relative;
  display: inline-block;
}

.mcp-main-button {
  display: flex;
  align-items: center;
  width: max-content;
  height: max-content;
  justify-content: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background-color: #F2DEAA;
  border: 1px solid #D6BE85;
  cursor: pointer;
  transition: all 0.2s ease;
  color: #172B2D;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, sans-serif;
  font-size: 13px;
  font-weight: 700;
  box-shadow: 0 1px 3px rgba(23, 43, 45, 0.14);
  letter-spacing: 0.2px;
  white-space: nowrap;
}

.mcp-main-button:hover {
  background-color: #FFF8E6;
  border-color: #FF8C52;
  box-shadow: 0 2px 6px rgba(255, 140, 82, 0.22);
}

.mcp-main-button:active {
  transform: translateY(1px);
  box-shadow: 0 0 1px rgba(23, 43, 45, 0.12);
}

.mcp-main-button.inactive {
  background-color: #FDF3D6;
  border-color: #DFCA96;
  color: #546D6E;
}

.mcp-popover {
  width: 650px;
  background-color: #FFF0C5;
  border-radius: 14px;
  box-shadow: 0 12px 32px rgba(23, 43, 45, 0.28), 0 4px 12px rgba(23, 43, 45, 0.16);
  padding: 0;
  z-index: 1000;
  border: 1px solid #D6BE85;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, sans-serif;
  overflow: visible;
  max-height: 90vh;
  position: relative;
  color: #172B2D;
}

.mcp-close-button {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: #FFF8E6;
  border: 1px solid #DFCA96;
  color: #3D5557;
  font-size: 14px;
  font-weight: 700;
  z-index: 1002;
  transition: all 0.2s ease;
}

.mcp-close-button:hover {
  background-color: #FF8C52;
  border-color: #D95D22;
  color: #FFFDF5;
}

.mcp-close-button:active {
  transform: scale(0.95);
}

/* Default arrow (positioned at the bottom for popover above trigger) */
.mcp-popover.position-above::after {
  content: '';
  position: absolute;
  bottom: -8px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
  width: 14px;
  height: 14px;
  background-color: #FFF0C5;
  border-right: 1px solid #D6BE85;
  border-bottom: 1px solid #D6BE85;
}

/* Arrow for popover positioned below the trigger */
.mcp-popover.position-below::after {
  content: '';
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%) rotate(-135deg);
  width: 14px;
  height: 14px;
  background-color: #FFF0C5;
  border-right: 1px solid #D6BE85;
  border-bottom: 1px solid #D6BE85;
}

.mcp-toggle-item {
  display: block;
  margin-bottom: 4px;
  padding: 8px 10px;
  cursor: pointer;
  border: 1px solid #DFCA96;
  border-radius: 8px;
  transition: background-color 0.15s ease, border-color 0.15s ease;
  box-sizing: border-box;
  width: 100%;
  background: #FFF8E6;
}

.mcp-toggle-item:hover {
  background-color: #FDF3D6;
  border-color: #359FA0;
}

.mcp-toggle-item:last-child {
  margin-bottom: 0;
}

.mcp-toggle-checkbox {
  position: relative;
  width: 36px;
  height: 18px;
  flex-shrink: 0;
  display: inline-block;
  margin-right: 10px;
  vertical-align: middle;
  border-radius: 34px;
}

.mcp-toggle-checkbox input {
  opacity: 0;
  width: 0;
  height: 0;
  margin: 0;
  padding: 0;
}

.mcp-toggle-slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #DFCA96;
  transition: .25s;
  border-radius: 34px;
  box-sizing: border-box;
  overflow: hidden;
}

.mcp-toggle-slider:before {
  position: absolute;
  content: "";
  height: 12px;
  width: 12px;
  left: 3px;
  bottom: 3px;
  background-color: #FFFDF5;
  transition: .25s;
  border-radius: 50%;
  box-shadow: 0 1px 2px rgba(23, 43, 45, 0.18);
  z-index: 1;
}

input:checked + .mcp-toggle-slider {
  background-color: #359FA0;
}

input:checked + .mcp-toggle-slider:before {
  transform: translateX(18px);
}

.mcp-toggle-label {
  font-size: 12.5px;
  color: #172B2D;
  font-weight: 600;
  letter-spacing: 0.1px;
  white-space: nowrap;
  vertical-align: middle;
}

.mcp-toggle-item.disabled {
  opacity: 0.6;
  cursor: not-allowed;
  background-color: #F5E2B2;
}

.mcp-toggle-item.disabled .mcp-toggle-slider {
  background-color: #DFCA96;
  cursor: not-allowed;
  border-radius: 34px;
  overflow: hidden;
}

.mcp-instruction-btn {
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 8px;
  font-weight: 600;
  transition: all 0.2s ease;
  box-shadow: 0 1px 2px rgba(23, 43, 45, 0.08);
}

.mcp-instruction-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 2px 6px rgba(23, 43, 45, 0.14);
}

.mcp-instruction-btn:active {
  transform: translateY(0);
}

.mcp-instructions-container {
  background-color: #172B2D;
  border: 1px solid #2C4C4F;
  border-radius: 10px;
  padding: 14px;
  font-family: 'Cascadia Mono', 'SFMono-Regular', Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  color: #D2E5E6;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.22);
  width: 100%;
  box-sizing: border-box;
  overflow-wrap: break-word;
}

.mcp-popover {
  position: relative;
}

.mcp-drag-handle {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 80px;
  height: 6px;
  cursor: move;
  z-index: 1001;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  background-color: #DFCA96;
  border-bottom-left-radius: 4px;
  border-bottom-right-radius: 4px;
  border: none;
}

.mcp-drag-handle:hover {
  background-color: #359FA0;
}

.mcp-drag-handle:hover .mcp-drag-handle-bar {
  background-color: #FFFDF5;
}

.mcp-drag-handle-bar {
  width: 12px;
  height: 3px;
  background-color: #546D6E;
  border-radius: 1.5px;
  margin: 0 1px;
  transition: background-color 0.2s ease;
}

@media (prefers-color-scheme: dark) {
  /* Keep Warm Compact Studio identity consistent across dark AI hosts */
  .mcp-main-button {
    background-color: #F2DEAA;
    border-color: #D6BE85;
    color: #172B2D;
  }

  .mcp-main-button:hover {
    background-color: #FFF8E6;
    border-color: #FF8C52;
    color: #172B2D;
  }

  .mcp-main-button.inactive {
    background-color: #FDF3D6;
    border-color: #DFCA96;
    color: #546D6E;
  }

  .mcp-popover {
    background-color: #FFF0C5;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42), 0 4px 12px rgba(0, 0, 0, 0.24);
    border: 1px solid #D6BE85;
    color: #172B2D;
    overflow: visible;
  }

  .mcp-popover.position-above::after,
  .mcp-popover.position-below::after {
    background-color: #FFF0C5;
    border-right: 1px solid #D6BE85;
    border-bottom: 1px solid #D6BE85;
  }

  .mcp-toggle-item {
    display: flex;
    justify-content: flex-start;
    align-items: center;
    border: 1px solid #DFCA96;
    background: #FFF8E6;
  }

  .mcp-toggle-item:hover {
    background-color: #FDF3D6;
    border-color: #359FA0;
  }

  .mcp-toggle-slider {
    background-color: #DFCA96;
  }

  input:checked + .mcp-toggle-slider {
    background-color: #359FA0;
  }

  .mcp-toggle-label {
    color: #172B2D;
  }

  .mcp-toggle-item.disabled {
    background-color: #F5E2B2;
  }

  .mcp-toggle-item.disabled .mcp-toggle-slider {
    background-color: #DFCA96;
    border-radius: 34px;
    overflow: hidden;
  }

  .mcp-instructions-container {
    background-color: #172B2D;
    border: 1px solid #2C4C4F;
    color: #D2E5E6;
    box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.25);
  }

  .mcp-close-button {
    background: #FFF8E6;
    border: 1px solid #DFCA96;
    color: #3D5557;
  }

  .mcp-close-button:hover {
    background-color: #FF8C52;
    border-color: #D95D22;
    color: #FFFDF5;
  }

  .mcp-drag-handle {
    background-color: #DFCA96;
    border: none;
  }

  .mcp-drag-handle-bar {
    background-color: #546D6E;
  }

  .mcp-drag-handle:hover {
    background-color: #359FA0;
  }

  .mcp-drag-handle:hover .mcp-drag-handle-bar {
    background-color: #FFFDF5;
  }
}

/* Hover overlay styles */
.mcp-hover-overlay {
  position: fixed !important;
  background: #FFF0C5 !important;
  border: 1px solid #D6BE85 !important;
  border-radius: 10px !important;
  box-shadow: 0 8px 24px rgba(23, 43, 45, 0.26), 0 2px 8px rgba(23, 43, 45, 0.14) !important;
  padding: 8px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 5px !important;
  align-items: stretch !important;
  opacity: 0 !important;
  visibility: hidden !important;
  transform: translateY(-8px) scale(0.95) !important;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1) !important;
  z-index: 2147483647 !important;
  white-space: nowrap !important;
  pointer-events: none !important;
  width: 158px !important;
  min-width: 158px !important;
  max-width: 158px !important;
  box-sizing: border-box !important;
  font-family: inherit !important;
  font-synthesis: none !important;
  text-rendering: optimizeLegibility !important;
  -webkit-font-smoothing: antialiased !important;
  -moz-osx-font-smoothing: grayscale !important;
}

.mcp-hover-overlay.visible {
  opacity: 1 !important;
  visibility: visible !important;
  transform: translateY(0) scale(1) !important;
  pointer-events: auto !important;
}

.mcp-hover-button {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  gap: 8px !important;
  padding: 8px 10px !important;
  border-radius: 7px !important;
  border: 1px solid #DFCA96 !important;
  background: #FFF8E6 !important;
  color: #172B2D !important;
  font-size: 12.5px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  transition: all 0.18s ease !important;
  width: 100% !important;
  min-width: 110px !important;
  max-width: none !important;
  box-sizing: border-box !important;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  text-align: left !important;
  letter-spacing: -0.01em !important;
  white-space: nowrap !important;
  overflow: hidden !important;
}

.mcp-hover-button:hover {
  background: #FF8C52 !important;
  border-color: #D95D22 !important;
  color: #FFFDF5 !important;
  transform: scale(1.02) !important;
  box-shadow: 0 2px 8px rgba(255, 140, 82, 0.25) !important;
}

.mcp-hover-button:active {
  transform: scale(0.98) !important;
}

@media (prefers-color-scheme: dark) {
  .mcp-hover-overlay {
    background: #FFF0C5 !important;
    border-color: #D6BE85 !important;
    box-shadow: 0 10px 28px rgba(0,0,0,0.4), 0 3px 10px rgba(0,0,0,0.25) !important;
  }

  .mcp-hover-button {
    background: #FFF8E6 !important;
    border-color: #DFCA96 !important;
    color: #172B2D !important;
  }

  .mcp-hover-button:hover {
    background: #FF8C52 !important;
    border-color: #D95D22 !important;
    color: #FFFDF5 !important;
    box-shadow: 0 2px 8px rgba(255, 140, 82, 0.3) !important;
  }
}

.mcp-tab-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mcp-tab-row:hover {
  background-color: #F3DFAD;
}

@media (prefers-color-scheme: dark) {
  .mcp-tab-row:hover {
    background-color: #F3DFAD;
  }
}

/* Standalone hover-opened tab picker flyout (page DOM, elevated above site UI). */
.mcp-tab-flyout {
  position: fixed !important;
  width: min(360px, calc(100vw - 16px)) !important;
  display: flex !important;
  flex-direction: column !important;
  background: #FFF0C5 !important;
  border: 1px solid #D6BE85 !important;
  border-radius: 12px !important;
  overflow: hidden !important;
  box-shadow: 0 12px 32px rgba(23,43,45,0.28), 0 4px 12px rgba(23,43,45,0.14) !important;
  z-index: 2147483646 !important;
  box-sizing: border-box !important;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
}
.mcp-tab-flyout--down { animation: mcp-flyout-in-down 120ms cubic-bezier(0.2,0,0.2,1) !important; transform-origin: left top !important; }
.mcp-tab-flyout--up   { animation: mcp-flyout-in-up   120ms cubic-bezier(0.2,0,0.2,1) !important; transform-origin: left bottom !important; }
@keyframes mcp-flyout-in-down { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
@keyframes mcp-flyout-in-up   { from { opacity: 0; transform: translateY(4px);  } to { opacity: 1; transform: translateY(0); } }
.mcp-tab-flyout input[type="checkbox"] { accent-color: #359FA0 !important; }
.mcp-tab-flyout .mcp-tab-list { scrollbar-width: thin; }
@media (prefers-color-scheme: dark) {
  .mcp-tab-flyout {
    background: #FFF0C5 !important;
    border-color: #D6BE85 !important;
    box-shadow: 0 12px 32px rgba(0,0,0,0.45), 0 4px 12px rgba(0,0,0,0.30) !important;
  }
  .mcp-tab-flyout input[type="checkbox"] { accent-color: #359FA0 !important; }
}
@media (prefers-reduced-motion: reduce) { .mcp-tab-flyout { animation: none !important; } }
`;
function useInjectStyles() {
  useEffect(() => {
    if (!document.getElementById('mcp-popover-styles')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'mcp-popover-styles';
      styleEl.textContent = styles;
      document.head.appendChild(styleEl);
    }
  }, []);
}

interface MCPPopoverProps {
  toggleStateManager: {
    getState(): MCPToggleState;
    setMCPEnabled(enabled: boolean): void;
    setAutoInsert(enabled: boolean): void;
    setAutoSubmit(enabled: boolean): void;
    setAutoExecute(enabled: boolean): void;
    updateUI(): void;
  };
  /**
   * Adapter-specific button styling configuration
   * Allows adapters to override the default MCP button styling
   * to match the host website's design system
   */
  adapterButtonConfig?: {
    className?: string;        // Main button class (e.g., 'mcp-gh-button-base')
    contentClassName?: string; // Content wrapper class (e.g., 'mcp-gh-button-content')  
    textClassName?: string;    // Text label class (e.g., 'mcp-gh-button-text')
    iconClassName?: string;    // Icon class (e.g., 'mcp-gh-button-icon')
    activeClassName?: string;  // Active state class (e.g., 'mcp-button-active')
  };
  /**
   * Name of the adapter providing the styling
   * Used for debugging and logging
   */
  adapterName?: string;
}

interface ToggleItemProps {
  id: string;
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleItem: React.FC<ToggleItemProps> = ({ id, label, checked, disabled, onChange }) => {
  // Always Warm Compact Studio tokens (consistent with ArtCraft AI Hub v2.8)
  const toggleTheme = {
    itemBackground: '#FFF8E6',
    itemBackgroundHover: '#FDF3D6',
    itemBorderColor: '#DFCA96',
    labelColor: '#172B2D',
    toggleBackground: '#DFCA96',
    toggleBackgroundChecked: '#359FA0',
    toggleBackgroundDisabled: '#E8D7AD',
  };

  return (
    <div
      className={`mcp-toggle-item${disabled ? ' disabled' : ''}`}
      style={{
        borderBottom: `1px solid ${toggleTheme.itemBorderColor}`,
        backgroundColor: toggleTheme.itemBackground,
      }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
        }}>
        <div style={{ width: '36px', marginRight: '10px' }}>
          <label className="mcp-toggle-checkbox" style={{ display: 'block' }}>
            <input
              type="checkbox"
              id={id}
              checked={checked}
              disabled={disabled}
              onChange={e => onChange(e.target.checked)}
            />
            <span
              className="mcp-toggle-slider"
              style={{
                backgroundColor: disabled
                  ? toggleTheme.toggleBackgroundDisabled
                  : checked
                    ? toggleTheme.toggleBackgroundChecked
                    : toggleTheme.toggleBackground,
              }}></span>
          </label>
        </div>
        <label
          htmlFor={id}
          className="mcp-toggle-label"
          style={{
            cursor: disabled ? 'not-allowed' : 'pointer',
            color: toggleTheme.labelColor,
          }}>
          {label}
        </label>
      </div>
    </div>
  );
};

export const MCPPopover: React.FC<MCPPopoverProps> = ({ toggleStateManager, adapterButtonConfig, adapterName }) => {
  const isDarkMode = useThemeDetector();

  // Use Zustand hooks for adapter and user preferences
  const { plugin: activePlugin, insertText, attachFile, isReady: isAdapterActive } = useCurrentAdapter();
  const { preferences, updatePreferences } = useUserPreferences();
  
  // Use MCP state hook to get persistent MCP toggle state
  const { mcpEnabled: mcpEnabledFromStore, setMCPEnabled } = useMCPState();

  // Debug: Log adapter state changes
  useEffect(() => {
    logger.debug(`Adapter state changed:`, {
      isAdapterActive,
      hasActivePlugin: !!activePlugin,
      pluginName: activePlugin?.name,
      hasInsertText: !!insertText,
      hasAttachFile: !!attachFile,
      capabilities: activePlugin?.capabilities,
      adapterName,
      hasAdapterButtonConfig: !!adapterButtonConfig
    });
  }, [isAdapterActive, activePlugin, insertText, attachFile, adapterName, adapterButtonConfig]);

  // Debug: Log instructions state for debugging
  useEffect(() => {
    logger.debug(`Instructions state:`, {
      hasInstructions: !!instructionsState.instructions,
      instructionsLength: instructionsState.instructions.length,
      preferences: preferences
    });
  }, [instructionsState.instructions, preferences]);

  // Warm Compact Studio theme for Popover & TabPicker (matches ArtCraft AI Hub v2.8)
  const theme = {
    mainBackground: '#FFF0C5',
    secondaryBackground: '#FFF8E6',
    buttonBackground: '#F2DEAA',
    buttonBackgroundHover: '#F0783D',
    buttonBackgroundActive: '#FF8C52',
    toggleBackground: '#DFCA96',
    toggleBackgroundChecked: '#359FA0',
    toggleBackgroundDisabled: '#E8D7AD',

    // Text colors
    primaryText: '#172B2D',
    secondaryText: '#546D6E',
    disabledText: '#637877',

    // Border colors
    borderColor: '#D6BE85',
    dividerColor: '#DBC48D',

    // Shadow
    boxShadow: '0 12px 32px rgba(23, 43, 45, 0.28), 0 4px 12px rgba(23, 43, 45, 0.16)',
    innerShadow: 'inset 0 1px 3px rgba(0, 0, 0, 0.22)',
  };
  useInjectStyles();
  const [state, setState] = useState<MCPToggleState>(() => {
    // Initialize state with current MCP state from store
    const initialState = toggleStateManager.getState();
    return {
      ...initialState,
      mcpEnabled: mcpEnabledFromStore // Use the persistent MCP state from store
    };
  });
  // Instructions come directly from the global state (managed by Instructions panel in sidebar)
  const [instructions, setInstructions] = useState(instructionsState.instructions || '');
  const [copyStatus, setCopyStatus] = useState<'Copy' | 'Copied!' | 'Error'>('Copy');
  const [insertStatus, setInsertStatus] = useState<'Insert' | 'Inserted!' | 'No Adapter' | 'No Content' | 'Failed'>('Insert');
  const [attachStatus, setAttachStatus] = useState<'Attach' | 'Attached!' | 'No File' |'Not Supported'| 'Error'>('Attach');
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [isHoverOverlayVisible, setIsHoverOverlayVisible] = useState(false);
  const [hoverOverlayPosition, setHoverOverlayPosition] = useState({ x: 0, y: 0 });
  const [isSidebarVisible, setIsSidebarVisible] = useState(true); // Track sidebar visibility
  const [quickPrompts, setQuickPrompts] = useState<QuickPrompt[]>(() => loadQuickPrompts());
  const [activeChipId, setActiveChipId] = useState<string | null>(null);
  const [popoverTab, setPopoverTab] = useState<'instructions' | 'skills'>('instructions');
  const [bundledSkills, setBundledSkills] = useState<StudioSkill[]>([]);
  const [skillsMeta, setSkillsMeta] = useState<{ active: number; total: number }>({ active: 0, total: 0 });
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const recomputeMeta = (pack: StudioSkill[]) => {
      const merged = mergeAllSkills(pack, loadCustomSkills());
      const activeSet = new Set(loadActiveSkillIds());
      setSkillsMeta({
        active: merged.filter(s => activeSet.has(s.id)).length,
        total: merged.length,
      });
    };
    void fetchBundledSkillsPack().then(pack => {
      if (!alive) return;
      setBundledSkills(pack);
      recomputeMeta(pack);
    });
    const sync = () => setQuickPrompts(loadQuickPrompts());
    const syncSkills = () => recomputeMeta(bundledSkills);
    window.addEventListener('artcraft:studio-features-updated', sync);
    window.addEventListener(SKILLS_HUB_EVENT, syncSkills);
    return () => {
      alive = false;
      window.removeEventListener('artcraft:studio-features-updated', sync);
      window.removeEventListener(SKILLS_HUB_EVENT, syncSkills);
    };
  }, [bundledSkills.length]);

  const handleQuickPromptClick = (qp: QuickPrompt) => {
    if (!isAdapterActive || !insertText) return;
    void insertText(qp.text);
    setActiveChipId(qp.id);
    setTimeout(() => setActiveChipId(null), 1000);
  };

  const handleSkillInsertText = async (text: string): Promise<boolean> => {
    if (!isAdapterActive || !insertText) return false;
    try {
      return Boolean(await insertText(text, { source: 'skills-hub' }));
    } catch {
      return false;
    }
  };

  const handleSkillAttachFile = async (file: File): Promise<boolean> => {
    if (!isAdapterActive || !attachFile) return false;
    try {
      return Boolean(await attachFile(file));
    } catch {
      return false;
    }
  };
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hoverOverlayRef = useRef<HTMLDivElement>(null);

  // Standalone tab-picker flyout (opened by hovering either "Tabs" affordance).
  const [isTabPanelOpen, setIsTabPanelOpen] = useState(false);
  const [tabPanelAnchor, setTabPanelAnchor] = useState<DOMRect | null>(null);
  const tabPanelTriggerRef = useRef<HTMLElement | null>(null);
  const tabOpenTimerRef = useRef<NodeJS.Timeout | null>(null);
  const tabCloseTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Update state from manager
  const updateState = useCallback(() => {
    const currentState = toggleStateManager.getState();
    setState(prevState => ({
      ...currentState,
      mcpEnabled: mcpEnabledFromStore // Always sync with persistent MCP state from store
    }));
  }, [toggleStateManager, mcpEnabledFromStore]);

  // Sync state when MCP state changes from store (e.g., from other UI components or on page load)
  useEffect(() => {
    logger.debug(`MCP state changed to: ${mcpEnabledFromStore}, updating MCP toggle UI`);
    setState(prevState => {
      const newState = {
        ...prevState,
        mcpEnabled: mcpEnabledFromStore
      };
      logger.debug(`State updated:`, newState);
      return newState;
    });
  }, [mcpEnabledFromStore]);

  // Subscribe to global instructions state changes (Instructions panel is source of truth)
  useEffect(() => {
    // Initial sync
    setInstructions(instructionsState.instructions || '');
    
    // Subscribe to changes in the global instructions state
    const unsubscribe = instructionsState.subscribe(newInstructions => {
      setInstructions(newInstructions);
    });

    // Clean up subscription on unmount
    return () => {
      unsubscribe();
    };
  }, []);

  // Initialize and sync popover state with persistent MCP state from store
  useEffect(() => {
    // Force initial state sync to ensure popover reflects current persistent MCP state
    const currentToggleState = toggleStateManager.getState();
    logger.debug(`Initial state sync - toggleManager: ${currentToggleState.mcpEnabled}, store MCP: ${mcpEnabledFromStore}`);

    // Sync automation state from user preferences
    const syncedState = {
      ...currentToggleState,
      mcpEnabled: mcpEnabledFromStore, // Always prioritize persistent MCP state from store
      autoInsert: preferences.autoInsert || false,
      autoSubmit: preferences.autoSubmit || false,
      autoExecute: preferences.autoExecute || false,
    };

    setState(syncedState);

    // Also sync the legacy toggle state manager
    toggleStateManager.setAutoInsert(preferences.autoInsert || false);
    toggleStateManager.setAutoSubmit(preferences.autoSubmit || false);
    toggleStateManager.setAutoExecute(preferences.autoExecute || false);
  }, [toggleStateManager, mcpEnabledFromStore, preferences.autoInsert, preferences.autoSubmit, preferences.autoExecute]); // Include dependencies

  // Track sidebar visibility from window.activeSidebarManager and Zustand store
  useEffect(() => {
    // Listen for sidebar visibility changes via custom events
    const handleSidebarVisibilityChange = (event: CustomEvent) => {
      const { visible } = event.detail;
      logger.debug(`Sidebar visibility changed to: ${visible}`);
      setIsSidebarVisible(visible);
    };

    window.addEventListener('ui:sidebar-toggle' as any, handleSidebarVisibilityChange);

    // Also check activeSidebarManager if available
    const checkSidebarVisibility = () => {
      const manager = (window as any).activeSidebarManager;
      if (manager && manager._isVisible !== undefined) {
        setIsSidebarVisible(manager._isVisible);
      }
    };

    // Check initially and periodically
    checkSidebarVisibility();
    const intervalId = setInterval(checkSidebarVisibility, 1000);

    return () => {
      window.removeEventListener('ui:sidebar-toggle' as any, handleSidebarVisibilityChange);
      clearInterval(intervalId);
    };
  }, []);

  // Handlers for toggles
  const handleMCP = (checked: boolean) => {
    logger.debug(`MCP toggle changed to: ${checked}`);
    
    // Update the persistent MCP state in store (this will automatically control sidebar visibility)
    setMCPEnabled(checked, 'mcp-popover-user-toggle');
    
    // Also inform the legacy toggle state manager for compatibility
    toggleStateManager.setMCPEnabled(checked);
    
    // State will be updated automatically through the MCP state effect
  };

  const handleAutoInsert = (checked: boolean) => {
    logger.debug(`Auto Insert toggle changed to: ${checked}`);
    
    // Update user preferences store
    updatePreferences({ autoInsert: checked });
    
    // Also update legacy toggle state manager for compatibility
    toggleStateManager.setAutoInsert(checked);
    updateState();
    
    // Update automation state on window for render_prescript access
    AutomationService.getInstance().updateAutomationStateOnWindow().catch(console.error);
  };

  const handleAutoSubmit = (checked: boolean) => {
    logger.debug(`Auto Submit toggle changed to: ${checked}`);
    
    // Update user preferences store
    updatePreferences({ autoSubmit: checked });
    
    // Also update legacy toggle state manager for compatibility
    toggleStateManager.setAutoSubmit(checked);
    updateState();
    
    // Update automation state on window for render_prescript access
    AutomationService.getInstance().updateAutomationStateOnWindow().catch(console.error);
  };

  const handleAutoExecute = (checked: boolean) => {
    logger.debug(`Auto Execute toggle changed to: ${checked}`);
    
    // Update user preferences store
    updatePreferences({ autoExecute: checked });
    
    // Also update legacy toggle state manager for compatibility
    toggleStateManager.setAutoExecute(checked);
    updateState();
    
    // Update automation state on window for render_prescript access
    AutomationService.getInstance().updateAutomationStateOnWindow().catch(console.error);
  };

  // Action buttons
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(instructions);
      setCopyStatus('Copied!');
      setTimeout(() => setCopyStatus('Copy'), 1200);
    } catch {
      setCopyStatus('Error');
      setTimeout(() => setCopyStatus('Copy'), 1200);
    }
  };


  const handleInsert = async () => {
    if (!instructions.trim()) {
      setInsertStatus('No Content');
      setTimeout(() => setInsertStatus('Insert'), 1200);
      return;
    }

    // Add more detailed debugging
    logger.debug(`handleInsert called - isAdapterActive: ${isAdapterActive}, activePlugin: ${!!activePlugin}, insertText: ${!!insertText}`);
    if (activePlugin) {
      logger.debug(`Active plugin details:`, {
        name: activePlugin.name,
        capabilities: activePlugin.capabilities,
        hasInsertText: !!activePlugin.insertText
      });
    }

    // Try with a small delay first to allow state to propagate
    if (!isAdapterActive || !activePlugin || !insertText) {
      logger.debug(`Adapter not immediately ready, waiting 100ms and retrying...`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    if (isAdapterActive && activePlugin && insertText) {
      try {
        logger.debug(`Attempting to insert text using ${activePlugin.name} adapter`);
        const success = await insertText(instructions, { source: 'instructions' });
        if (success) {
          telemetry('instructions');
          setInsertStatus('Inserted!');
          logger.debug(`Text inserted successfully using ${activePlugin.name} adapter`);
        } else {
          setInsertStatus('Failed');
          logger.warn(`Text insertion failed using ${activePlugin.name} adapter`);
        }
      } catch (error) {
        logger.error(`Error inserting text:`, error);
        setInsertStatus('Failed');
      }
    } else {
      setInsertStatus('No Adapter');
      logger.warn(`No active adapter available for text insertion. isAdapterActive: ${isAdapterActive}, activePlugin: ${!!activePlugin}, insertText: ${!!insertText}`);
      if (activePlugin) {
        logger.warn(`Active plugin details:`, {
          name: activePlugin.name,
          capabilities: activePlugin.capabilities,
          hasInsertTextMethod: !!activePlugin.insertText
        });
      }
    }
    setTimeout(() => setInsertStatus('Insert'), 1200);
  };


  const handleToggleSidebar = async () => {
    logger.debug(`Toggle sidebar requested. Current state: ${isSidebarVisible}`);

    try {
      const manager = (window as any).activeSidebarManager;

      if (manager) {
        if (isSidebarVisible) {
          logger.debug('[MCPPopover] Hiding sidebar via activeSidebarManager');
          await manager.hide();
        } else {
          logger.debug('[MCPPopover] Showing sidebar via activeSidebarManager');
          await manager.show();
        }
      } else {
        logger.warn('[MCPPopover] activeSidebarManager not available, using fallback');
        // Fallback: Use Zustand store directly
        const { useUIStore } = await import('../../stores/ui.store');
        const store = useUIStore.getState();
        store.setSidebarVisibility(!isSidebarVisible, 'mcp-popover-toggle');
      }

      // Update local state immediately for responsive UI
      setIsSidebarVisible(!isSidebarVisible);
    } catch (error) {
      logger.error('[MCPPopover] Error toggling sidebar:', error);
    }
  };

  const handleAttach = async () => {
    // Add more detailed debugging
    logger.debug(`handleAttach called - isAdapterActive: ${isAdapterActive}, activePlugin: ${!!activePlugin}, attachFile: ${!!attachFile}`);
    if (activePlugin) {
      logger.debug(`Active plugin details for attach:`, {
        name: activePlugin.name,
        capabilities: activePlugin.capabilities,
        hasAttachFile: !!activePlugin.attachFile,
        supportsFileAttachment: activePlugin.capabilities.includes('file-attachment')
      });
    }

    if (!instructions.trim()) {
      setAttachStatus('No File');
      setTimeout(() => setAttachStatus('Attach'), 1200);
      return;
    }

    // Try with a small delay first to allow state to propagate
    if (!isAdapterActive || !activePlugin || !attachFile) {
      logger.debug(`Adapter not immediately ready for attachment, waiting 100ms and retrying...`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    if (isAdapterActive && activePlugin && attachFile) {
      if (!activePlugin.capabilities.includes('file-attachment')) {
      setAttachStatus('Not Supported');
      logger.warn(`File attachment not supported by ${activePlugin.name} adapter`);
      return;
      }

      const isPerplexity = activePlugin.name === 'Perplexity';
      const isGemini = activePlugin.name === 'Gemini';
      let fileType = isPerplexity || isGemini ? 'text/plain' : 'text/markdown';
      const fileExtension = fileType === 'text/plain' ? '.txt' : '.md';
      const fileName = `mcp_superassistant_instructions${fileExtension}`;
      const file = new File([instructions], fileName, { type: fileType });
      try {
      logger.debug(`Attempting to attach file using ${activePlugin.name} adapter`);
      const success = await attachFile(file);
      if (success) {
        setAttachStatus('Attached!');
        logger.debug(`File attached successfully using ${activePlugin.name} adapter`);
      } else {
        setAttachStatus('Error');
        logger.warn(`File attachment failed using ${activePlugin.name} adapter`);
      }
      } catch (error) {
      logger.error(`Error attaching file:`, error);
      setAttachStatus('Error');
      }
    } else {
      setAttachStatus('No File');
      logger.warn(`Cannot attach file. isAdapterActive: ${isAdapterActive}, activePlugin: ${!!activePlugin}, attachFile: ${!!attachFile}`);
      if (activePlugin) {
      logger.warn(`Active plugin details:`, {
        name: activePlugin.name,
        capabilities: activePlugin.capabilities,
        hasAttachFileMethod: !!activePlugin.attachFile
      });
      }
    }
    setTimeout(() => setAttachStatus('Attach'), 1200);
  };

  // Update hover overlay position
  const updateHoverOverlayPosition = useCallback(() => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const overlayWidth = 150; // fixed width from CSS (updated for 4 buttons)
      const overlayHeight = 180; // approximate height for 4 buttons

      // Calculate position above the button
      let x = rect.right - overlayWidth + 10; // Align to right edge with some offset
      let y = rect.top - overlayHeight - 10; // Position above with gap

      // Keep within viewport bounds
      const viewportWidth = window.innerWidth;
      
      // Adjust horizontal position if going off screen
      if (x < 10) {
        x = 10;
      } else if (x + overlayWidth > viewportWidth - 10) {
        x = viewportWidth - overlayWidth - 10;
      }
      
      // Adjust vertical position if going off screen
      if (y < 10) {
        y = rect.bottom + 10; // Position below if not enough space above
      }
      
      setHoverOverlayPosition({ x, y });
    }
  }, []);

  // Hover overlay handlers
  const handleMouseEnter = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    updateHoverOverlayPosition();
    setIsHoverOverlayVisible(true);
  }, [updateHoverOverlayPosition]);

  const handleMouseLeave = useCallback(() => {
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHoverOverlayVisible(false);
    }, 200);
  }, []);

  const handleHoverOverlayEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
  };

  const handleHoverOverlayLeave = () => {
    setIsHoverOverlayVisible(false);
  };

  // --- Standalone tab-picker flyout: open-state + hover-intent helpers ---
  const cancelTabPanelOpen = useCallback(() => {
    if (tabOpenTimerRef.current) {
      clearTimeout(tabOpenTimerRef.current);
      tabOpenTimerRef.current = null;
    }
  }, []);

  const cancelTabPanelClose = useCallback(() => {
    if (tabCloseTimerRef.current) {
      clearTimeout(tabCloseTimerRef.current);
      tabCloseTimerRef.current = null;
    }
  }, []);

  const openTabPanel = useCallback(
    (el: HTMLElement) => {
      cancelTabPanelOpen();
      cancelTabPanelClose();
      tabPanelTriggerRef.current = el;
      setTabPanelAnchor(el.getBoundingClientRect());
      setIsTabPanelOpen(true);
    },
    [cancelTabPanelOpen, cancelTabPanelClose],
  );

  const closeTabPanel = useCallback(() => {
    cancelTabPanelOpen();
    cancelTabPanelClose();
    setIsTabPanelOpen(false);
  }, [cancelTabPanelOpen, cancelTabPanelClose]);

  const scheduleTabPanelOpen = useCallback(
    (el: HTMLElement) => {
      cancelTabPanelOpen();
      cancelTabPanelClose();
      tabOpenTimerRef.current = setTimeout(() => openTabPanel(el), 150);
    },
    [cancelTabPanelOpen, cancelTabPanelClose, openTabPanel],
  );

  const scheduleTabPanelClose = useCallback(() => {
    cancelTabPanelOpen();
    cancelTabPanelClose();
    tabCloseTimerRef.current = setTimeout(() => setIsTabPanelOpen(false), 300);
  }, [cancelTabPanelOpen, cancelTabPanelClose]);

  // Live rect while the trigger is connected; frozen anchor once it unmounts (overlay).
  const getTabPanelAnchorRect = useCallback(
    () =>
      tabPanelTriggerRef.current?.isConnected
        ? tabPanelTriggerRef.current.getBoundingClientRect()
        : (tabPanelAnchor as DOMRect),
    [tabPanelAnchor],
  );

  // Trigger hover/click handlers (shared by both "Tabs" affordances).
  const handleTabTriggerEnter = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      cancelTabPanelClose();
      if (!isTabPanelOpen) scheduleTabPanelOpen(e.currentTarget);
    },
    [cancelTabPanelClose, isTabPanelOpen, scheduleTabPanelOpen],
  );

  const handleTabTriggerLeave = useCallback(() => {
    cancelTabPanelOpen();
    if (isTabPanelOpen) scheduleTabPanelClose();
  }, [cancelTabPanelOpen, isTabPanelOpen, scheduleTabPanelClose]);

  const handleTabTriggerClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      cancelTabPanelOpen();
      if (isTabPanelOpen) closeTabPanel();
      else openTabPanel(e.currentTarget);
    },
    [cancelTabPanelOpen, isTabPanelOpen, closeTabPanel, openTabPanel],
  );

  // Pointer entered the panel: keep it open, and keep the hover overlay alive so it
  // doesn't vanish mid-path when the panel was opened from it.
  const handleTabPanelPointerEnter = useCallback(() => {
    cancelTabPanelClose();
    handleHoverOverlayEnter();
  }, [cancelTabPanelClose]);

  // Popover show/hide logic
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      // Check if click is outside both the button and the popover
      const isButtonClick = buttonRef.current && buttonRef.current.contains(e.target as Node);
      const isPopoverClick = popoverRef.current && popoverRef.current.contains(e.target as Node);
      const isPortalClick = document.getElementById('mcp-popover-portal')?.contains(e.target as Node);
      const isTabPanelClick = document.getElementById('mcp-tab-flyout')?.contains(e.target as Node);

      if (!isButtonClick && !isPopoverClick && !isPortalClick && !isTabPanelClick) {
        setIsPopoverOpen(false);
      }
    };

    if (isPopoverOpen) {
      // Add a slight delay to avoid immediate trigger
      setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside);
      }, 10);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isPopoverOpen]);

  // Update hover overlay position on scroll/resize
  useEffect(() => {
    if (isHoverOverlayVisible) {
      updateHoverOverlayPosition();
      
      const handleScrollResize = () => {
        updateHoverOverlayPosition();
      };
      
      window.addEventListener('scroll', handleScrollResize, true);
      window.addEventListener('resize', handleScrollResize);
      
      return () => {
        window.removeEventListener('scroll', handleScrollResize, true);
        window.removeEventListener('resize', handleScrollResize);
      };
    }
    return undefined;
  }, [isHoverOverlayVisible, updateHoverOverlayPosition]);

  // Cleanup hover + tab-panel timers on unmount
  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      if (tabOpenTimerRef.current) clearTimeout(tabOpenTimerRef.current);
      if (tabCloseTimerRef.current) clearTimeout(tabCloseTimerRef.current);
    };
  }, []);

  // Derived disabled states
  const autoInsertDisabled = !state.mcpEnabled;
  const autoSubmitDisabled = !state.mcpEnabled || !state.autoInsert;
  const autoExecuteDisabled = !state.mcpEnabled;

  // Determine button styling based on adapter configuration
  const buttonClassName = adapterButtonConfig?.className
    ? `${adapterButtonConfig.className}${state.mcpEnabled && adapterButtonConfig.activeClassName ? ` ${adapterButtonConfig.activeClassName}` : ''}`
    : `mcp-main-button${state.mcpEnabled ? '' : ' inactive'}`;

  const buttonContent = adapterButtonConfig?.contentClassName ? (
    <span className={adapterButtonConfig.contentClassName}>
        <img 
          src={chrome.runtime.getURL('icon-34.png')} 
          alt="ArtCraft Logo" 
          className={adapterButtonConfig.iconClassName || ''}
        style={{ width: '20px', height: '20px', borderRadius: '6px' }}
        />
      <span className={adapterButtonConfig.textClassName || ''}>ArtCraft</span>
    </span>
  ) : (
    <>
      <img 
        src={chrome.runtime.getURL('icon-34.png')} 
        alt="ArtCraft Logo" 
        style={{ width: '20px', height: '20px', marginRight: '2px', verticalAlign: 'middle', borderRadius: '6px' }}
      />
      ArtCraft
    </>
  );

  return (
    <div className="mcp-popover-container" id="mcp-popover-container" ref={containerRef}>
      <div 
        style={{ position: 'relative', display: 'inline-block' }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <button
          className={buttonClassName}
          aria-label={`ArtCraft Studio Bridge - ${state.mcpEnabled ? 'Active' : 'Inactive'}`}
          title={`ArtCraft Studio Bridge - ${state.mcpEnabled ? 'Sidebar Visible' : 'Sidebar Hidden'}`}
          type="button"
          ref={buttonRef}
          onClick={() => setIsPopoverOpen(!isPopoverOpen)}>
          {buttonContent}
        </button>
      </div>
      
      {/* Hover overlay portal */}
      {isHoverOverlayVisible && createPortal(
        <div 
          className={`mcp-hover-overlay ${isHoverOverlayVisible ? 'visible' : ''}`}
          ref={hoverOverlayRef}
          onMouseEnter={handleHoverOverlayEnter}
          onMouseLeave={handleHoverOverlayLeave}
          style={{
            left: `${hoverOverlayPosition.x}px`,
            top: `${hoverOverlayPosition.y}px`,
          }}
        >
          <button
            className="mcp-hover-button"
            onClick={handleInsert}
            title="Insert instructions"
            type="button"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
              <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
            </svg>
            Insert
          </button>
          <button
            className="mcp-hover-button"
            onClick={handleAttach}
            title="Attach instructions as file"
            type="button"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
              <path d="M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5c0-1.38 1.12-2.5 2.5-2.5s2.5 1.12 2.5 2.5v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z"/>
            </svg>
            Attach
          </button>
          <button
            className="mcp-hover-button"
            onClick={handleToggleSidebar}
            title={isSidebarVisible ? "Hide sidebar" : "Show sidebar"}
            type="button"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
              {isSidebarVisible ? (
                // Eye-off icon (hide)
                <path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"/>
              ) : (
                // Eye icon (show)
                <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
              )}
            </svg>
            {isSidebarVisible ? 'Hide Sidebar' : 'Show Sidebar'}
          </button>
          <button
            className="mcp-hover-button"
            data-mcp-tabs-trigger="true"
            onClick={handleTabTriggerClick}
            onMouseEnter={handleTabTriggerEnter}
            onMouseLeave={handleTabTriggerLeave}
            title="Attach browser tabs"
            type="button"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
              <path d="M3 5h10v2H3V5zm0 4h10v2H3V9zm0 4h7v2H3v-2zm14-8h4v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
            </svg>
            Tabs
          </button>
          <button
            className="mcp-hover-button"
            onClick={() => setIsPopoverOpen(!isPopoverOpen)}
            title="Configure MCP settings"
            type="button"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
              <path d="M19.14,12.94c0.04-0.3,0.06-0.61,0.06-0.94c0-0.32-0.02-0.64-0.07-0.94l2.03-1.58c0.18-0.14,0.23-0.41,0.12-0.61 l-1.92-3.32c-0.12-0.22-0.37-0.29-0.59-0.22l-2.39,0.96c-0.5-0.38-1.03-0.7-1.62-0.94L14.4,2.81c-0.04-0.24-0.24-0.41-0.48-0.41 h-3.84c-0.24,0-0.43,0.17-0.47,0.41L9.25,5.35C8.66,5.59,8.12,5.92,7.63,6.29L5.24,5.33c-0.22-0.08-0.47,0-0.59,0.22L2.74,8.87 C2.62,9.08,2.66,9.34,2.86,9.48l2.03,1.58C4.84,11.36,4.82,11.69,4.82,12s0.02,0.64,0.07,0.94l-2.03,1.58 c-0.18,0.14-0.23,0.41-0.12,0.61l1.92,3.32c0.12,0.22,0.37,0.29,0.59,0.22l2.39-0.96c0.5,0.38,1.03,0.7,1.62,0.94l0.36,2.54 c0.05,0.24,0.24,0.41,0.48,0.41h3.84c0.24,0,0.44-0.17,0.47-0.41l0.36-2.54c0.59-0.24,1.13-0.56,1.62-0.94l2.39,0.96 c0.22,0.08,0.47,0,0.59-0.22l1.92-3.32c0.12-0.22,0.07-0.47-0.12-0.61L19.14,12.94z M12,15.6c-1.98,0-3.6-1.62-3.6-3.6 s1.62-3.6,3.6-3.6s3.6,1.62,3.6,3.6S13.98,15.6,12,15.6z"/>
            </svg>
            Configure
          </button>
        </div>,
        document.body
      )}
      <PopoverPortal isOpen={isPopoverOpen} triggerRef={buttonRef}>
        <div
          className="mcp-popover position-above"
          ref={popoverRef}
          style={{
            display: 'flex',
            flexDirection: 'row',
            minHeight: 360,
            padding: 0,
            width: '700px',
            maxWidth: '94vw',
            position: 'relative',
            borderRadius: '16px',
            boxShadow: theme.boxShadow,
            overflow: 'hidden',
            backgroundColor: theme.mainBackground,
            border: `1px solid ${theme.borderColor}`,
            colorScheme: 'light',
          }}>
          <button
            className="mcp-close-button"
            onClick={() => setIsPopoverOpen(false)}
            aria-label="Close"
            title="Close"
            type="button"
            style={{
              color: theme.secondaryText,
            }}>
            ✕
          </button>
          {/* Toggles column (Warm Rail #F5E2B2 matching ArtCraft AI Hub) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: 176,
              padding: '16px 12px',
              gap: 8,
              borderRight: `1px solid ${theme.dividerColor}`,
              background: '#F5E2B2',
              boxSizing: 'border-box',
            }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, paddingBottom: 8, borderBottom: `1px solid ${theme.dividerColor}` }}>
              <div style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                backgroundColor: '#FF8C52',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFDF5',
                fontWeight: 800,
                fontSize: 10,
                flexShrink: 0,
              }}>
                AC
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#172B2D', lineHeight: 1.2 }}>ArtCraft Studio</div>
                <div style={{ fontSize: 10, fontWeight: 600, color: '#287C7D' }}>MCP Bridge v2.9</div>
              </div>
            </div>
            <ToggleItem id="mcp-toggle" label="MCP Bridge" checked={state.mcpEnabled} disabled={false} onChange={handleMCP} />
            <ToggleItem
              id="auto-insert-toggle"
              label="Auto Insert"
              checked={state.autoInsert}
              disabled={autoInsertDisabled}
              onChange={handleAutoInsert}
            />
            <ToggleItem
              id="auto-submit-toggle"
              label="Auto Submit"
              checked={state.autoSubmit}
              disabled={autoSubmitDisabled}
              onChange={handleAutoSubmit}
            />
            <ToggleItem
              id="auto-execute-toggle"
              label="Auto Execute"
              checked={state.autoExecute}
              disabled={autoExecuteDisabled}
              onChange={handleAutoExecute}
            />
            <button
              className="mcp-instruction-btn"
              data-mcp-tabs-trigger="true"
              style={{
                marginTop: 'auto',
                padding: '9px 0',
                fontSize: 12.5,
                fontWeight: 600,
                borderRadius: 8,
                border: `1px solid ${isTabPanelOpen ? '#359FA0' : '#DFCA96'}`,
                background: isTabPanelOpen ? '#E2F4F2' : '#FFF8E6',
                color: isTabPanelOpen ? '#287C7D' : '#172B2D',
                cursor: 'pointer',
                gap: 6,
              }}
              onClick={handleTabTriggerClick}
              onMouseEnter={e => {
                e.currentTarget.style.background = '#F3DFAD';
                handleTabTriggerEnter(e);
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = isTabPanelOpen ? '#E2F4F2' : '#FFF8E6';
                handleTabTriggerLeave();
              }}
              type="button">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
                <path d="M3 5h10v2H3V5zm0 4h10v2H3V9zm0 4h7v2H3v-2zm14-8h4v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
              </svg>
              Browser Tabs
            </button>
          </div>
          {/* Instruction / Skills Hub column */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              padding: '14px 18px 14px 18px',
              background: theme.mainBackground,
              boxSizing: 'border-box',
              overflow: 'hidden',
              minWidth: 0,
            }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 10,
                paddingBottom: 8,
                paddingRight: 28,
                borderBottom: `1px solid ${theme.dividerColor}`,
              }}>
              <button
                type="button"
                onClick={() => setPopoverTab('instructions')}
                style={{
                  padding: '5px 11px',
                  fontSize: 12.5,
                  fontWeight: 700,
                  borderRadius: 7,
                  border: `1px solid ${popoverTab === 'instructions' ? '#359FA0' : 'transparent'}`,
                  background: popoverTab === 'instructions' ? '#FFF8E6' : 'transparent',
                  color: popoverTab === 'instructions' ? '#172B2D' : '#546D6E',
                  cursor: 'pointer',
                }}>
                Active Tool Instructions
              </button>
              <button
                type="button"
                onClick={() => setPopoverTab('skills')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 11px',
                  fontSize: 12.5,
                  fontWeight: 700,
                  borderRadius: 7,
                  border: `1px solid ${popoverTab === 'skills' ? '#359FA0' : 'transparent'}`,
                  background: popoverTab === 'skills' ? '#FFF8E6' : 'transparent',
                  color: popoverTab === 'skills' ? '#172B2D' : '#546D6E',
                  cursor: 'pointer',
                }}>
                Skills Hub
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: '#E2F4F2',
                    color: '#287C7D',
                    border: '1px solid #B6DFDC',
                  }}>
                  {skillsMeta.active}/{skillsMeta.total}
                </span>
              </button>
            </div>

            {popoverTab === 'skills' ? (
              <PopoverSkillsView
                onInsertText={handleSkillInsertText}
                onAttachFile={handleSkillAttachFile}
                canAttach={Boolean(activePlugin?.capabilities?.includes('file-attachment') && attachFile)}
                fileMimeType={activePlugin?.name === 'Gemini' || activePlugin?.name === 'Perplexity' ? 'text/plain' : 'text/markdown'}
                fileExtension={activePlugin?.name === 'Gemini' || activePlugin?.name === 'Perplexity' ? '.txt' : '.md'}
              />
            ) : (
              <>
                <div
                  className="mcp-instructions-container"
                  style={{
                    flex: 1,
                    minHeight: 180,
                    maxHeight: 320,
                    overflowY: 'auto',
                    overflowX: 'auto',
                    margin: '0 0 14px 0',
                    whiteSpace: 'pre-wrap',
                    width: '100%',
                    boxSizing: 'border-box',
                    backgroundColor: '#172B2D',
                    color: '#D2E5E6',
                    border: '1px solid #2C4C4F',
                    boxShadow: theme.innerShadow,
                  }}>
                  {instructions || (
                    <div style={{
                      color: '#8AD6D1',
                      fontStyle: 'italic',
                      padding: '10px',
                      textAlign: 'center'
                    }}>
                      {!instructionsState.instructions
                        ? 'Loading instructions...'
                        : 'Generating instructions...'
                      }
                    </div>
                  )}
                </div>
                {/* Quick Prompts Strip */}
                {quickPrompts.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      flexWrap: 'wrap',
                      marginBottom: 10,
                    }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#287C7D', textTransform: 'uppercase' }}>
                      Quick
                    </span>
                    {quickPrompts.slice(0, 5).map(qp => {
                      const ok = activeChipId === qp.id;
                      return (
                        <button
                          key={qp.id}
                          type="button"
                          title={qp.text}
                          onClick={() => handleQuickPromptClick(qp)}
                          style={{
                            padding: '4px 9px',
                            fontSize: 11,
                            fontWeight: 600,
                            borderRadius: 999,
                            border: `1px solid ${ok ? '#359FA0' : '#DFCA96'}`,
                            background: ok ? '#359FA0' : '#FFF8E6',
                            color: ok ? '#FFFDF5' : '#172B2D',
                            cursor: 'pointer',
                          }}>
                          {ok ? 'Inserted ✓' : qp.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    gap: 10,
                    justifyContent: 'space-between',
                    width: '100%',
                    marginTop: 0,
                    marginBottom: 4,
                  }}>
                  <button
                    className="mcp-instruction-btn"
                    style={{
                      flex: 1,
                      padding: '10px 0',
                      fontSize: 13,
                      fontWeight: 600,
                      borderRadius: 8,
                      border: `1px solid #DFCA96`,
                      background: '#FFF8E6',
                      cursor: 'pointer',
                      color: '#172B2D',
                    }}
                    onClick={handleCopy}
                    onMouseEnter={e => (e.currentTarget.style.background = '#FDF3D6')}
                    onMouseLeave={e => (e.currentTarget.style.background = '#FFF8E6')}
                    type="button">
                    {copyStatus}
                  </button>
                  <button
                    className="mcp-instruction-btn"
                    style={{
                      flex: 1,
                      padding: '10px 0',
                      fontSize: 13,
                      fontWeight: 700,
                      borderRadius: 8,
                      border: '1px solid #D95D22',
                      background: '#FF8C52',
                      cursor: 'pointer',
                      color: '#FFFDF5',
                    }}
                    onClick={handleInsert}
                    onMouseEnter={e => (e.currentTarget.style.background = '#F0783D')}
                    onMouseLeave={e => (e.currentTarget.style.background = '#FF8C52')}
                    type="button">
                    {insertStatus}
                  </button>
                  <button
                    className="mcp-instruction-btn"
                    style={{
                      flex: 1,
                      padding: '10px 0',
                      fontSize: 13,
                      fontWeight: 600,
                      borderRadius: 8,
                      border: `1px solid #DFCA96`,
                      background: '#FFF8E6',
                      cursor: 'pointer',
                      color: '#172B2D',
                    }}
                    onClick={handleAttach}
                    onMouseEnter={e => (e.currentTarget.style.background = '#FDF3D6')}
                    onMouseLeave={e => (e.currentTarget.style.background = '#FFF8E6')}
                    type="button">
                    {attachStatus}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </PopoverPortal>
      {isTabPanelOpen && tabPanelAnchor && (
        <TabPickerPanel
          theme={theme}
          anchorRect={tabPanelAnchor}
          getAnchorRect={getTabPanelAnchorRect}
          onClose={closeTabPanel}
          onPointerEnter={handleTabPanelPointerEnter}
          onPointerLeave={scheduleTabPanelClose}
        />
      )}
    </div>
  );
};

export default MCPPopover;
