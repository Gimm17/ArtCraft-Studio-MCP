import React from 'react';
import { useUserPreferences } from '@src/hooks';
import { ToggleWithoutLabel, Button } from '../ui';
import { AutomationService } from '@src/services/automation.service';
import { cn } from '@src/lib/utils';
import { logMessage } from '@src/utils/helpers';
import { createLogger } from '@extension/shared/lib/logger';
import { loadSafetyGuard, saveSafetyGuard, loadAutoPilotConfig, saveAutoPilotConfig } from '../../../utils/studioFeatures';

// Default delay values in seconds

const logger = createLogger('Settings');

const DEFAULT_DELAYS = {
  autoInsertDelay: 0,
  autoSubmitDelay: 1,
  autoExecuteDelay: 0,
} as const;

const AUTOPILOT_PRESETS = [
  { value: 10, label: '10' },
  { value: 25, label: '25' },
  { value: 50, label: '50' },
  { value: 0, label: '∞' },
] as const;

const sectionLabelClass = 'text-[10px] font-bold uppercase tracking-wider text-[#287C7D]';
const delayInputClass =
  'h-7 w-16 text-xs font-mono font-semibold text-right rounded-md border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] px-2 focus:outline-none focus:ring-1 focus:ring-[#359FA0] focus:border-[#359FA0]';

const Settings: React.FC = () => {
  const { preferences, updatePreferences } = useUserPreferences();
  const [safetyConfig, setSafetyConfig] = React.useState(() => loadSafetyGuard());
  const [autoPilotConfig, setAutoPilotConfig] = React.useState(() => loadAutoPilotConfig());

  React.useEffect(() => {
    const sync = () => {
      setSafetyConfig(loadSafetyGuard());
      setAutoPilotConfig(loadAutoPilotConfig());
    };
    window.addEventListener('artcraft:studio-features-updated', sync);
    return () => window.removeEventListener('artcraft:studio-features-updated', sync);
  }, []);

  const handleAutoPilotTurnsChange = (maxTurns: number) => {
    const next = saveAutoPilotConfig({ maxTurns });
    setAutoPilotConfig(next);
  };

  const handleApplyTurboDelays = () => {
    const turbo = { autoInsertDelay: 0, autoSubmitDelay: 0, autoExecuteDelay: 0 };
    updatePreferences(turbo);
    try {
      localStorage.setItem('mcpDelaySettings', JSON.stringify(turbo));
    } catch (error) {
      logger.error('[Settings] Error storing turbo delay settings:', error);
    }
    AutomationService.getInstance().updateAutomationStateOnWindow().catch(console.error);
  };

  const handleSafetyEnabledToggle = (checked: boolean) => {
    const next = saveSafetyGuard({ ...safetyConfig, enabled: checked });
    setSafetyConfig(next);
  };

  const isPushMode = preferences.isPushMode ?? false;

  const handlePushModeToggle = (checked: boolean) => {
    updatePreferences({ isPushMode: checked });
    logMessage(`[Settings] Push mode ${checked ? 'enabled' : 'disabled'}`);
  };

  // Handle delay input changes
  const handleDelayChange = (type: 'autoInsert' | 'autoSubmit' | 'autoExecute', value: string) => {
    const delay = Math.max(0, parseInt(value) || 0); // Ensure non-negative integer
    logger.debug(`${type} delay changed to: ${delay}`);

    // Update user preferences store with the new delay
    updatePreferences({ [`${type}Delay`]: delay });

    // Store in localStorage
    try {
      const storedDelays = JSON.parse(localStorage.getItem('mcpDelaySettings') || '{}');
      localStorage.setItem('mcpDelaySettings', JSON.stringify({
        ...storedDelays,
        [`${type}Delay`]: delay
      }));
    } catch (error) {
      logger.error('[Settings] Error storing delay settings:', error);
    }

    // Update automation state on window
    AutomationService.getInstance().updateAutomationStateOnWindow().catch(console.error);
  };

  // Load stored delays on component mount, set default to 2 seconds if not set
  React.useEffect(() => {
    try {
      const storedDelays = JSON.parse(localStorage.getItem('mcpDelaySettings') || '{}');
      // If no stored delays, use defaults
      if (Object.keys(storedDelays).length === 0) {
        updatePreferences(DEFAULT_DELAYS);
        localStorage.setItem('mcpDelaySettings', JSON.stringify(DEFAULT_DELAYS));
      } else {
        // Use stored delays
        updatePreferences(storedDelays);
      }
    } catch (error) {
      logger.error('[Settings] Error loading stored delay settings:', error);
      // Set defaults on error
      updatePreferences(DEFAULT_DELAYS);
      localStorage.setItem('mcpDelaySettings', JSON.stringify(DEFAULT_DELAYS));
    }
  }, [updatePreferences]);

  return (
    <div className="space-y-3 pt-0.5">
      {/* Layout */}
      <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] p-3 space-y-2">
        <div className={sectionLabelClass}>Layout</div>
        <div className="flex items-center justify-between py-0.5">
          <label className="text-xs font-medium text-[#172B2D]">Push Content Mode</label>
          <ToggleWithoutLabel label="Push Content Mode" checked={isPushMode} onChange={handlePushModeToggle} />
        </div>
      </div>

      {/* Automation delays */}
      <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className={sectionLabelClass}>Automation Delays (sec)</div>
          <button
            type="button"
            onClick={handleApplyTurboDelays}
            title="Setel semua delay ke 0 detik agar respon MCP secepat mungkin"
            className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#359FA0] hover:bg-[#287C7D] text-[#FFFDF5] transition-colors">
            Turbo (0s)
          </button>
        </div>

        <div className="flex items-center justify-between py-0.5">
          <div>
            <label htmlFor="auto-insert-delay" className="block text-xs font-medium text-[#172B2D]">
              Auto insert
            </label>
            <p className="text-[11px] text-[#546D6E]">Delay before inserting content</p>
          </div>
          <input
            id="auto-insert-delay"
            type="number"
            min="0"
            value={preferences.autoInsertDelay || 0}
            onChange={e => handleDelayChange('autoInsert', e.target.value)}
            className={delayInputClass}
          />
        </div>

        <div className="border-t border-[#E8D7AD]" />

        <div className="flex items-center justify-between py-0.5">
          <div>
            <label htmlFor="auto-submit-delay" className="block text-xs font-medium text-[#172B2D]">
              Auto submit
            </label>
            <p className="text-[11px] text-[#546D6E]">Delay before submitting prompt</p>
          </div>
          <input
            id="auto-submit-delay"
            type="number"
            min="0"
            value={preferences.autoSubmitDelay || 0}
            onChange={e => handleDelayChange('autoSubmit', e.target.value)}
            className={delayInputClass}
          />
        </div>

        <div className="border-t border-[#E8D7AD]" />

        <div className="flex items-center justify-between py-0.5">
          <div>
            <label htmlFor="auto-execute-delay" className="block text-xs font-medium text-[#172B2D]">
              Auto execute
            </label>
            <p className="text-[11px] text-[#546D6E]">Delay before executing tool calls</p>
          </div>
          <input
            id="auto-execute-delay"
            type="number"
            min="0"
            value={preferences.autoExecuteDelay || 0}
            onChange={e => handleDelayChange('autoExecute', e.target.value)}
            className={delayInputClass}
          />
        </div>
      </div>

      {/* Auto-Pilot Loop Guard */}
      <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className={sectionLabelClass}>Auto-Pilot Loop Guard</div>
          <span className="text-[10px] font-mono font-bold text-[#172B2D]">
            {autoPilotConfig.maxTurns === 0 ? 'Unlimited (∞)' : `${autoPilotConfig.maxTurns} turns`}
          </span>
        </div>
        <p className="text-[11px] text-[#546D6E]">
          Maksimal auto-submit beruntun per prompt sebelum dijeda otomatis
        </p>
        <div className="grid grid-cols-4 gap-1.5 pt-0.5">
          {AUTOPILOT_PRESETS.map(preset => {
            const active = autoPilotConfig.maxTurns === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => handleAutoPilotTurnsChange(preset.value)}
                className={cn(
                  'py-1 rounded text-[11px] font-bold font-mono border transition-colors',
                  active
                    ? 'bg-[#FF8C52] border-[#D95D22] text-[#FFFDF5]'
                    : 'bg-[#FFFDF5] border-[#DFCA96] text-[#172B2D] hover:bg-[#FFF0C5]',
                )}>
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Safety Guard */}
      <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] p-3 space-y-2">
        <div className={sectionLabelClass}>Safety Guard</div>
        <div className="flex items-center justify-between gap-3 py-0.5">
          <div>
            <label className="block text-xs font-medium text-[#172B2D]">Confirm Destructive Tools</label>
            <p className="text-[11px] text-[#546D6E]">
              Auto-runs read/inspect tools; pauses delete, shell, write, or locked tools for 1-click approval
            </p>
          </div>
          <ToggleWithoutLabel
            label="Confirm Destructive Tools"
            checked={safetyConfig.enabled}
            onChange={handleSafetyEnabledToggle}
          />
        </div>
      </div>

      {/* Developer (dev builds only) */}
      {process.env.NODE_ENV === 'development' && (
        <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] p-3 space-y-2">
          <div className={sectionLabelClass}>Developer</div>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              'w-full border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] hover:bg-[#FDF3D6]',
            )}
            onClick={() => {
              const shadowHost = (window as any).activeSidebarManager?.getShadowHost();
              if (shadowHost && shadowHost.shadowRoot) {
                logMessage('Shadow DOM debug requested');
              } else {
                logMessage('Cannot debug: Shadow DOM not found');
              }
            }}>
            Debug Styles
          </Button>
        </div>
      )}
    </div>
  );
};

export default Settings;
