<div align="center">
  <img src="chrome-extension/public/icon-128.png" alt="ArtCraft Studio Logo" width="88" height="88" />
  <h1>ArtCraft Studio — MCP Bridge</h1>
  <p>
    <strong>Warm Compact Studio Edition (v2.8.0)</strong><br />
    Bring local Model Context Protocol (MCP) tools, <strong>1-Click Split View</strong>, <strong>Standalone Live Draw</strong>, and <strong>Live Visual Previews</strong> directly into Gemini Web, ChatGPT, Claude, Perplexity, Grok, and 10+ AI chats.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Version-2.8.0-FF8C52?style=for-the-badge" alt="Version 2.8.0" />
    <img src="https://img.shields.io/badge/Manifest-V3-359FA0?style=for-the-badge" alt="Manifest V3" />
    <img src="https://img.shields.io/badge/UI-Warm%20Compact%20Studio-F2DEAA?style=for-the-badge&labelColor=172B2D" alt="Warm Compact Studio" />
    <img src="https://img.shields.io/badge/License-MIT-287C7D?style=for-the-badge" alt="MIT License" />
    <a href="https://github.com/srbhptl39/MCP-SuperAssistant">
      <img src="https://img.shields.io/badge/Forked%20From-MCP--SuperAssistant-172B2D?style=for-the-badge&logo=github" alt="Forked from MCP-SuperAssistant" />
    </a>
  </p>

  <p>
    <a href="#-screenshots">Screenshots</a> •
    <a href="#-why-this-fork">Why This Fork</a> •
    <a href="#-standalone-quick-start-no-exe-required">Standalone Setup</a> •
    <a href="#-split-view--live-draw">Split View &amp; Live Draw</a> •
    <a href="#-supported-ai-platforms">Supported Sites</a> •
    <a href="#-attribution--license">Attribution</a>
  </p>
</div>

---

> **Fork Notice:** This repository is a customized fork of [**srbhptl39/MCP-SuperAssistant**](https://github.com/srbhptl39/MCP-SuperAssistant) (MIT License). It preserves full universal MCP client compatibility while introducing a custom **Warm Compact Studio** design system, **1-Click Chrome Split View**, a **Built-in Standalone Live Draw Engine**, **Universal Visual MCP Previews**, and **Gemini Web 2026 automation fixes**.
>
> You **do not** need the ArtCraft AI Hub desktop app (`.exe`) to use this extension — all core MCP, Split View, Live Draw, and Visual Preview features run standalone using any standard Node.js MCP proxy.

---

## 📸 Screenshots

<table>
  <tr>
    <td width="44%" align="center" valign="top">
      <strong>Warm Compact Studio Sidebar</strong><br />
      <sub>Live Status • 1-Click Split View • Live Draw Speed Controls • Deep Ink Canvas Preview • Grouped Tool Search</sub>
      <br /><br />
      <img src="assets/screenshots/sidebar-studio.png" alt="ArtCraft Studio Sidebar with Split View, Live Draw, and Canvas Preview" width="320" />
    </td>
    <td width="56%" align="center" valign="top">
      <strong>Inline Composer Popover &amp; Console</strong><br />
      <sub>Auto Insert / Auto Submit / Auto Execute Toggles • Browser Tab Picker • Deep Ink Instructions Viewer</sub>
      <br /><br />
      <img src="assets/screenshots/popover-instructions.png" alt="ArtCraft Studio Inline Popover with Warm Rail and Deep Ink Instructions" width="520" />
    </td>
  </tr>
</table>

---

## ✨ Why This Fork?

| Capability | Upstream `MCP-SuperAssistant` | `ArtCraft Studio — MCP Bridge` (`v2.8.0`) |
| :--- | :--- | :--- |
| **Visual System** | Default Tailwind light/dark slate UI | Custom **Warm Compact Studio** (`#FFF0C5` / `#FFF8E6` / `#FF8C52` / `#359FA0` / `#172B2D`) consistent across light &amp; dark AI host sites |
| **Window Split View** | Not available | **Built-in `chrome.windows` Split Manager**: `42% Left` Studio, `50/50 Dual` Tab Split, &amp; `Restore` |
| **Live Draw Engine** | Single-shot tool execution | **Built-in Progressive Batch Engine** (`0ms` Instant / `50ms` Live / `110ms` Cinematic + `Auto Zoom Fit`) |
| **Visual Canvas Preview** | Text-only tool results | **Universal Visual Capture** automatically renders screenshots/images from FigCraft, Playwright, or any image-returning MCP tool into the sidebar |
| **Gemini Web 2026 Fixes** | Standard submission | Quill-safe `execCommand` insertion, Periodic Table misclick prevention, residual `&lt;function_result&gt;` cleanup, &amp; **6-Turn Auto-Pilot Loop Guard** |
| **FigCraft Fast-Track** | Generic schema discovery | Optional **Pre-baked FigCraft Compact Schema &amp; Anti-Slop Rules** (auto-activates only when `figcraft` tools are present) |

---

## 🚀 Standalone Quick Start (No `.exe` Required)

You can run **ArtCraft Studio — MCP Bridge** completely standalone on **Windows, macOS, or Linux** with any standard MCP server (Playwright, Filesystem, GitHub, Brave Search, Memory, Notion, Postgres, FigCraft, etc.).

### Prerequisites

- **Node.js `>= 22.12.0`**
- **`pnpm`** (`npm install -g pnpm`)
- A Chromium-based browser (**Chrome**, **Edge**, **Brave**, or **Arc**)

### Step 1 — Clone &amp; Build the Extension

```bash
git clone https://github.com/Gimm17/ArtCraft-Studio-MCP.git
cd ArtCraft-Studio-MCP
pnpm install
```

Copy the example environment file (or create `.env`) and ensure production bundling is enabled:

```bash
cp .example.env .env
```

Make sure `.env` contains:

```env
CLI_CEB_DEV=false
CLI_CEB_FIREFOX=false
```

Build the production extension into `dist/`:

```bash
pnpm base-build
```

> **Windows Note:** Always run `pnpm base-build` directly instead of `pnpm build` (the bash helper script in `bash-scripts/` is for POSIX shells).

### Step 2 — Load Unpacked in Chrome

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the generated **`dist/`** folder inside `ArtCraft-Studio-MCP`.
4. Open [Gemini](https://gemini.google.com/) (or any supported AI chat site) and refresh (`F5`).

### Step 3 — Start a Local MCP Proxy (Standalone)

Because browser extensions cannot spawn local stdio processes directly, start the lightweight local MCP SSE proxy (`@srbhptl39/mcp-superassistant-proxy`) in any terminal:

1. Create a `mcp-config.json` file with any MCP servers you want to use:

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@playwright/mcp@latest"]
    }
  }
}
```

2. Launch the SSE bridge on port `3006`:

```bash
npx -y @srbhptl39/mcp-superassistant-proxy@latest --config ./mcp-config.json --outputTransport sse --port 3006
```

3. In the **ArtCraft Studio** sidebar:
   - Keep **Connection Type** set to `Server-Sent Events (SSE)`.
   - Keep **Bridge Server URI** set to `http://localhost:3006/sse`.
   - Click the **Reconnect (`⟳`)** button — status will switch to **`Connected · N tools`**.

---

## 🧩 Split View &amp; Live Draw

Both flagship studio tools work **out-of-the-box in Standalone Mode** and automatically upgrade to **Bridge Mode (`:3007`)** if an ArtCraft companion proxy is detected:

### 1-Click Split View
- **Header Toggle (`◫`)**: Quickly snaps Chrome to **`42% Left`** so your AI chat sits cleanly alongside an editor, design canvas, or docs — click again to **`Restore`** previous window bounds.
- **Studio Control Strip**:
  - `42% Left` — Studio layout (42% Chrome width, left-docked).
  - `50/50 Dual` — Splits Chrome into two equal `50/50` side-by-side windows (automatically moving a second open tab to the right window, or opening a right-side companion window).
  - `Restore` — Restores your original window size &amp; position.

### Standalone Live Draw &amp; Universal Visual Preview
- **Speed Presets (`0ms` / `50ms` / `110ms`)**: Controls progressive step-by-step execution cadence for multi-step `batch` commands.
- **`Zoom`**: Enables automatic `view.zoomFit` framing on visual canvas creations.
- **`Preview`**: Enables automatic screenshot capture during/after visual MCP calls and displays returned images (base64 PNG/image MCP responses) directly inside the **Deep Ink `#172B2D`** preview viewport. Click the preview image to expand/collapse (`175px` ↔ `340px`).
- **Auto-Pilot Loop Guard (`6 turns`)**: Prevents runaway infinite tool loops during `Auto Submit` + `Auto Execute` sessions, with a 1-click **`Reset`** counter.

---

## 🌐 Supported AI Platforms

- [Google Gemini](https://gemini.google.com/) *(Optimized: Auto-Submit, Quill-safe insertion, Anti-Misclick)*
- [ChatGPT](https://chatgpt.com/)
- [Claude](https://claude.ai/)
- [Google AI Studio](https://aistudio.google.com/)
- [Perplexity](https://www.perplexity.ai/)
- [Grok](https://grok.com/) &amp; [Grok on X](https://x.com/i/grok)
- [OpenRouter Chat](https://openrouter.ai/)
- [DeepSeek](https://chat.deepseek.com/)
- [Mistral AI](https://chat.mistral.ai/)
- [GitHub Copilot](https://github.com/copilot)
- [Kimi](https://kimi.com/)
- [Qwen Chat](https://chat.qwen.ai/)
- [T3 Chat](https://t3.chat/) &amp; [Z Chat](https://chat.z.ai/)

---

## 🎨 Warm Compact Studio Palette

| Token | Hex | Role |
| :--- | :--- | :--- |
| **Warm Canvas** | `#FFF0C5` | Sidebar &amp; popover primary canvas |
| **Card Surface** | `#FFF8E6` | Cards, inputs, control chips |
| **Header / Rail** | `#F2DEAA` / `#F5E2B2` | Top bar, tab bar, minimized rail |
| **Coral Primary CTA** | `#FF8C52` | Primary actions, active draw speed, `AC` emblem |
| **Teal Active** | `#359FA0` | Active toggles, split active pills, live indicators |
| **Deep Ink Console** | `#172B2D` | Code/instructions viewer &amp; live canvas viewport |

---

## 🛠️ Troubleshooting

- **`pnpm build` fails with a bash error on Windows:** Use `pnpm base-build` with `CLI_CEB_DEV=false` inside `.env`.
- **Sidebar shows `Disconnected`:** Ensure your local MCP proxy (`--port 3006`) is running and reachable at `http://localhost:3006/sse`, then click **Reconnect**.
- **After rebuilding, changes don't appear in Chrome:** Click **Reload (`⟳`)** on the extension card at `chrome://extensions`, then refresh (`F5`) your open AI chat tab.

---

## 📄 Attribution &amp; License

- **License:** [MIT License](LICENSE)
- **Upstream Project:** Forked from [**srbhptl39/MCP-SuperAssistant**](https://github.com/srbhptl39/MCP-SuperAssistant) by `@srbhptl39`.
- **Rebrand &amp; Studio Enhancements:** Built by [**Gimm17**](https://github.com/Gimm17) for the **ArtCraft Studio** workflow.
