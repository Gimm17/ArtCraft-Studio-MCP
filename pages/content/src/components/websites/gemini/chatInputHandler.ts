/**
 * Gemini Chat Input Handler
 *
 * This file implements functions for interacting with Gemini's chat input field
 */

import { logMessage } from '@src/utils/helpers';
import { createLogger } from '@extension/shared/lib/logger';

// CSS selectors for Gemini's UI elements

const logger = createLogger('GeminiChatInputHandler');

const GEMINI_SEND_SELECTORS = [
  'button.send-button',
  'button[data-testid="send-button"]',
  'button.mat-mdc-icon-button.send-button',
  'button[aria-label*="Kirim"]',
  'button[aria-label*="Send"]',
  'button.submit',
  '.send-button-container button',
  'button:has(mat-icon[fonticon="send"])',
  'button:has(mat-icon[fonticon="arrow_upward"])',
].join(', ');

const SELECTORS = {
  CHAT_INPUT: 'div.ql-editor.textarea.new-input-ui p, .ql-editor p, div[contenteditable="true"]',
  SUBMIT_BUTTON: GEMINI_SEND_SELECTORS,
  FILE_UPLOAD_BUTTON: 'button[aria-label="Add files"]',
  FILE_INPUT: 'input[type="file"]',
  MAIN_PANEL: '.chat-web',
  DROP_ZONE: 'div[xapfileselectordropzone], .text-input-field, .input-area, .ql-editor',
  FILE_PREVIEW: '.file-preview, .xap-filed-upload-preview',
};

/**
 * Insert text into the Gemini chat input field
 * @param text The text to insert
 * @returns Boolean indicating if the insertion was successful
 */
export function insertTextToChatInput(text: string): boolean {
  logMessage(`Inserting text into Gemini chat input: ${text.substring(0, 50)}${text.length > 50 ? '...' : ''}`);

  const inputElem = document.querySelector(SELECTORS.CHAT_INPUT) as HTMLTextAreaElement;

  if (!inputElem) {
    logMessage('Error: Could not find Gemini chat input element');
    return false;
  }

  try {
    // Store the original value
    const originalValue = inputElem.textContent;

    // Focus the input element
    inputElem.focus();

    // Insert the text by updating the value and dispatching appropriate events
    //append the text to the original value  in new line
    inputElem.textContent = originalValue ? originalValue + '\n' + text : text;

    // Dispatch events to simulate user typing
    inputElem.dispatchEvent(new Event('input', { bubbles: true }));
    inputElem.dispatchEvent(new Event('change', { bubbles: true }));

    // Log the result
    logMessage(
      `Text inserted into Gemini chat input. Original length: ${originalValue?.length}, New length: ${text.length}`,
    );
    return true;
  } catch (error) {
    logMessage(`Error inserting text into Gemini chat input: ${error}`);
    return false;
  }
}

/**
 * Insert a tool result into the Gemini chat input
 * @param result The tool result to insert
 * @returns Boolean indicating if the insertion was successful
 */
export function insertToolResultToChatInput(result: string): boolean {
  return insertTextToChatInput(result);
}

/**
 * Submit the current text in the Gemini chat input
 * @returns Boolean indicating if the submission was successful
 */
export async function submitChatInput(): Promise<boolean> {
  logMessage('Submitting Gemini chat input');

  const findVisibleEnabledSend = (): HTMLButtonElement | null => {
    for (const sel of SELECTORS.SUBMIT_BUTTON.split(',').map(s => s.trim()).filter(Boolean)) {
      try {
        for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>(sel))) {
          if (btn.hasAttribute('aria-haspopup') || btn.hasAttribute('aria-expanded')) continue;
          if (btn.closest('bard-mode-switcher, [class*="model-picker"], [class*="mode-switcher"], .toolbox-drawer')) continue;
          const label = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''} ${btn.textContent || ''}`;
          if (/stop|henti|mic|mikrofon|voice|upload|unggah|mcp|model|neon|hydrogen|carbon|potassium|flash|pro|tinggi|expand|perluas|fullscreen|periodic/i.test(label)) continue;
          const rect = btn.getBoundingClientRect();
          if (!btn.disabled && btn.getAttribute('aria-disabled') !== 'true' && rect.width > 0 && rect.height > 0) {
            return btn;
          }
        }
      } catch {}
    }
    return null;
  };

  let submitButton: HTMLButtonElement | null = null;
  for (let i = 0; i < 15; i++) {
    submitButton = findVisibleEnabledSend();
    if (submitButton) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  try {
    if (submitButton) {
      submitButton.click();
      logMessage('Clicked Gemini submit button');
      return true;
    }

    const editor = document.querySelector('div.ql-editor, div[contenteditable="true"]') as HTMLElement | null;
    if (editor) {
      editor.focus();
      editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      logMessage('Submitted Gemini chat input via Enter fallback');
      return true;
    }

    logMessage('Error: Could not find Gemini submit button');
    return false;
  } catch (error) {
    logMessage(`Error submitting Gemini chat input: ${error}`);
    return false;
  }
}

/**
 * Check if file upload is supported
 * @returns Boolean indicating if file upload is supported
 */
export function supportsFileUpload(): boolean {
  const dropZone = document.querySelector('div[xapfileselectordropzone], .text-input-field, .input-area');
  return !!dropZone;
}

/**
 * Attach a file to the Gemini chat input
 * @param file The file to attach
 * @returns Promise that resolves to true if successful, false otherwise
 */
export async function attachFileToChatInput(file: File): Promise<boolean> {
  logMessage(`Attaching file: ${file.name}`);
  try {
    // Load drop listener script into page context
    const listenerUrl = chrome.runtime.getURL('dragDropListener.js');
    const scriptEl = document.createElement('script');
    scriptEl.src = listenerUrl;
    await new Promise<void>((resolve, reject) => {
      scriptEl.onload = () => resolve();
      scriptEl.onerror = () => reject(new Error('Failed to load drop listener script'));
      (document.head || document.documentElement).appendChild(scriptEl);
    });
    scriptEl.remove();

    // Read file as DataURL and post primitives to page context
    const dataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    window.postMessage(
      {
        type: 'MCP_DROP_FILE',
        fileName: file.name,
        fileType: file.type,
        lastModified: file.lastModified,
        fileData: dataUrl,
      },
      '*',
    );
  } catch (error) {
    logger.error('Error injecting file drop listener or sending data:', error);
    return false;
  }
  return await checkFilePreview('message-post');
}

/** Helper function to check for file preview */
async function checkFilePreview(method: string): Promise<boolean> {
  return new Promise(resolve => {
    setTimeout(() => {
      const filePreview = document.querySelector('.file-preview, .xap-filed-upload-preview');
      if (filePreview) {
        logMessage(`Success: File preview element found after ${method}.`);
        resolve(true);
      } else {
        logMessage(`Warning: File preview element not found after ${method}. Assuming success.`);
        // Optimistic resolution
        resolve(true);
      }
    }, 500);
  });
}
