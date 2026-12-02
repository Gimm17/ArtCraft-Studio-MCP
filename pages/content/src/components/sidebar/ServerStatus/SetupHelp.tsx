import { useState } from 'react';
import { telemetry } from '../../../utils/telemetry';

const TRANSPORT_FLAG: Record<string, string> = { sse: 'sse', 'streamable-http': 'streamableHttp', websocket: 'ws' };

const CONFIG = `{
  "mcpServers": {
    "desktop-commander": {
      "command": "npx",
      "args": ["-y", "@wonderwhy-er/desktop-commander"]
    }
  }
}`;

/** The proxy command for the transport and port the extension is set to use. */
export function proxyCommand(connectionType: string, serverUri: string): string {
  let port = '';
  try {
    const p = new URL(serverUri).port;
    if (p && p !== '3006') port = ` --port ${p}`;
  } catch {
    /* keep the default port */
  }
  const flag = TRANSPORT_FLAG[connectionType] ?? 'sse';
  return `npx -y @srbhptl39/mcp-superassistant-proxy@latest --config ./config.json --outputTransport ${flag}${port}`;
}

const Step = ({ n, title, code, onCopy }: { n: number; title: string; code?: string; onCopy?: () => void }) => {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!code) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      onCopy?.();
    });
  };
  return (
    <li className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span>
          <span className="font-medium">{n}.</span> {title}
        </span>
        {code && (
          <button
            type="button"
            onClick={copy}
            className="shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5]">
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
      {code && (
        <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all rounded bg-[#172B2D] border border-[#2C4C4F] p-2 text-[10px] font-mono text-[#8AD6D1]">
          {code}
        </pre>
      )}
    </li>
  );
};

/** Shown while no MCP proxy is reachable: the three steps to start one, with copy buttons. */
const SetupHelp = ({ connectionType, serverUri }: { connectionType: string; serverUri: string }) => {
  const [open, setOpen] = useState(true);
  const copied = () => telemetry('setup_copy');
  return (
    <div className="mx-2.5 mb-2 rounded-lg border border-[#D6BE85] bg-[#FDF3D6] p-2.5 text-xs text-[#172B2D]">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center justify-between font-semibold text-[#172B2D]">
        <span>Connect ArtCraft Studio Bridge</span>
        <span className="text-[#546D6E] font-bold">{open ? '–' : '+'}</span>
      </button>
      {open && (
        <ol className="mt-2 space-y-2">
          <li className="text-[#3D5557]">
            Turn on <strong>Web Bridge</strong> inside <strong>ArtCraft AI Hub</strong> (port 3006), or start a local SSE bridge with Node.js:
          </li>
          <Step n={1} title="Save your MCP servers as config.json (example):" code={CONFIG} onCopy={copied} />
          <Step
            n={2}
            title="Or start manually via terminal:"
            code={proxyCommand(connectionType, serverUri)}
            onCopy={copied}
          />
          <Step n={3} title="Leave ArtCraft AI Hub running, then click Reconnect above." />
          <li className="text-[11px] text-[#546D6E]">
            Tip: You can select any ArtCraft suite target (FigCraft, GridCraft, LightCraft, DesignCraft, WordCraft) directly from ArtCraft AI Hub.
          </li>
        </ol>
      )}
    </div>
  );
};

export default SetupHelp;
