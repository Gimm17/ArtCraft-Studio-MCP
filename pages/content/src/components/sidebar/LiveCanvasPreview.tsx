import React, { useEffect, useState, useCallback } from 'react';
import { cn } from '@src/lib/utils';
import { saveAutoPilotConfig } from '@src/utils/studioFeatures';

type SplitMode = 'studio-42' | 'half-50' | 'dual-tab' | 'restore';

interface LiveDrawSettings {
  enabled: boolean;
  delayMs: number;
  autoZoomFit: boolean;
  autoPreview: boolean;
}

interface PreviewState {
  online: boolean;
  mode?: 'bridge' | 'standalone';
  status: 'idle' | 'drawing' | 'offline';
  label: string;
  step: number;
  total: number;
  currentLayer: string;
  delayMs: number;
  previewVersion: number;
  hasPreview: boolean;
  docName?: string;
  pageName?: string;
  layerCount?: number;
  emptyCanvas?: boolean;
  projectOpen?: boolean;
  dataUrl: string | null;
  settings?: LiveDrawSettings;
  splitActive?: boolean;
  splitMode?: SplitMode | null;
  hasVisualTools?: boolean;
}

interface LoopGuardState {
  count: number;
  max: number;
  unlimited?: boolean;
  paused: boolean;
}

const DEFAULT_SETTINGS: LiveDrawSettings = {
  enabled: true,
  delayMs: 50,
  autoZoomFit: true,
  autoPreview: true,
};

const LiveCanvasPreview: React.FC = () => {
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [settings, setSettings] = useState<LiveDrawSettings>(DEFAULT_SETTINGS);
  const [splitMode, setSplitMode] = useState<SplitMode | null>(null);
  const [guard, setGuard] = useState<LoopGuardState>({ count: 0, max: 25, unlimited: false, paused: false });
  const [collapsed, setCollapsed] = useState(false);
  const [expandedImg, setExpandedImg] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPreview = useCallback(() => {
    try {
      chrome.runtime.sendMessage({ type: 'artcraft:get-preview' }, (resp: any) => {
        if (chrome.runtime.lastError) return;
        if (resp?.success && resp.data) {
          const d = resp.data as PreviewState;
          setPreview(d);
          if (d.settings) setSettings(d.settings);
          setSplitMode(d.splitMode ?? null);
          window.dispatchEvent(
            new CustomEvent('artcraft:split-updated', {
              detail: { splitActive: Boolean(d.splitActive), splitMode: d.splitMode ?? null },
            }),
          );
        } else {
          setPreview(prev => (prev ? { ...prev, online: false, status: 'offline' } : null));
        }
      });
    } catch {
      // Ignore invalidated context during reload
    }
  }, []);

  const handleManualRefresh = () => {
    setRefreshing(true);
    try {
      chrome.runtime.sendMessage({ type: 'artcraft:refresh-preview' }, (resp: any) => {
        setRefreshing(false);
        if (chrome.runtime.lastError) return;
        if (resp?.success && resp.data) {
          const d = resp.data as PreviewState;
          setPreview(d);
          if (d.settings) setSettings(d.settings);
        }
      });
    } catch {
      setRefreshing(false);
    }
  };

  const updateSettings = (patch: Partial<LiveDrawSettings>) => {
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    try {
      chrome.runtime.sendMessage({ type: 'artcraft:set-live-draw-settings', payload: patch }, (resp: any) => {
        if (chrome.runtime.lastError) return;
        if (resp?.success && resp.settings) {
          setSettings(resp.settings as LiveDrawSettings);
        }
      });
    } catch {
      // Ignore context errors
    }
  };

  const triggerSplit = (mode: SplitMode) => {
    try {
      chrome.runtime.sendMessage(
        {
          type: 'artcraft:split-window',
          payload: {
            mode,
            screen: {
              availLeft: (window.screen as any).availLeft ?? 0,
              availTop: (window.screen as any).availTop ?? 0,
              availWidth: window.screen.availWidth,
              availHeight: window.screen.availHeight,
            },
          },
        },
        (resp: any) => {
          if (chrome.runtime.lastError) return;
          if (resp?.success) {
            const nextSplit = (resp.splitMode as SplitMode | null) ?? null;
            setSplitMode(nextSplit);
            window.dispatchEvent(
              new CustomEvent('artcraft:split-updated', {
                detail: { splitActive: Boolean(resp.splitActive), splitMode: nextSplit },
              }),
            );
          }
        },
      );
    } catch {
      // Ignore context errors
    }
  };

  const handleResetGuard = (resume = false) => {
    window.dispatchEvent(new CustomEvent('artcraft:reset-loop-guard', { detail: { resume } }));
  };

  const handleSetUnlimitedAndResume = () => {
    saveAutoPilotConfig({ maxTurns: 0 });
    handleResetGuard(true);
  };

  useEffect(() => {
    fetchPreview();
    const pollMs = preview?.status === 'drawing' ? 650 : 1800;
    const timer = window.setInterval(fetchPreview, pollMs);
    return () => window.clearInterval(timer);
  }, [fetchPreview, preview?.status]);

  useEffect(() => {
    const onGuard = (e: Event) => {
      const detail = (e as CustomEvent<LoopGuardState>).detail;
      if (detail) setGuard(detail);
    };
    const onSplitEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ splitMode: SplitMode | null }>).detail;
      if (detail) setSplitMode(detail.splitMode);
    };
    window.addEventListener('artcraft:loop-guard-updated', onGuard);
    window.addEventListener('artcraft:split-updated', onSplitEvent);
    window.dispatchEvent(new CustomEvent('artcraft:query-loop-guard'));
    return () => {
      window.removeEventListener('artcraft:loop-guard-updated', onGuard);
      window.removeEventListener('artcraft:split-updated', onSplitEvent);
    };
  }, []);

  const isDrawing = preview?.status === 'drawing';
  const isOnline = Boolean(preview?.online);
  const isBridge = preview?.mode === 'bridge';
  const isNoProjectOpen = preview?.projectOpen === false || preview?.docName === 'No project open';
  const showViewport = Boolean(preview?.dataUrl || preview?.hasVisualTools || isBridge);

  const statusText = isDrawing
    ? `Drawing ${preview?.step || 0}/${preview?.total || 0}${preview?.currentLayer ? ` · ${preview.currentLayer}` : ''}`
    : isNoProjectOpen
      ? isBridge
        ? 'Studio Bridge · No project open'
        : 'Studio · No project open'
      : isBridge
        ? `Studio Bridge · ${preview?.docName || 'Live Canvas'}`
        : isOnline
          ? preview?.docName && preview.docName !== 'Live Canvas'
            ? `Studio · ${preview.docName}`
            : 'ArtCraft Live Studio'
          : 'Studio Standby';

  const progressPct = isDrawing && preview?.total ? Math.min(100, Math.round((preview.step / preview.total) * 100)) : 0;

  return (
    <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] overflow-hidden text-xs shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#DFCA96] bg-[#F3DFAD]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={cn(
              'w-2 h-2 rounded-full flex-shrink-0',
              isDrawing ? 'bg-[#FF8C52] animate-pulse' : isOnline ? 'bg-[#359FA0]' : 'bg-[#637877]',
            )}
          />
          <span className="font-bold text-[#172B2D] truncate" title={statusText}>
            {statusText}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <span
            className={cn(
              'px-1.5 py-0.5 rounded text-[9px] font-bold border',
              isBridge
                ? 'bg-[#E2F4F2] text-[#287C7D] border-[#B6DFDC]'
                : 'bg-[#FFF0C5] text-[#546D6E] border-[#DFCA96]',
            )}
            title={isBridge ? 'Connected to ArtCraft Hub Wrapper (:3007)' : 'Built-in Extension Engine'}>
            {isBridge ? 'Bridge' : 'Standalone'}
          </span>
          {showViewport && (
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              title="Refresh live preview"
              className="px-1.5 py-0.5 rounded text-[10px] font-semibold border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] hover:bg-[#FDF3D6] disabled:opacity-50">
              {refreshing ? '...' : 'Sync'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(c => !c)}
            title={collapsed ? 'Expand studio controls' : 'Collapse studio controls'}
            className="px-1 py-0.5 rounded text-[10px] font-bold text-[#3D5557] hover:text-[#172B2D]">
            {collapsed ? '▼' : '▲'}
          </button>
        </div>
      </div>

      {/* Live Draw Progress Bar */}
      {isDrawing && (
        <div className="w-full h-1 bg-[#E8D7AD]">
          <div className="h-full bg-[#FF8C52] transition-all duration-150" style={{ width: `${progressPct}%` }} />
        </div>
      )}

      {/* Built-in Split View + Live Draw Control Strip */}
      {!collapsed && (
        <div className="px-2.5 py-1.5 bg-[#FDF3D6] border-b border-[#E8D7AD] space-y-1.5">
          {/* Row 1: Split View */}
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#287C7D] shrink-0">Split</span>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => triggerSplit('studio-42')}
                title="Snap Chrome ke kiri 42% (ideal berdampingan dengan FigCraft / app desain)"
                className={cn(
                  'px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors',
                  splitMode === 'studio-42'
                    ? 'bg-[#359FA0] border-[#287C7D] text-[#FFFDF5]'
                    : 'bg-[#FFFDF5] border-[#DFCA96] text-[#172B2D] hover:bg-[#FFF0C5]',
                )}>
                42% Left
              </button>
              <button
                type="button"
                onClick={() => triggerSplit('dual-tab')}
                title="Bagi 2 jendela 50/50 side-by-side"
                className={cn(
                  'px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors',
                  splitMode === 'dual-tab'
                    ? 'bg-[#359FA0] border-[#287C7D] text-[#FFFDF5]'
                    : 'bg-[#FFFDF5] border-[#DFCA96] text-[#172B2D] hover:bg-[#FFF0C5]',
                )}>
                50/50 Dual
              </button>
              <button
                type="button"
                onClick={() => triggerSplit('restore')}
                title="Kembalikan ukuran jendela Chrome semula"
                className={cn(
                  'px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors',
                  splitMode === null
                    ? 'bg-[#FFF8E6] border-[#DFCA96] text-[#546D6E] hover:text-[#172B2D]'
                    : 'bg-[#FFFDF5] border-[#DFCA96] text-[#D95D22] hover:bg-[#FCE8E4]',
                )}>
                Restore
              </button>
            </div>
          </div>

          {/* Row 2: Live Draw Speed & Visual Options */}
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#287C7D] shrink-0">Draw</span>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              {[0, 50, 110].map(ms => {
                const active = settings.delayMs === ms;
                return (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => updateSettings({ enabled: true, delayMs: ms })}
                    title={ms === 0 ? 'Instant batch' : ms === 50 ? 'Live progressive draw (50ms)' : 'Cinematic progressive draw (110ms)'}
                    className={cn(
                      'px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border transition-colors',
                      active
                        ? 'bg-[#FF8C52] border-[#D95D22] text-[#FFFDF5]'
                        : 'bg-[#FFFDF5] border-[#DFCA96] text-[#172B2D] hover:bg-[#FFF0C5]',
                    )}>
                    {ms}ms
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => updateSettings({ autoZoomFit: !settings.autoZoomFit })}
                title="Auto Zoom Fit saat menggambar"
                className={cn(
                  'px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors',
                  settings.autoZoomFit
                    ? 'bg-[#E2F4F2] border-[#359FA0] text-[#287C7D]'
                    : 'bg-[#FFFDF5] border-[#DFCA96] text-[#637877]',
                )}>
                Zoom
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ autoPreview: !settings.autoPreview })}
                title="Auto Preview tangkapan visual / kanvas"
                className={cn(
                  'px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors',
                  settings.autoPreview
                    ? 'bg-[#E2F4F2] border-[#359FA0] text-[#287C7D]'
                    : 'bg-[#FFFDF5] border-[#DFCA96] text-[#637877]',
                )}>
                Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loop Guard Banner */}
      {(guard.count > 0 || guard.paused) && (
        <div
          className={cn(
            'flex items-center justify-between px-2.5 py-1 border-b text-[11px]',
            guard.paused
              ? 'bg-[#FCE8E4] border-[#E8B2AA] text-[#C94A38] font-medium'
              : 'bg-[#FDF3D6] border-[#E8D7AD] text-[#3D5557]',
          )}>
          <span className="truncate font-medium">
            {guard.paused
              ? `Auto-Pilot paused (${guard.count}/${guard.max})`
              : `Auto-Pilot: ${guard.count}/${guard.unlimited || guard.max === 0 ? '∞' : guard.max}`}
          </span>
          <div className="flex items-center gap-1 flex-shrink-0 ml-2">
            {guard.paused ? (
              <>
                <button
                  type="button"
                  onClick={() => handleResetGuard(true)}
                  title="Reset hitungan & langsung lanjut submit hasil yang tertahan"
                  className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5]">
                  Resume
                </button>
                <button
                  type="button"
                  onClick={handleSetUnlimitedAndResume}
                  title="Set Unlimited Auto-Pilot & Resume"
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#359FA0] hover:bg-[#287C7D] text-[#FFFDF5]">
                  ∞
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleResetGuard(false)}
                className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5]">
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Universal Live Canvas / Visual MCP Preview Viewport */}
      {!collapsed && showViewport && (
        <div className="p-2 bg-[#172B2D] flex items-center justify-center min-h-[70px]">
          {preview?.dataUrl && !isNoProjectOpen ? (
            <img
              src={preview.dataUrl}
              alt="ArtCraft Live Canvas Preview"
              onClick={() => setExpandedImg(e => !e)}
              title="Klik untuk perbesar / perkecil preview"
              className={cn(
                'w-full object-contain rounded border border-[#2C4C4F] cursor-pointer transition-all',
                expandedImg ? 'max-h-[340px]' : 'max-h-[175px]',
              )}
            />
          ) : (
            <span className="text-[11px] text-[#8AD6D1] text-center py-2.5">
              {isNoProjectOpen
                ? 'No project open — buka aplikasi/dokumen untuk menampilkan live preview.'
                : preview?.emptyCanvas && isBridge
                  ? `Canvas kosong (${preview?.docName || 'Untitled'} · ${preview?.pageName || 'Page 1'}) — siap digambar.`
                  : 'Live Preview siap — jalankan tool visual/batch untuk melihat hasil real-time.'}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default LiveCanvasPreview;
