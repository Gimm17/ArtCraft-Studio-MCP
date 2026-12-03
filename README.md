<div align="center">
  <img src="chrome-extension/public/icon-128.png" alt="ArtCraft Studio Logo" width="88" height="88" />
  <h1>ArtCraft Studio — MCP Bridge</h1>
  <p>
    <strong>Warm Compact Studio Edition (v2.9.1)</strong><br />
    Bring local Model Context Protocol (MCP) tools — including all <strong>19 ArtCraft Suite apps</strong> — plus <strong>1-Click Split View</strong>, <strong>Standalone Live Draw</strong>, <strong>Safety Guard</strong>, <strong>Workspace Presets</strong>, and a <strong>Live Activity Console</strong> directly into Gemini Web, ChatGPT, Claude, Perplexity, Grok, and 10+ AI chats.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Version-2.9.1-FF8C52?style=for-the-badge" alt="Version 2.9.1" />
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
    <a href="#-standalone-vs-paired-mode-with-artcraft-ai-hub">Standalone vs. Paired</a> •
    <a href="#-standalone-quick-start-no-exe-required">Quick Start</a> •
    <a href="#-studio-capabilities">Studio Capabilities</a> •
    <a href="#-supported-ai-platforms">Supported Sites</a> •
    <a href="#-attribution--license">Attribution</a>
  </p>
</div>

---

> **Fork Notice:** This repository is a customized fork of [**srbhptl39/MCP-SuperAssistant**](https://github.com/srbhptl39/MCP-SuperAssistant) (MIT License). It preserves full universal MCP client compatibility while introducing a **Warm Compact Studio** design system, **Safety Guard**, **Workspace Presets**, **Multi-Server Profile Switcher**, **Live MCP Activity Console**, **Quick Prompt Chips**, **1-Click Chrome Split View**, a **Built-in Standalone Live Draw Engine**, and **Auto-Release CI**.
>
> You **do not** need any desktop `.exe` to use this extension — every core feature runs 100% standalone on **Windows, macOS, and Linux**. When you **pair it** with [**ArtCraft AI Hub**](https://github.com/Gimm17/ArtCraft-AI-Hub) on Windows, both tools lock together for 1-click ArtCraft Suite launching, `:3007` progressive Live Draw streaming, and desktop-plus-browser Split Studio orchestration.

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

| Capability | Upstream `MCP-SuperAssistant` | `ArtCraft Studio — MCP Bridge` (`v2.9.1`) |
| :--- | :--- | :--- |
| **Visual System** | Default Tailwind light/dark slate UI | Custom **Warm Compact Studio** (`#FFF0C5` / `#FFF8E6` / `#FF8C52` / `#359FA0` / `#172B2D`) consistent across light &amp; dark AI host sites |
| **Safety Guard** | All tools run blindly when `Auto Execute` is on | **Per-Tool `Auto` vs `Ask` Locks** — auto-runs read/inspect calls while pausing destructive calls (`delete`, `shell`, `write_file`, or locked tools) for 1-click confirmation |
| **Workspace Presets** | Manual checkbox toggling every session | **1-Click Toolset Profiles** (`All`, `ArtCraft`, `Web QA`, `Dev`, + custom saved presets) covering all 19 ArtCraft Suite apps |
| **Multi-Server Switcher** | Edit URL manually inside settings | **1-Click Bridge Dropdown** (`Local :3006`, Staging, Custom SSE/WS/HTTP profiles) inside the top status card |
| **Live Activity Console** | Console logs hidden in DevTools | **Deep Ink `#172B2D` Activity Tab** with live latency (`ms`), payload byte size, JSON args/response inspector, `Copy JSON`, &amp; 1-click `Re-run` |
| **Quick Prompt Chips** | Manual typing every time | **Editable 1-Click Prompt Chips** inside both the Sidebar and Gemini inline popover |
| **Antigravity Skills Hub** | Not supported | **Built-in Skills Hub** (search, category filters, toggle auto-inject, 1-click `+ Chat` / file attach, `.md`/`.json` import, &amp; `pnpm sync-skills`) |
| **Window Split View** | Not available | **Built-in `chrome.windows` Split Manager**: `42% Left` Studio, `50/50 Dual` Tab Split, &amp; `Restore` |
| **Live Draw &amp; Visual Preview** | Text-only tool results | **Progressive `batch`/`command_batch` Engine** (`0ms` / `50ms` / `110ms` + `Auto Zoom Fit`) &amp; **Universal Visual Capture** (`screenshot`, `render_preview`, `render_page`, `render_photo`) for all ArtCraft &amp; Playwright MCPs |
| **Gemini Web 2026 Fixes** | Standard submission | Quill-safe `execCommand` insertion, Periodic Table misclick prevention, residual `&lt;function_result&gt;` cleanup, &amp; **6-Turn Auto-Pilot Loop Guard** |
| **Auto-Release `.zip`** | Build from source required | **GitHub Actions CI** automatically attaches ready-to-load `ArtCraft-Studio-MCP-v*.zip` builds to [**Releases**](../../releases) |

---

## ⚡ Standalone vs. Paired Mode with ArtCraft AI Hub

| Setup | Best For | Capabilities |
| :--- | :--- | :--- |
| **Standalone Mode** *(Extension Only)* | Cross-platform usage (**Windows / macOS / Linux**) with any MCP server (Filesystem, Playwright, GitHub, Figma, ArtCraft CLI, etc.) | Warm Compact Studio UI, **Safety Guard** (`Auto`/`Ask`), **Workspace Presets**, **Multi-Server Switcher**, **Live Activity Console**, **Quick Prompts**, **Skills Hub** (`+ Import .md` & `pnpm sync-skills`), **1-Click Chrome Split View**, and built-in **Standalone Live Draw** + visual capture. |
| **Paired Mode** *(Extension + [**ArtCraft AI Hub**](https://github.com/Gimm17/ArtCraft-AI-Hub))* | Power-user **Windows** workflow across all **ArtCraft Suite** apps + AI CLIs | Everything in Standalone **plus**: 1-click `:3006` Web Bridge launcher & app profile switcher (`FigCraft`, `WordCraft`, `DeckCraft`, `DesignCraft`, `LightCraft`, `PhotoCraft`, `All Craft Suite`), real-time `:3007` progressive Live Draw + `Auto ZoomFit` + instant `No project open` sync, live port/PID/document telemetry, multi-client config sync (**Antigravity**, **Claude Code**, **Codex**, **Claude Desktop**), and `42% Chrome / 58% Desktop App` Split Studio windowing. |

> Install the companion desktop control center from [**Gimm17/ArtCraft-AI-Hub/releases**](https://github.com/Gimm17/ArtCraft-AI-Hub/releases) (`Setup .exe`, `Portable .exe`, or `Portable .zip`) whenever you want the full paired experience.

---

## 🚀 Standalone Quick Start (No `.exe` Required)

### Option A — Download Pre-Built `.zip` *(Fastest — Zero Build Setup)*

1. Download the latest **`ArtCraft-Studio-MCP-v*.zip`** from the [**Releases**](../../releases) page and extract it to a folder.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
3. Jump straight to [**Step 3 — Start a Local MCP Proxy**](#step-3--start-a-local-mcp-proxy-standalone).

### Option B — Build From Source

**Prerequisites:** Node.js `>= 22.12.0`, `pnpm` (`npm install -g pnpm`), and Chrome / Edge / Brave.

```bash
git clone https://github.com/Gimm17/ArtCraft-Studio-MCP.git
cd ArtCraft-Studio-MCP
pnpm install
```

Create `.env` from `.example.env` with production bundling enabled:

```env
CLI_CEB_DEV=false
CLI_CEB_FIREFOX=false
```

Build the bundle into `dist/` (and optionally sync local `~/.gemini/config/skills` + `~/.agents/skills` first):

```bash
pnpm sync-skills   # optional: bundles your local SKILL.md library locally (gitignored)
pnpm base-build
```

> **Windows Note:** Always run `pnpm base-build` directly instead of `pnpm build` (the bash helper script in `bash-scripts/` is for POSIX shells).

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, select `dist/`, and refresh (`F5`) your open Gemini Web / AI chat tab.

### Step 3 — Start a Local MCP Proxy (Standalone)

Because Chrome extensions cannot spawn local stdio binaries directly, launch `@srbhptl39/mcp-superassistant-proxy` with any MCP config:

1. Create `mcp-config.json`:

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

2. Run the local SSE bridge on port `3006`:

```bash
npx -y @srbhptl39/mcp-superassistant-proxy@latest --config ./mcp-config.json --outputTransport sse --port 3006
```

3. Select **`Local Bridge :3006 (SSE)`** from the **Bridge** switcher dropdown in the sidebar (or click **Reconnect `⟳`**) — status switches to **`Connected · N tools`**.

---

## 🧩 Studio Capabilities

### 1. Safety Guard (`Auto` vs `Ask`)
- Enable or disable globally under **Settings → Safety Guard → Confirm Destructive Tools** (enabled by default).
- Each tool row displays an interactive **`Auto`** (Teal) or **`Ask`** (Coral) badge — click any badge to lock/unlock that tool.
- Even with **`Auto Execute`** active, protected/destructive calls pause cleanly and show a **Safety Guard** confirmation banner before executing when you click **Run**.

### 2. Workspace Presets &amp; Multi-Server Switcher
- **Presets (`All`, `ArtCraft`, `Web QA`, `Dev` + Custom):** Narrow active tools with 1 click to save context tokens and keep AI tool selection focused — the **`ArtCraft`** preset automatically detects all **19 ArtCraft Suite apps** (`FigCraft`, `DesignCraft`, `DeckCraft`, `WordCraft`, `LightCraft`, `GridCraft`, `Craft Anything`, `AniCraft`, `CADCraft`, `EffectCraft`, `FilmCraft`, `MailCraft`, `MaterialCraft`, `PdfCraft`, `PhotoCraft`, `SolidCraft`, `SoundCraft`, `TextureCraft`, `VectorCraft`). Click **`+ Save`** to snapshot any custom subset.
- **Multi-Server Switcher:** Switch between `Local Bridge :3006` and custom SSE / WebSocket / Streamable HTTP endpoints in 1 click directly from the top `ServerStatus` card.

### 3. Live Activity Telemetry Console (`Activity` Tab)
- Tracks up to the 50 most recent tool executions with timestamp, `OK`/`ERR` badge, latency (`ms`), and response byte size.
- Expand any log row to inspect JSON arguments + truncated response preview, **`Copy JSON`**, or **`Re-run`** the exact tool call cleanly.

### 4. Quick Prompt Chips, 1-Click Split View &amp; Live Draw
- **Quick Prompts:** Insert reusable prompt templates into your active chat box from either **Instructions → Quick Prompts** or the **Quick** bar inside the composer popover.
- **1-Click Split View:** Click the top-right split icon or use the Studio strip (`42% Left`, `50/50 Dual`, `Restore`).
- **Live Draw &amp; Visual Preview:** Choose `0ms` / `50ms` / `110ms` draw cadence + `Zoom` + `Preview` toggles to render progressive batches and inspect returned screenshots directly inside the Deep Ink `#172B2D` viewport.

---

## 🌐 Supported AI Platforms

- [Google Gemini](https://gemini.google.com/) *(Optimized: Auto-Submit, Quill-safe insertion, Anti-Misclick)*
- [ChatGPT](https://chatgpt.com/) • [Claude](https://claude.ai/) • [Google AI Studio](https://aistudio.google.com/)
- [Perplexity](https://www.perplexity.ai/) • [Grok](https://grok.com/) &amp; [Grok on X](https://x.com/i/grok)
- [OpenRouter Chat](https://openrouter.ai/) • [DeepSeek](https://chat.deepseek.com/) • [Mistral AI](https://chat.mistral.ai/)
- [GitHub Copilot](https://github.com/copilot) • [Kimi](https://kimi.com/) • [Qwen Chat](https://chat.qwen.ai/) • [T3 Chat](https://t3.chat/) • [Z Chat](https://chat.z.ai/)

---

## 🛠️ Troubleshooting

- **`pnpm build` fails on Windows:** Run `pnpm base-build` with `CLI_CEB_DEV=false` in `.env`.
- **Sidebar shows `Disconnected`:** Ensure your local MCP proxy (`--port 3006`) is running, then click **Reconnect**.
- **Updates not showing after rebuild:** Click **Reload (`⟳`)** on `chrome://extensions`, then refresh (`F5`) your open AI chat tab.

---

## 📄 Attribution &amp; License

- **License:** [MIT License](LICENSE)
- **Upstream Project:** Forked from [**srbhptl39/MCP-SuperAssistant**](https://github.com/srbhptl39/MCP-SuperAssistant) by `@srbhptl39`.
- **Rebrand &amp; Studio Enhancements:** Built by [**Gimm17**](https://github.com/Gimm17) for the **ArtCraft Studio** ecosystem.
