import { logMessage } from './helpers';
import { createLogger } from '@extension/shared/lib/logger';

/**
 * Injects CSS into a Shadow DOM with proper error handling
 * This enhanced version ensures CSS is properly scoped and applied in the Shadow DOM
 *
 * @param shadowRoot The Shadow DOM root to inject styles into
 * @param cssPath The path to the CSS file relative to the extension root
 * @returns Promise that resolves when the CSS is injected or rejects with an error
 */

const logger = createLogger('ShadowDomUtils');

export const injectShadowDomCSS = async (shadowRoot: ShadowRoot, cssPath: string): Promise<void> => {
  if (!shadowRoot) {
    throw new Error('Shadow root is not available for style injection');
  }

  try {
    const cssUrl = chrome.runtime.getURL(cssPath);
    logMessage(`Fetching CSS from: ${cssUrl}`);

    const response = await fetch(cssUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch CSS: ${response.statusText} (URL: ${cssUrl})`);
    }

    let cssText = await response.text();
    if (cssText.length === 0) {
      throw new Error('CSS content is empty');
    }

    logMessage(`Fetched CSS content (${cssText.length} bytes)`);

    // Modify the CSS to better target elements within the Shadow DOM
    cssText = transformCSSForShadowDOM(cssText);

    const styleElement = document.createElement('style');
    styleElement.textContent = cssText;
    shadowRoot.appendChild(styleElement);

    logMessage('Successfully injected CSS into Shadow DOM with additional customizations');
    return Promise.resolve();
  } catch (error) {
    logMessage(`Error injecting CSS into Shadow DOM: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
};

/**
 * Transform CSS to better work within Shadow DOM
 * This function processes the CSS to ensure it targets elements within the Shadow DOM correctly
 *
 * @param css The original CSS content
 * @returns The transformed CSS content
 */
function transformCSSForShadowDOM(css: string): string {
  // Keep track of CSS processing
  logMessage('Transforming CSS for Shadow DOM compatibility');

  // Remove any host-targeting selectors that might cause conflicts
  css = css.replace(/:root/g, ':host');

  // Scope all CSS selectors to the Shadow DOM host to prevent leaking
  css = css.replace(/(^|\})([^{}]+)\{/gm, '$1:host $2 {');

  // Add custom Shadow DOM envelope styles (allow inheritance)
  css = `
    /* Shadow DOM Envelope Styles */
    :host {
      display: block;
      font-family: inherit;
      color: inherit;
    }

    /* Ensure all styles are properly contained */
    * {
      box-sizing: border-box;
    }

    /* Original CSS with modifications */
    ${css}
  `;

  return css;
}

/**
 * Generate custom styles specifically for the Shadow DOM
 * These styles help ensure the UI renders correctly within the Shadow DOM
 *
 * @returns CSS string with custom styles
 */

/**
 * Apply critical styles directly to an element within the Shadow DOM
 * This can be used to fix specific styling issues on individual elements
 *
 * @param element The element to style
 * @param styles CSS styles as a string
 */
export const applyShadowDomElementStyles = (element: HTMLElement, styles: string): void => {
  if (!element) return;

  // Apply styles directly to the element
  element.setAttribute('style', `${element.getAttribute('style') || ''}; ${styles}`);
  logMessage(`Applied direct styles to element: ${element.tagName}`);
};

/**
 * Apply dark mode styling to the Shadow DOM
 * This function applies dark mode by adding a class to the Shadow DOM host
 * and injecting CSS variables for theme colors
 *
 * @param shadowRoot The Shadow DOM root to apply dark mode to
 * @returns void
 */
export const applyDarkMode = (shadowRoot: ShadowRoot): void => {
  if (!shadowRoot) {
    logMessage('[applyDarkMode] Shadow root is not available');
    return;
  }

  // Add the dark mode class to the host element
  if (shadowRoot.host) {
    shadowRoot.host.classList.remove('light');
    shadowRoot.host.classList.add('dark');
  }

  // Apply theme via CSS variables
  const styleElement = shadowRoot.querySelector('#theme-variables') as HTMLStyleElement;
  if (styleElement) {
    styleElement.textContent = generateDarkThemeVariables();
  } else {
    const newStyleElement = document.createElement('style');
    newStyleElement.id = 'theme-variables';
    newStyleElement.textContent = generateDarkThemeVariables();
    shadowRoot.appendChild(newStyleElement);
  }

  logMessage('[applyDarkMode] Dark mode applied to Shadow DOM');
};

/**
 * Apply light mode styling to the Shadow DOM
 * This function applies light mode by adding a class to the Shadow DOM host
 * and injecting CSS variables for theme colors
 *
 * @param shadowRoot The Shadow DOM root to apply light mode to
 * @returns void
 */
export const applyLightMode = (shadowRoot: ShadowRoot): void => {
  if (!shadowRoot) {
    logMessage('[applyLightMode] Shadow root is not available');
    return;
  }

  // Add the light mode class to the host element
  if (shadowRoot.host) {
    shadowRoot.host.classList.remove('dark');
    shadowRoot.host.classList.add('light');
  }

  // Apply theme via CSS variables
  const styleElement = shadowRoot.querySelector('#theme-variables') as HTMLStyleElement;
  if (styleElement) {
    styleElement.textContent = generateLightThemeVariables();
  } else {
    const newStyleElement = document.createElement('style');
    newStyleElement.id = 'theme-variables';
    newStyleElement.textContent = generateLightThemeVariables();
    shadowRoot.appendChild(newStyleElement);
  }

  logMessage('[applyLightMode] Light mode applied to Shadow DOM');
};

/**
 * Generate CSS variables for dark theme
 * @returns CSS string with dark theme variables
 */
function generateDarkThemeVariables(): string {
  return `
    :host {
      color-scheme: light;
      --bg-primary: #FFF0C5;
      --bg-secondary: #FFF8E6;
      --bg-tertiary: #F2DEAA;
      --text-primary: #172B2D;
      --text-secondary: #546D6E;
      --text-tertiary: #637877;
      --border-primary: #D6BE85;
      --border-secondary: #DFCA96;
      --hover-bg: #EED79B;
      --hover-bg-light: #FFFDF5;
      --shadow-color: rgba(23, 43, 45, 0.12);
    }

    :host(.dark) :where(textarea, input[type="text"]) {
      background-color: #FFF8E6;
      color: #172B2D;
      border-color: #DFCA96;
    }

    :host(.dark) :where(.input-area) {
      background-color: #FFF8E6;
      border-color: #DFCA96;
    }
  `;
}

/**
 * Generate CSS variables for light theme
 * @returns CSS string with light theme variables
 */
function generateLightThemeVariables(): string {
  return `
    :host {
      color-scheme: light;
      --bg-primary: #FFF0C5;
      --bg-secondary: #FFF8E6;
      --bg-tertiary: #F2DEAA;
      --text-primary: #172B2D;
      --text-secondary: #546D6E;
      --text-tertiary: #637877;
      --border-primary: #D6BE85;
      --border-secondary: #DFCA96;
      --hover-bg: #EED79B;
      --shadow-color: rgba(23, 43, 45, 0.1);
    }

    :host(.light) :where(textarea, input[type="text"]) {
      background-color: #FFF8E6;
      color: #172B2D;
      border-color: #DFCA96;
    }

    :host(.light) :where(.input-area) {
      background-color: #FFF8E6;
      border-color: #DFCA96;
    }
  `;
}

/**
 * Debug Shadow DOM styling issues
 * This is a helper function for development to diagnose styling problems
 *
 * @param shadowRoot The Shadow DOM root to debug
 */
export const debugShadowDomStyling = (shadowRoot: ShadowRoot): void => {
  try {
    if (!shadowRoot) {
      logger.error('Cannot debug: Shadow DOM not available');
      return;
    }

    // Log all style elements in the Shadow DOM
    const styles = shadowRoot.querySelectorAll('style');
    logger.debug(`Found ${styles.length} style elements in Shadow DOM`);

    styles.forEach((style, index) => {
      logger.debug(`Style #${index + 1}:`, style.textContent);
    });

    // Log computed styles for key elements
    const sidebarContainer = shadowRoot.querySelector('#sidebar-container');
    if (sidebarContainer) {
      logger.debug('[Debug] Sidebar container computed styles:', window.getComputedStyle(sidebarContainer));
    }

    // Check dark mode
    const host = shadowRoot.host;
    logger.debug('[Debug] Shadow host classes:', host.className);
    logger.debug('[Debug] Is dark mode active in host?', host.classList.contains('dark'));

    logMessage('[Debug] Shadow DOM styling debug complete - check console for details');
  } catch (error) {
    logger.error('Error debugging Shadow DOM styles:', error);
  }
};

/**
 * New function to add to shadowDom.ts
 * @param shadowRoot The Shadow DOM root to inject styles into
 * @returns Promise that resolves when the CSS is injected or rejects with an error
 */
export const injectTailwindToShadowDom = async (shadowRoot: ShadowRoot): Promise<void> => {
  if (!shadowRoot) {
    throw new Error('Shadow root is not available for style injection');
  }

  try {
    // 1. Fetch the compiled Tailwind CSS
    const cssUrl = chrome.runtime.getURL('content/index.css');
    logMessage(`Fetching Tailwind CSS from: ${cssUrl}`);

    const response = await fetch(cssUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch CSS: ${response.statusText}`);
    }

    const cssText = await response.text();

    // 2. Try Constructable Stylesheets API first (Chrome/modern browsers)
    try {
      const sheet = new CSSStyleSheet();
      await sheet.replace(cssText);
      shadowRoot.adoptedStyleSheets = [sheet];
      logMessage('Successfully injected Tailwind CSS using Constructable Stylesheets');
    } catch (constructableError) {
      // 3. Fallback to style element for Firefox and older browsers
      logMessage(`Constructable Stylesheets not supported, falling back to style element: ${constructableError instanceof Error ? constructableError.message : String(constructableError)}`);
      
      const styleElement = document.createElement('style');
      styleElement.textContent = cssText;
      shadowRoot.appendChild(styleElement);
      logMessage('Successfully injected Tailwind CSS using style element fallback');
    }

    // 4. Add essential Shadow DOM reset styles
    const resetStyles = document.createElement('style');
    resetStyles.textContent = `
      :host {
        display: block;
      }
      *, :host {
        box-sizing: border-box;
      }
    `;
    shadowRoot.appendChild(resetStyles);

    logMessage('Tailwind CSS injection completed with browser compatibility handling');
  } catch (error) {
    logMessage(`Error injecting Tailwind CSS: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
};
