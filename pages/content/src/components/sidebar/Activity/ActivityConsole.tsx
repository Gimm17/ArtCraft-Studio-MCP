import type React from 'react';
import { useEffect, useState, useCallback } from 'react';
import { cn } from '@src/lib/utils';

interface TelemetryEntry {
  id: string;
  timestamp: number;
  toolName: string;
  args: Record<string, any>;
  status: 'ok' | 'error';
  durationMs: number;
  resultBytes: number;
  preview: string;
  error?: string;
}

const formatTime = (ts: number): string => {
  try {
    return new Date(ts).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '--:--:--';
  }
};

const formatBytes = (n: number): string => {
  if (!n) return '0 B';
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(1)} KB`;
};

const ActivityConsole: React.FC = () => {
  const [entries, setEntries] = useState<TelemetryEntry[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rerunningId, setRerunningId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchTelemetry = useCallback(() => {
    try {
      chrome.runtime.sendMessage({ type: 'artcraft:get-telemetry' }, (resp: any) => {
        if (chrome.runtime.lastError) return;
        if (resp?.success && Array.isArray(resp.entries)) {
          setEntries(resp.entries as TelemetryEntry[]);
        }
      });
    } catch {
      // Ignore invalidated context during reload
    }
  }, []);

  useEffect(() => {
    fetchTelemetry();
    const timer = window.setInterval(fetchTelemetry, 1500);
    return () => window.clearInterval(timer);
  }, [fetchTelemetry]);

  const handleClear = () => {
    try {
      chrome.runtime.sendMessage({ type: 'artcraft:clear-telemetry' }, () => {
        if (!chrome.runtime.lastError) setEntries([]);
      });
    } catch {
      setEntries([]);
    }
  };

  const handleCopyJson = async (entry: TelemetryEntry) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(entry, null, 2));
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleRerun = (entry: TelemetryEntry) => {
    setRerunningId(entry.id);
    try {
      chrome.runtime.sendMessage(
        { type: 'artcraft:rerun-tool', payload: { toolName: entry.toolName, args: entry.args || {} } },
        (resp: any) => {
          setRerunningId(null);
          if (chrome.runtime.lastError) return;
          if (resp?.success && Array.isArray(resp.entries)) {
            setEntries(resp.entries as TelemetryEntry[]);
          } else {
            fetchTelemetry();
          }
        },
      );
    } catch {
      setRerunningId(null);
    }
  };

  return (
    <div className="space-y-2 pt-0.5 text-xs">
      {/* Header strip */}
      <div className="flex items-center justify-between rounded-lg border border-[#D6BE85] bg-[#F3DFAD] px-2.5 py-1.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#359FA0]" />
          <span className="font-bold text-[#172B2D]">Live MCP Activity</span>
          <span className="rounded-full border border-[#B6DFDC] bg-[#E2F4F2] px-1.5 py-0.5 text-[10px] font-bold text-[#287C7D] tabular-nums">
            {entries.length}
          </span>
        </div>
        <button
          type="button"
          onClick={handleClear}
          disabled={entries.length === 0}
          className="rounded border border-[#DFCA96] bg-[#FFFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#172B2D] hover:bg-[#FDF3D6] disabled:opacity-50">
          Clear
        </button>
      </div>

      {/* Deep Ink Terminal List */}
      <div className="rounded-lg border border-[#2C4C4F] bg-[#172B2D] p-2 text-[#D2E5E6] min-h-[220px] max-h-[420px] overflow-y-auto space-y-1.5">
        {entries.length === 0 ? (
          <div className="py-10 text-center font-mono text-[11px] text-[#8AD6D1]/80">
            Waiting for MCP tool calls… Execute any tool to inspect latency, payload, and responses here.
          </div>
        ) : (
          entries.map(entry => {
            const expanded = expandedId === entry.id;
            const isOk = entry.status === 'ok';
            return (
              <div
                key={entry.id}
                className="rounded border border-[#2C4C4F] bg-[#1F373A] overflow-hidden">
                <div
                  onClick={() => setExpandedId(expanded ? null : entry.id)}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 cursor-pointer hover:bg-[#244145] transition-colors">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] text-[#869998] tabular-nums shrink-0">
                      [{formatTime(entry.timestamp)}]
                    </span>
                    <span
                      className={cn(
                        'px-1 py-0.5 rounded text-[9px] font-bold uppercase shrink-0',
                        isOk ? 'bg-[#359FA0]/25 text-[#8AD6D1]' : 'bg-[#C94A38]/30 text-[#E07A68]',
                      )}>
                      {isOk ? 'OK' : 'ERR'}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#FFFDF5] truncate" title={entry.toolName}>
                      {entry.toolName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] text-[#8AD6D1] tabular-nums">
                    <span>{entry.durationMs}ms</span>
                    <span className="text-[#869998]">· {formatBytes(entry.resultBytes)}</span>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-[#2C4C4F] bg-[#122224] p-2 space-y-2">
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-[#8AD6D1] mb-1">Arguments</div>
                      <pre className="font-mono text-[10px] text-[#D2E5E6] whitespace-pre-wrap break-all max-h-24 overflow-y-auto bg-[#172B2D] p-1.5 rounded border border-[#2C4C4F]">
                        {JSON.stringify(entry.args || {}, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-[#8AD6D1] mb-1">
                        {entry.error ? 'Error' : 'Response Preview'}
                      </div>
                      <pre
                        className={cn(
                          'font-mono text-[10px] whitespace-pre-wrap break-all max-h-24 overflow-y-auto bg-[#172B2D] p-1.5 rounded border border-[#2C4C4F]',
                          entry.error ? 'text-[#E07A68]' : 'text-[#D2E5E6]',
                        )}>
                        {entry.error || entry.preview || '(empty response)'}
                      </pre>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyJson(entry)}
                        className="rounded border border-[#2C4C4F] bg-[#1F373A] px-2 py-0.5 text-[10px] font-semibold text-[#D2E5E6] hover:bg-[#2C4C4F]">
                        {copiedId === entry.id ? 'Copied ✓' : 'Copy JSON'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRerun(entry)}
                        disabled={rerunningId === entry.id}
                        className="rounded bg-[#FF8C52] hover:bg-[#F0783D] px-2.5 py-0.5 text-[10px] font-bold text-[#FFFDF5] disabled:opacity-50">
                        {rerunningId === entry.id ? 'Running...' : 'Re-run'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ActivityConsole;
