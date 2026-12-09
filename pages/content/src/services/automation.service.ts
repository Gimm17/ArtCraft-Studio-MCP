/**
 * Automation Service for MCP SuperAssistant
 * 
 * This service handles the automation features (auto insert, auto submit, auto execute)
 * that were previously part of the legacy adapter system. It integrates with the new
 * Zustand architecture and plugin-based adapter system.
 * 
 * Features:
 * - Auto Insert: Automatically insert function execution results into the current page
 * - Auto Submit: Automatically submit forms after auto-insertion
 * - Auto Execute: Log when tool execution is completed (extensible for future features)
 * 
 * The service listens for 'mcp:tool-execution-complete' events and performs actions
 * based on the current automation state from the user preferences store.
 */

import { useUserPreferences } from '../hooks/useStores';
import { useCurrentAdapter } from '../hooks/useAdapter';
import { eventBus } from '../events/event-bus';
import { createLogger } from '@extension/shared/lib/logger';
import { loadAutoPilotConfig } from '../utils/studioFeatures';

// Store references for accessing state outside React components

const logger = createLogger('AutomationService');

let storeRefs: {
  getUserPreferences: (() => Promise<any>) | null;
  getCurrentAdapterState: (() => Promise<any>) | null;
} = {
  getUserPreferences: null,
  getCurrentAdapterState: null,
};

// Initialize store access functions
async function initializeStoreAccess() {
  try {
    // Store the store access functions for later use
    storeRefs.getUserPreferences = async () => {
      // Import dynamically to avoid circular dependencies
      const { useUIStore } = await import('../stores/ui.store');
      return useUIStore.getState().preferences;
    };

    storeRefs.getCurrentAdapterState = async () => {
      // Import dynamically to avoid circular dependencies
      const { useAdapterStore } = await import('../stores/adapter.store');
      const adapterState = useAdapterStore.getState();
      const activeAdapterRegistration = adapterState.getActiveAdapter();
      
      const plugin = activeAdapterRegistration?.plugin;
      
      return {
        plugin,
        // Bind methods to maintain proper 'this' context
        insertText: plugin?.insertText ? plugin.insertText.bind(plugin) : null,
        attachFile: plugin?.attachFile ? plugin.attachFile.bind(plugin) : null,
        submitForm: plugin?.submitForm ? plugin.submitForm.bind(plugin) : null,
        isReady: !!plugin && 
                activeAdapterRegistration.status === 'active' && 
                !adapterState.lastAdapterError
      };
    };

    logger.debug('[AutomationService] Store access functions initialized');
  } catch (error) {
    logger.error('[AutomationService] Error initializing store access:', error);
  }
}

// Type definitions for automation events
export interface ToolExecutionCompleteDetail {
  result?: string;
  isFileAttachment?: boolean;
  file?: File;
  fileName?: string;
  confirmationText?: string;
  skipAutoInsertCheck?: boolean;
  callId?: string;
  functionName?: string;
}

export interface AutomationState {
  autoInsert: boolean;
  autoSubmit: boolean;
  autoExecute: boolean;
  autoInsertDelay: number;
  autoSubmitDelay: number;
  autoExecuteDelay: number;
  autoDiscovery: boolean; // Auto-run discovery meta-tools (get_tool_schema/tool_lookup) even when autoExecute is off
}

/**
 * Automation Service Class
 * Handles all automation logic for MCP tool execution results
 */
export class AutomationService {
  private static instance: AutomationService | null = null;
  private isInitialized = false;
  private eventListener: ((event: Event) => void) | null = null;
  private manualSendKeyListener: ((event: KeyboardEvent) => void) | null = null;
  private manualSendClickListener: ((event: MouseEvent) => void) | null = null;
  private resetGuardListener: ((event: Event) => void) | null = null;
  private queryGuardListener: (() => void) | null = null;
  private autoPilotConfigListener: ((event: Event) => void) | null = null;
  // Coalesced auto-submit: one message can produce N tool results (multi-call).
  // We submit ONCE after the whole batch settles instead of once per result.
  private pendingSubmitTimer: number | null = null;
  private submitDeferStart = 0;

  // Auto-Pilot Loop Guard: cap consecutive auto-submits per user prompt (0 = Unlimited)
  private consecutiveAutoSubmits = 0;
  private loopGuardPaused = false;
  private hasPendingPausedSubmit = false;
  private insertedResultSignatures = new Set<string>();

  // Private constructor for singleton pattern
  private constructor() {}

  /**
   * Get the singleton instance of AutomationService
   */
  public static getInstance(): AutomationService {
    if (!AutomationService.instance) {
      AutomationService.instance = new AutomationService();
    }
    return AutomationService.instance;
  }

  /**
   * Initialize the automation service
   * Sets up event listeners and integrates with the store system
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      logger.debug('[AutomationService] Already initialized, skipping');
      return;
    }

    logger.debug('[AutomationService] Initializing automation service');

    // Initialize store access functions
    await initializeStoreAccess();

    // Set up event listener for tool execution completion
    this.setupToolExecutionListener();

    // Set up Loop Guard listeners for manual prompt resets & sidebar sync
    this.setupLoopGuardListeners();

    // Listen for MCP state changes to update automation availability
    this.setupMCPStateListener();

    // Expose initial automation state to window for render_prescript access
    await this.exposeAutomationStateToWindow();

    this.isInitialized = true;
    logger.debug('[AutomationService] Automation service initialized successfully');
  }

  /**
   * Clean up the automation service
   * Removes event listeners and cleans up resources
   */
  public cleanup(): void {
    if (!this.isInitialized) {
      return;
    }

    logger.debug('[AutomationService] Cleaning up automation service');

    // Remove DOM event listener
    if (this.eventListener) {
      document.removeEventListener('mcp:tool-execution-complete', this.eventListener);
      this.eventListener = null;
    }
    this.teardownLoopGuardListeners();

    this.isInitialized = false;
    logger.debug('[AutomationService] Automation service cleaned up');
  }

  private getMaxAutoSubmits(): number {
    return loadAutoPilotConfig().maxTurns;
  }

  private emitLoopGuardState(): void {
    if (typeof window === 'undefined') return;
    const max = this.getMaxAutoSubmits();
    window.dispatchEvent(
      new CustomEvent('artcraft:loop-guard-updated', {
        detail: {
          count: this.consecutiveAutoSubmits,
          max,
          unlimited: max === 0,
          paused: this.loopGuardPaused,
        },
      }),
    );
  }

  public resetLoopGuard(autoResume = false): void {
    this.insertedResultSignatures.clear();
    const shouldResume = autoResume && this.hasPendingPausedSubmit;
    this.hasPendingPausedSubmit = false;
    this.consecutiveAutoSubmits = 0;
    this.loopGuardPaused = false;
    this.emitLoopGuardState();
    if (shouldResume) {
      void this.resumePausedSubmit();
    }
  }

  private async resumePausedSubmit(): Promise<void> {
    try {
      const running = !!document.querySelector('.function-block.exec-running');
      const pending = ((window as any).__mcpExecPending || 0) > 0;
      if (running || pending) {
        logger.debug('[AutomationService] Skipping resume submit while tools are still executing');
        return;
      }
      if (!storeRefs.getCurrentAdapterState) return;
      const { plugin: activePlugin, submitForm, isReady } = await storeRefs.getCurrentAdapterState();
      if (!isReady || !activePlugin || !submitForm) return;

      this.consecutiveAutoSubmits += 1;
      this.loopGuardPaused = false;
      this.emitLoopGuardState();
      await submitForm();
    } catch (err) {
      logger.error('[AutomationService] Error resuming paused auto-submit:', err);
    }
  }

  private setupLoopGuardListeners(): void {
    this.teardownLoopGuardListeners();

    this.manualSendKeyListener = (e: KeyboardEvent) => {
      if (!e.isTrusted || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || target.tagName === 'TEXTAREA' || target.closest('.ql-editor'))) {
        this.resetLoopGuard(false);
      }
    };

    this.manualSendClickListener = (e: MouseEvent) => {
      if (!e.isTrusted) return;
      const target = e.target as HTMLElement | null;
      const btn = target?.closest?.('button') as HTMLButtonElement | null;
      if (!btn) return;
      const label = `${btn.getAttribute('aria-label') || ''} ${btn.className || ''}`;
      if (/kirim|send|submit/i.test(label) || btn.classList.contains('send-button') || !!btn.querySelector('mat-icon[fonticon="send"]')) {
        this.resetLoopGuard(false);
      }
    };

    this.resetGuardListener = (e: Event) => {
      const resume = Boolean((e as CustomEvent<{ resume?: boolean }>)?.detail?.resume);
      this.resetLoopGuard(resume);
    };

    this.queryGuardListener = () => {
      this.emitLoopGuardState();
    };

    this.autoPilotConfigListener = () => {
      const max = this.getMaxAutoSubmits();
      if (this.loopGuardPaused && (max === 0 || this.consecutiveAutoSubmits < max)) {
        this.loopGuardPaused = false;
      }
      this.emitLoopGuardState();
    };

    document.addEventListener('keydown', this.manualSendKeyListener, true);
    document.addEventListener('click', this.manualSendClickListener, true);
    window.addEventListener('artcraft:reset-loop-guard', this.resetGuardListener);
    window.addEventListener('artcraft:query-loop-guard', this.queryGuardListener);
    window.addEventListener('artcraft:autopilot-config-updated', this.autoPilotConfigListener);
  }

  private teardownLoopGuardListeners(): void {
    if (this.manualSendKeyListener) {
      document.removeEventListener('keydown', this.manualSendKeyListener, true);
      this.manualSendKeyListener = null;
    }
    if (this.manualSendClickListener) {
      document.removeEventListener('click', this.manualSendClickListener, true);
      this.manualSendClickListener = null;
    }
    if (this.resetGuardListener) {
      window.removeEventListener('artcraft:reset-loop-guard', this.resetGuardListener);
      this.resetGuardListener = null;
    }
    if (this.queryGuardListener) {
      window.removeEventListener('artcraft:query-loop-guard', this.queryGuardListener);
      this.queryGuardListener = null;
    }
    if (this.autoPilotConfigListener) {
      window.removeEventListener('artcraft:autopilot-config-updated', this.autoPilotConfigListener);
      this.autoPilotConfigListener = null;
    }
  }

  /**
   * Set up the main event listener for tool execution completion
   */
  private setupToolExecutionListener(): void {
    // Remove existing listener if any
    if (this.eventListener) {
      document.removeEventListener('mcp:tool-execution-complete', this.eventListener);
    }

    // Create new event listener
    this.eventListener = (event: Event) => {
      this.handleToolExecutionComplete(event as CustomEvent<ToolExecutionCompleteDetail>);
    };

    // Add event listener to document
    document.addEventListener('mcp:tool-execution-complete', this.eventListener);
    logger.debug('[AutomationService] Tool execution event listener registered');
  }

  /**
   * Set up listener for MCP state changes
   */
  private setupMCPStateListener(): void {
    // Listen for MCP connection state changes via the event bus
    eventBus.on('connection:status-changed', ({ status }) => {
      logger.debug('[AutomationService] MCP connection status changed:', status);
      // Could add logic here to disable automation when MCP is disconnected
    });
  }

  /**
   * Main handler for tool execution completion events
   */
  private async handleToolExecutionComplete(event: CustomEvent<ToolExecutionCompleteDetail>): Promise<void> {
    if (!event.detail) {
      logger.warn('[AutomationService] Tool execution complete event received without detail');
      return;
    }

    const detail = event.detail;
    logger.debug('[AutomationService] Tool execution complete event received:', detail);

    try {
      // Get current automation state from user preferences
      const automationState = await this.getAutomationState();
      
      if (!automationState) {
        logger.debug('[AutomationService] Could not get automation state, skipping automation');
        return;
      }

      // Update automation state on window for render_prescript access
      await this.exposeAutomationStateToWindow();

      logger.debug('[AutomationService] Current automation state:', automationState);

      // Handle Auto Execute (always run if enabled, independent of other actions)
      if (automationState.autoExecute) {
        this.handleAutoExecute(detail);
      }

      // Handle Auto Insert and Auto Submit logic
      // Skip auto-insert if skipAutoInsertCheck is true (for manual actions)
      const shouldAutoInsert = automationState.autoInsert && !detail.skipAutoInsertCheck;
      
      if (shouldAutoInsert) {
        const insertSuccess = await this.handleAutoInsert(detail);
        
        // Only proceed with auto submit if auto insert was successful
        // and auto submit is enabled. Coalesce so a multi-call batch submits once.
        if (insertSuccess && automationState.autoSubmit) {
          this.scheduleCoalescedSubmit(detail, automationState.autoSubmitDelay);
        }
      } else {
        logger.debug('[AutomationService] Auto Insert disabled, skipping insert and submit actions');
      }

    } catch (error) {
      logger.error('[AutomationService] Error handling tool execution complete:', error);
    }
  }

  /**
   * Get current automation state from user preferences store
   */
  private async getAutomationState(): Promise<AutomationState | null> {
    try {
      // Access the user preferences using the store reference
      if (!storeRefs.getUserPreferences) {
        logger.error('[AutomationService] Store access not initialized');
        return null;
      }

      const preferences = await storeRefs.getUserPreferences();
      
      // Extract automation settings from preferences
      return {
        autoInsert: preferences.autoInsert || false,
        autoSubmit: preferences.autoSubmit || false,
        autoExecute: preferences.autoExecute || false,
        autoInsertDelay: preferences.autoInsertDelay || 0,
        autoSubmitDelay: preferences.autoSubmitDelay || 0,
        autoExecuteDelay: preferences.autoExecuteDelay || 0,
        autoDiscovery: preferences.autoDiscovery !== false, // Default true when unset
      };
    } catch (error) {
      logger.error('[AutomationService] Error getting automation state:', error);
      return null;
    }
  }

  /**
   * Handle Auto Execute functionality
   * Currently just logs the execution, but extensible for future features
   */
  private async handleAutoExecute(detail: ToolExecutionCompleteDetail): Promise<void> {
    const preferences = await storeRefs.getUserPreferences?.();
    const delay = preferences?.autoExecuteDelay || 0;

    if (delay > 0) {
      logger.debug(`Auto Execute: Waiting ${delay} seconds before execution`);
      await new Promise(resolve => setTimeout(resolve, delay * 1000));
    }

    logger.debug('[AutomationService] Auto Execute: Tool execution completed', {
      functionName: detail.functionName,
      callId: detail.callId,
      hasResult: !!detail.result,
      isFileAttachment: detail.isFileAttachment,
      fileName: detail.fileName,
      appliedDelay: delay
    });

    // Emit event for potential future integrations
    // eventBus.emit('automation:execute-completed', {
    //   detail,
    //   timestamp: Date.now()
    // });
  }

  /**
   * Handle Auto Insert functionality
   * Inserts text or attaches files based on the execution result
   */
  private async handleAutoInsert(detail: ToolExecutionCompleteDetail): Promise<boolean> {
    const preferences = await storeRefs.getUserPreferences?.();
    const delay = preferences?.autoInsertDelay || 0;

    if (delay > 0) {
      logger.debug(`Auto Insert: Waiting ${delay} seconds before insertion`);
      await new Promise(resolve => setTimeout(resolve, delay * 1000));
    }

    logger.debug('[AutomationService] Handling auto insert', { appliedDelay: delay });

    // Additional safety check: Don't auto-insert if skipAutoInsertCheck is true
    if (detail.skipAutoInsertCheck) {
      logger.debug('[AutomationService] Skipping auto insert due to skipAutoInsertCheck flag');
      return false;
    }

    try {
      // Get current adapter from the adapter hook
      if (!storeRefs.getCurrentAdapterState) {
        logger.error('[AutomationService] Adapter store access not initialized');
        return false;
      }

      const { plugin: activePlugin, insertText, attachFile, isReady } = await storeRefs.getCurrentAdapterState();

      if (!isReady || !activePlugin) {
        logger.warn('[AutomationService] No active adapter available for auto insert');
        return false;
      }

      logger.debug('[AutomationService] Using adapter for auto insert:', activePlugin.name);

      // Handle file attachment
      if (detail.isFileAttachment && detail.file && attachFile) {
        logger.debug('[AutomationService] Auto inserting file:', detail.file.name);
        
        try {
          const success = await attachFile(detail.file);
          
          if (success) {
            logger.debug('[AutomationService] File attached successfully via auto insert');
            
            // Optionally insert confirmation text if provided
            if (detail.confirmationText && insertText) {
              logger.debug('[AutomationService] Inserting file confirmation text');
              // Small delay to ensure file attachment is processed
              setTimeout(async () => {
                try {
                  await insertText(detail.confirmationText!, { source: 'tool-result' });
                } catch (error) {
                  logger.error('[AutomationService] Error inserting confirmation text:', error);
                }
              }, 100);
            }
            
            return true;
          } else {
            logger.warn('[AutomationService] File attachment failed');
            return false;
          }
        } catch (attachError) {
          logger.error('[AutomationService] Error calling attachFile method:', attachError);
          logger.error('[AutomationService] attachFile context info:', {
            hasAttachFile: !!attachFile,
            attachFileType: typeof attachFile,
            activePluginName: activePlugin?.name,
            fileName: detail.file?.name
          });
          return false;
        }
      }
      
      // Handle text insertion
      else if (detail.result && insertText) {
        const sig = `${detail.callId || ''}::${detail.functionName || ''}::${detail.result}`;
        if (this.insertedResultSignatures.has(sig)) {
          logger.debug('[AutomationService] Skipping duplicate auto-insert for already-inserted result');
          return false;
        }
        this.insertedResultSignatures.add(sig);
        if (this.insertedResultSignatures.size > 100) {
          const first = this.insertedResultSignatures.values().next().value;
          if (first) this.insertedResultSignatures.delete(first);
        }

        logger.debug('[AutomationService] Auto inserting text result');
        
        try {
          const success = await insertText(detail.result, { source: 'tool-result' });
          
          if (success) {
            logger.debug('[AutomationService] Text inserted successfully via auto insert');
            return true;
          } else {
            logger.warn('[AutomationService] Text insertion failed');
            return false;
          }
        } catch (insertError) {
          logger.error('[AutomationService] Error calling insertText method:', insertError);
          logger.error('[AutomationService] insertText context info:', {
            hasInsertText: !!insertText,
            insertTextType: typeof insertText,
            activePluginName: activePlugin?.name
          });
          return false;
        }
      }
      
      // No valid insertion method found
      else {
        logger.warn('[AutomationService] No valid insertion method found for auto insert', {
          hasResult: !!detail.result,
          isFileAttachment: detail.isFileAttachment,
          hasFile: !!detail.file,
          hasInsertText: !!insertText,
          hasAttachFile: !!attachFile
        });
        return false;
      }

    } catch (error) {
      logger.error('[AutomationService] Error during auto insert:', error);
      return false;
    }
  }

  /**
   * Coalesce auto-submit across a batch of tool results. Each result resets a
   * quiet-period timer; the submit fires only once nothing is still running,
   * queued, or streaming — so a message with several function calls produces a
   * single reply containing every <function_result> block.
   */
  private scheduleCoalescedSubmit(detail: ToolExecutionCompleteDetail, autoSubmitDelay: number): void {
    if (this.pendingSubmitTimer !== null) {
      clearTimeout(this.pendingSubmitTimer);
      this.pendingSubmitTimer = null;
    }
    // Refresh the cap clock on each newly completed tool result in a batch
    this.submitDeferStart = Date.now();

    const baseDelay = 450 + (autoSubmitDelay || 0) * 1000;

    const getLatestResponseScope = (): ParentNode => {
      const blocks = document.querySelectorAll('.function-block');
      const lastBlock = blocks.length > 0 ? blocks[blocks.length - 1] : null;
      const container = lastBlock?.closest(
        'model-response, message-content, .model-response-text, .response-container, [data-message-author-role="assistant"], article, .conversation-turn',
      );
      return container || document;
    };

    const check = () => {
      const scope = getLatestResponseScope();
      const running = !!scope.querySelector('.function-block.exec-running');
      const pending = ((window as any).__mcpExecPending || 0) > 0;
      const streaming = !!scope.querySelector('.function-block.function-loading');

      // Scope Expected-vs-done to the latest assistant response so stale cards
      // from earlier turns in long threads cannot stall auto-submit.
      const panels = scope.querySelectorAll('.function-results-panel[data-call-id]');
      let expected = 0;
      let done = 0;
      panels.forEach(p => {
        const hasBody = !!p.querySelector('.function-result-success, .function-result-error');
        const block = p.closest('.function-block');
        const active = !!block && (
          block.classList.contains('exec-running') ||
          block.classList.contains('exec-success') ||
          block.classList.contains('exec-error') ||
          block.classList.contains('function-loading')
        );
        if (hasBody) done++;
        if (active || hasBody) expected++;
      });
      const resultsPending = done < expected;

      const elapsed = Date.now() - this.submitDeferStart;
      const activelyExecuting = running || pending || streaming;
      const deferredTooLong = activelyExecuting ? elapsed > 125000 : elapsed > 15000;

      if ((running || pending || streaming || resultsPending) && !deferredTooLong) {
        this.pendingSubmitTimer = window.setTimeout(check, 500);
        return;
      }

      this.pendingSubmitTimer = null;
      void this.handleAutoSubmit(detail);
    };

    this.pendingSubmitTimer = window.setTimeout(check, baseDelay);
  }

  /**
   * Handle Auto Submit functionality
   * Submits the current form after auto insertion
   */
  private async handleAutoSubmit(detail: ToolExecutionCompleteDetail): Promise<boolean> {
    const preferences = await storeRefs.getUserPreferences?.();
    const delay = preferences?.autoSubmitDelay || 0;

    logger.debug('[AutomationService] Handling auto submit', { appliedDelay: delay });

    try {
      // Get current adapter from the adapter hook
      if (!storeRefs.getCurrentAdapterState) {
        logger.error('[AutomationService] Adapter store access not initialized');
        return false;
      }

      const { plugin: activePlugin, submitForm, isReady } = await storeRefs.getCurrentAdapterState();

      if (!isReady || !activePlugin || !submitForm) {
        logger.warn('[AutomationService] No active adapter or submit capability available for auto submit');
        return false;
      }

      logger.debug('[AutomationService] Using adapter for auto submit:', activePlugin.name);

      // Loop Guard: stop after configured consecutive auto-submits (0 = Unlimited)
      const maxTurns = this.getMaxAutoSubmits();
      if (maxTurns > 0 && this.consecutiveAutoSubmits >= maxTurns) {
        this.loopGuardPaused = true;
        this.hasPendingPausedSubmit = true;
        this.emitLoopGuardState();
        logger.warn(`[AutomationService] Loop Guard paused after ${maxTurns} consecutive auto-submits`);
        return false;
      }

      // Add a small delay to ensure any prior insertion/attachment has settled in the UI
      await new Promise(resolve => setTimeout(resolve, 350));

      this.consecutiveAutoSubmits += 1;
      this.loopGuardPaused = false;
      this.hasPendingPausedSubmit = false;
      this.emitLoopGuardState();

      try {
        const success = await submitForm();
        
        if (success) {
          logger.debug('[AutomationService] Form submitted successfully via auto submit');
          return true;
        } else {
          logger.warn('[AutomationService] Form submission failed');
          return false;
        }
      } catch (submitError) {
        logger.error('[AutomationService] Error calling submitForm method:', submitError);
        logger.error('[AutomationService] submitForm context info:', {
          hasSubmitForm: !!submitForm,
          submitFormType: typeof submitForm,
          activePluginName: activePlugin?.name
        });
        return false;
      }

    } catch (error) {
      logger.error('[AutomationService] Error during auto submit:', error);
      return false;
    }
  }

  /**
   * Check if automation service is initialized
   */
  public isServiceInitialized(): boolean {
    return this.isInitialized;
  }

  /**
   * Get current automation state (public method for external access)
   */
  public async getCurrentAutomationState(): Promise<AutomationState | null> {
    return await this.getAutomationState();
  }

  /**
   * Force trigger automation for testing/debugging purposes
   */
  public async triggerTestAutomation(detail: ToolExecutionCompleteDetail): Promise<void> {
    logger.debug('[AutomationService] Triggering test automation');
    await this.handleToolExecutionComplete(new CustomEvent('mcp:tool-execution-complete', { detail }));
  }

  /**
   * Expose current automation state to window object for access by render_prescript
   */
  private async exposeAutomationStateToWindow(): Promise<void> {
    try {
      const automationState = await this.getAutomationState();
      if (automationState) {
        (window as any).__mcpAutomationState = automationState;
        logger.debug('[AutomationService] Exposed automation state to window:', automationState);
      }
    } catch (error) {
      logger.error('[AutomationService] Error exposing automation state to window:', error);
    }
  }

  /**
   * Update automation state on window object when preferences change
   */
  public async updateAutomationStateOnWindow(): Promise<void> {
    await this.exposeAutomationStateToWindow();
  }
}

// Export singleton instance
export const automationService = AutomationService.getInstance();

// Export initialization function for easy setup
export async function initializeAutomationService(): Promise<void> {
  await automationService.initialize();
}

// Export cleanup function
export function cleanupAutomationService(): void {
  automationService.cleanup();
}

// Default export for convenience
export default automationService;

// Development utilities
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  // Expose automation service for debugging
  (window as any).__automationService = {
    service: automationService,
    getState: async () => await automationService.getCurrentAutomationState(),
    testAutoInsert: async (text: string) => {
      return automationService.triggerTestAutomation({
        result: text,
        isFileAttachment: false,
        skipAutoInsertCheck: false
      });
    },
    testAutoSubmit: async () => {
      return automationService.triggerTestAutomation({
        result: 'Test result for auto submit',
        isFileAttachment: false,
        skipAutoInsertCheck: true // Force insert so submit can run
      });
    },
    testFileAttachment: async (fileName: string = 'test.txt', content: string = 'Test file content') => {
      const file = new File([content], fileName, { type: 'text/plain' });
      return automationService.triggerTestAutomation({
        isFileAttachment: true,
        file,
        fileName,
        confirmationText: `File ${fileName} attached successfully`,
        skipAutoInsertCheck: false
      });
    }
  };
  
  logger.debug('[AutomationService] Debug utilities exposed on window.__automationService');
}
