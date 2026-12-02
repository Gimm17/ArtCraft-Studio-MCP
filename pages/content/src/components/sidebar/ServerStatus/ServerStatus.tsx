import type { ConnectionType } from '../../../types/stores';
import SetupHelp from './SetupHelp';
import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { useMcpCommunication } from '@src/hooks/useMcpCommunication';
import { useConnectionStatus, useServerConfig, useAvailableTools } from '../../../hooks';
import { logMessage } from '@src/utils/helpers';
import { eventBus } from '@src/events/event-bus';
import { Icon, Button } from '../ui';
import { cn } from '@src/lib/utils';
import { Card, CardContent } from '@src/components/ui/card';
import { createLogger } from '@extension/shared/lib/logger';
import {
  loadServerProfiles,
  saveServerProfile,
  deleteServerProfile,
  type ServerProfile,
} from '../../../utils/studioFeatures';


const logger = createLogger('ServerStatus');

interface ServerStatusProps {
  status: string;
}

const ServerStatus: React.FC<ServerStatusProps> = ({ status: initialStatus }) => {
  // Use Zustand hooks for connection status and server config
  const {
    status: connectionStatus,
    isConnected,
    isReconnecting: storeIsReconnecting,
    error: connectionError
  } = useConnectionStatus();

  const { config: serverConfig, setConfig: setServerConfig } = useServerConfig();
  const { tools: availableTools } = useAvailableTools();

  // Local UI state
  const [showDetails, setShowDetails] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [lastReconnectTime, setLastReconnectTime] = useState<string>('');
  const [serverUri, setServerUri] = useState<string>(serverConfig.uri || '');
  const [connectionType, setConnectionType] = useState<ConnectionType>(serverConfig.connectionType || 'sse');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [hasBackgroundError, setHasBackgroundError] = useState<boolean>(false);
  const [isEditingUri, setIsEditingUri] = useState<boolean>(false);
  const [isEditingConnectionType, setIsEditingConnectionType] = useState<boolean>(false);
  const [lastErrorMessage, setLastErrorMessage] = useState<string>('');
  const [configFetched, setConfigFetched] = useState<boolean>(false);

  // Animation states
  const [settingsAnimating, setSettingsAnimating] = useState(false);
  const [detailsAnimating, setDetailsAnimating] = useState(false);

  // Multi-Server Profiles
  const [profiles, setProfiles] = useState<ServerProfile[]>(() => loadServerProfiles());
  const [newProfileName, setNewProfileName] = useState('');

  useEffect(() => {
    const sync = () => setProfiles(loadServerProfiles());
    window.addEventListener('artcraft:studio-features-updated', sync);
    return () => window.removeEventListener('artcraft:studio-features-updated', sync);
  }, []);

  // Get communication methods with error handling (still needed for some operations)
  const communicationMethods = useMcpCommunication();

  // Use connection status from store, fallback to prop
  const status = connectionStatus || initialStatus || 'unknown';

  // Debug logging to track status changes
  useEffect(() => {
    logger.debug(`Status update - connectionStatus: ${connectionStatus}, initialStatus: ${initialStatus}, final: ${status}, isConnected: ${isConnected}`);
  }, [connectionStatus, initialStatus, status, isConnected]);

  // Destructure with fallbacks in case useBackgroundCommunication fails
  const forceReconnect = useCallback(async () => {
    try {
      if (!communicationMethods.forceReconnect) {
        throw new Error('Communication method unavailable');
      }
      return await communicationMethods.forceReconnect();
    } catch (error) {
      logMessage(`[ServerStatus] Force reconnect error: ${error instanceof Error ? error.message : String(error)}`);
      setHasBackgroundError(true);
      return false;
    }
  }, [communicationMethods]);

  // Get the last connection error from the background communication hook
  const backgroundConnectionError = communicationMethods.lastConnectionError || '';

  const refreshTools = useCallback(
    async (forceRefresh = false) => {
      try {
        if (!communicationMethods.refreshTools) {
          throw new Error('Communication method unavailable');
        }
        return await communicationMethods.refreshTools(forceRefresh);
      } catch (error) {
        logMessage(`[ServerStatus] Refresh tools error: ${error instanceof Error ? error.message : String(error)}`);
        setHasBackgroundError(true);
        return [];
      }
    },
    [communicationMethods],
  );

  const getServerConfig = useCallback(
    async () => {
      try {
        if (!communicationMethods.getServerConfig) {
          throw new Error('Communication method unavailable');
        }
        return await communicationMethods.getServerConfig();
      } catch (error) {
        logMessage(`[ServerStatus] Get server config error: ${error instanceof Error ? error.message : String(error)}`);
        setHasBackgroundError(true);
        throw error; // Don't fallback to default, let caller handle the error
      }
    },
    [communicationMethods],
  );

  const updateServerConfig = useCallback(
    async (config: { uri: string; connectionType: ConnectionType }) => {
      try {
        if (!communicationMethods.updateServerConfig) {
          throw new Error('Communication method unavailable');
        }
        return await communicationMethods.updateServerConfig(config);
      } catch (error) {
        logMessage(
          `[ServerStatus] Update server config error: ${error instanceof Error ? error.message : String(error)}`,
        );
        setHasBackgroundError(true);
        return false;
      }
    },
    [communicationMethods],
  );

  // Update server URI and connection type when config changes
  useEffect(() => {
    if (serverConfig.uri && !isEditingUri) {
      setServerUri(serverConfig.uri);
      logMessage(`[ServerStatus] Updated server URI from config: ${serverConfig.uri}`);
    }
    // Only update connection type from store if user is not actively editing it
    if (serverConfig.connectionType && !isEditingConnectionType) {
      setConnectionType(serverConfig.connectionType);
      logMessage(`[ServerStatus] Updated connection type from config: ${serverConfig.connectionType}`);
    }
  }, [serverConfig.uri, serverConfig.connectionType, isEditingUri, isEditingConnectionType]);

  // Force immediate connection status check on mount
  useEffect(() => {
    const checkImmediateStatus = async () => {
      if (communicationMethods.forceConnectionStatusCheck) {
        try {
          logMessage('[ServerStatus] Forcing immediate connection status check on mount');
          await communicationMethods.forceConnectionStatusCheck();
        } catch (error) {
          logMessage(`[ServerStatus] Immediate status check failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    };

    // Small delay to ensure everything is initialized
    const timeoutId = setTimeout(checkImmediateStatus, 100);
    return () => clearTimeout(timeoutId);
  }, []); // Run only once on mount

  // Update status message based on connection state from store
  useEffect(() => {
    // During reconnection, don't override the status message
    if (isReconnecting || storeIsReconnecting) {
      return;
    }

    if (hasBackgroundError) {
      setStatusMessage('Extension background services unavailable. Try reloading the page.');
    } else {
      switch (status) {
        case 'connected':
          setStatusMessage('MCP Server is connected and ready');
          break;
        case 'disconnected':
          setStatusMessage('MCP Server is unavailable. Some features will be limited.');
          break;
        case 'error':
          setStatusMessage(connectionError || 'Error connecting to extension services. Try reloading the page.');
          break;
        default:
          setStatusMessage('Checking MCP Server status...');
      }
    }
  }, [status, connectionError, hasBackgroundError, isReconnecting, storeIsReconnecting, isConnected]);

  // Enhanced event bus integration for real-time status updates
  useEffect(() => {
    const unsubscribeCallbacks: (() => void)[] = [];

    // Listen for connection status changes from the event bus
    const unsubscribeConnection = eventBus.on('connection:status-changed', (data) => {
      logMessage(`[ServerStatus] Connection status event: ${data.status}${data.error ? ` (${data.error})` : ''}`);

      // Update local error state if there's an error
      if (data.error) {
        setLastErrorMessage(data.error);
      } else {
        setLastErrorMessage('');
      }

      // Update last reconnect time for successful connections
      if (data.status === 'connected') {
        setLastReconnectTime(new Date().toLocaleTimeString());
      }
    });
    unsubscribeCallbacks.push(unsubscribeConnection);

    // Listen for context bridge events
    const unsubscribeBridgeInvalidated = eventBus.on('context:bridge-invalidated', (data) => {
      logMessage(`[ServerStatus] Context bridge invalidated: ${data.error}`);
      setHasBackgroundError(true);
      setStatusMessage(`Extension context invalidated: ${data.error}`);
    });
    unsubscribeCallbacks.push(unsubscribeBridgeInvalidated);

    const unsubscribeBridgeRestored = eventBus.on('context:bridge-restored', () => {
      logMessage('[ServerStatus] Context bridge restored');
      setHasBackgroundError(false);
      // Don't automatically reconnect here - let user decide
    });
    unsubscribeCallbacks.push(unsubscribeBridgeRestored);

    // Listen for heartbeat events to monitor connection health
    const unsubscribeHeartbeat = eventBus.on('connection:heartbeat', (data) => {
      // Update connection health indicator if needed
      logMessage(`[ServerStatus] Heartbeat received: ${data.timestamp}`);
    });
    unsubscribeCallbacks.push(unsubscribeHeartbeat);

    // Cleanup all event listeners
    return () => {
      unsubscribeCallbacks.forEach(unsubscribe => unsubscribe());
    };
  }, []);

  // Check for background communication issues
  useEffect(() => {
    const checkBackgroundAvailability = () => {
      const methodsAvailable = !!(
        typeof communicationMethods.forceReconnect === 'function' &&
        typeof communicationMethods.refreshTools === 'function' &&
        typeof communicationMethods.getServerConfig === 'function' &&
        typeof communicationMethods.updateServerConfig === 'function'
      );

      if (!methodsAvailable && !hasBackgroundError) {
        setHasBackgroundError(true);
        setStatusMessage('Extension background services unavailable. Try reloading the page.');
      } else if (methodsAvailable && hasBackgroundError) {
        // Background methods have become available again
        setHasBackgroundError(false);
      }
    };

    checkBackgroundAvailability();

    // Check less frequently to reduce excessive calls - reduced from 10s to 30s
    const intervalId = setInterval(checkBackgroundAvailability, 30000);
    return () => clearInterval(intervalId);
  }, [communicationMethods, hasBackgroundError]);

  useEffect(() => {
    // Only fetch server configuration on initial mount - don't refetch while user is editing
    const fetchInitialServerConfig = async () => {
      try {
        logMessage('[ServerStatus] Fetching initial server configuration from background storage');
        const config = await getServerConfig();
        if (config) {
          if (config.uri) {
            setServerUri(config.uri);
            logMessage(`[ServerStatus] Initial server URI loaded: ${config.uri}`);
          }
          if (config.connectionType) {
            setConnectionType(config.connectionType);
            logMessage(`[ServerStatus] Initial connection type loaded: ${config.connectionType}`);
          }
          setConfigFetched(true);
        } else {
          logMessage('[ServerStatus] No valid server configuration received from background storage');
          setServerUri(''); // Set empty string to indicate no config loaded
          setConfigFetched(true);
        }
      } catch (error) {
        logMessage(
          `[ServerStatus] Error fetching server config: ${error instanceof Error ? error.message : String(error)}`,
        );
        setServerUri(''); // Set empty string to indicate fetch failed
        setConfigFetched(true);
      }
    };

    // Fetch initial server configuration on mount only once
    if (
      communicationMethods &&
      typeof communicationMethods.getServerConfig === 'function' &&
      !configFetched &&
      !isEditingUri &&
      !isEditingConnectionType
    ) {
      fetchInitialServerConfig().catch(() => {
        logMessage('[ServerStatus] Failed to fetch server configuration');
        setServerUri(''); // Set empty string as last resort
      });
    }
  }, [communicationMethods, isEditingUri, isEditingConnectionType, configFetched, getServerConfig]); // Add configFetched dependency

  const handleReconnect = async () => {
    const startTime = Date.now();
    const minDisplayDuration = 1200; // Minimum display time for smooth UX

    try {
      logMessage('[ServerStatus] Reconnect button clicked');
      setIsReconnecting(true);
      setStatusMessage('Attempting to reconnect to MCP server...');

      // Check if we can connect to the background script first
      if (hasBackgroundError) {
        logMessage('[ServerStatus] Attempting to recover background connection');
        // Wait a bit to see if background services become available
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Check again if background services are available
        if (!communicationMethods.forceReconnect) {
          throw new Error('Background services still unavailable');
        }

        // If we got here, background services have been restored
        setHasBackgroundError(false);
      }

      logMessage('[ServerStatus] Calling forceReconnect method');
      const success = await forceReconnect();
      logMessage(`[ServerStatus] Reconnection ${success ? 'succeeded' : 'failed'}`);

      // Update last reconnect time
      const now = new Date();
      setLastReconnectTime(now.toLocaleTimeString());

      // Ensure minimum display duration before updating final state
      const elapsed = Date.now() - startTime;
      const remainingTime = Math.max(0, minDisplayDuration - elapsed);

      if (remainingTime > 0) {
        logMessage(`[ServerStatus] Waiting ${remainingTime}ms for smooth transition`);
        await new Promise(resolve => setTimeout(resolve, remainingTime));
      }

      // Set appropriate status message based on reconnection result
      if (success) {
        setStatusMessage('Successfully reconnected to MCP server');
        logMessage('[ServerStatus] Reconnection successful, fetching fresh tool list');
        try {
          const tools = await refreshTools(true);
          logMessage(`[ServerStatus] Successfully fetched ${tools.length} tools after reconnection`);
        } catch (refreshError) {
          logMessage(
            `[ServerStatus] Error fetching tools after reconnection: ${refreshError instanceof Error ? refreshError.message : String(refreshError)}`,
          );
        }
      } else {
        setStatusMessage('Failed to reconnect to MCP server. Some features will be limited.');
      }
    } catch (error) {
      // Ensure minimum display time even for errors
      const elapsed = Date.now() - startTime;
      const remainingTime = Math.max(0, minDisplayDuration - elapsed);

      if (remainingTime > 0) {
        await new Promise(resolve => setTimeout(resolve, remainingTime));
      }

      logMessage(`[ServerStatus] Reconnection error: ${error instanceof Error ? error.message : String(error)}`);

      // Use the enhanced error message from the error object and store it
      const errorMessage = error instanceof Error ? error.message : String(error);
      setLastErrorMessage(errorMessage); // Store the detailed error message

      // Display the enhanced error message in the status
      if (errorMessage.includes('404') || errorMessage.includes('not found')) {
        setStatusMessage(
          'Server URL not found (404). Please verify your MCP server URL and ensure the server is running.',
        );
      } else if (errorMessage.includes('403')) {
        setStatusMessage('Access forbidden (403). Please check server permissions and authentication settings.');
      } else if (errorMessage.includes('500') || errorMessage.includes('502') || errorMessage.includes('503')) {
        setStatusMessage('Server error detected. The MCP server may be experiencing issues.');
      } else if (errorMessage.includes('Connection refused') || errorMessage.includes('ECONNREFUSED')) {
        setStatusMessage('Connection refused. Please verify the MCP server is running at the configured URL.');
      } else if (errorMessage.includes('timeout') || errorMessage.includes('ETIMEDOUT')) {
        setStatusMessage('Connection timeout. The server may be slow to respond or unreachable.');
      } else if (errorMessage.includes('ENOTFOUND')) {
        setStatusMessage('Server not found. Please check the server URL and your network connection.');
      } else {
        setStatusMessage(`Connection failed: ${errorMessage}`);
      }
    } finally {
      setIsReconnecting(false);
    }
  };

  const handleDetails = () => {
    setDetailsAnimating(true);
    setTimeout(() => {
      setShowDetails(!showDetails);
      setDetailsAnimating(false);
    }, 150);
    logMessage(`[ServerStatus] Details ${showDetails ? 'hidden' : 'shown'}, status: ${status}`);
  };

  const handleSettings = () => {
    setSettingsAnimating(true);
    setTimeout(() => {
      setShowSettings(!showSettings);
      setSettingsAnimating(false);
    }, 150);
    logMessage(`[ServerStatus] Settings ${showSettings ? 'hidden' : 'shown'}`);
  };

  const handleServerUriChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setServerUri(e.target.value);
    setIsEditingUri(true); // Mark as editing when user types
  };

  const handleServerUriFocus = () => {
    setIsEditingUri(true); // Mark as editing when user focuses the input
  };

  const handleServerUriBlur = () => {
    // Don't immediately clear editing flag - wait for save or cancel
  };

  const handleConnectionTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setConnectionType(e.target.value as ConnectionType);
    setIsEditingConnectionType(true); // Mark as editing when user changes
  };

  const handleConnectionTypeFocus = () => {
    setIsEditingConnectionType(true); // Mark as editing when user focuses the select
  };

  const handleConnectionTypeBlur = () => {
    // Don't immediately clear editing flag - wait for save or cancel
  };

  const handleSaveServerConfig = async () => {
    if (!communicationMethods.updateServerConfig || hasBackgroundError) {
      logMessage('[ServerStatus] Background communication not available');
      return;
    }

    // Set stable loading state and prevent rapid UI changes
    setIsReconnecting(true);
    setLastReconnectTime(new Date().toLocaleTimeString());

    // Use a single stable message throughout the process to prevent flickers
    const stableMessage = 'Saving configuration and connecting...';
    setStatusMessage(stableMessage);

    // Clear any existing error
    setLastErrorMessage('');

    // Track the start time to ensure minimum display duration
    const startTime = Date.now();
    const minDisplayDuration = 1500; // Minimum 1.5 seconds to prevent jitter

    try {
      logMessage(`[ServerStatus] Saving server URI: ${serverUri} with connection type: ${connectionType}`);

      // Update server config using Zustand store
      setServerConfig({ uri: serverUri, connectionType });

      // Also update via background communication for backward compatibility
      await updateServerConfig({ uri: serverUri, connectionType });
      logMessage('[ServerStatus] Server config updated successfully');

      // Clear the editing flags since we successfully saved
      setIsEditingUri(false);
      setIsEditingConnectionType(false);

      // Trigger reconnect
      const success = await forceReconnect();
      logMessage(`[ServerStatus] Reconnection ${success ? 'succeeded' : 'failed'}`);

      // Calculate remaining time to ensure minimum display duration
      const elapsed = Date.now() - startTime;
      const remainingTime = Math.max(0, minDisplayDuration - elapsed);

      if (remainingTime > 0) {
        logMessage(`[ServerStatus] Waiting ${remainingTime}ms to prevent visual jitter`);
        await new Promise(resolve => setTimeout(resolve, remainingTime));
      }

      // Single final UI update to prevent flickers
      if (success) {
        setStatusMessage('Successfully connected to MCP server');

        // Refresh tools silently without UI updates
        try {
          const tools = await refreshTools(true);
          logMessage(`[ServerStatus] Successfully refreshed ${tools.length} tools after server change`);
        } catch (refreshError) {
          logMessage(
            `[ServerStatus] Error refreshing tools: ${refreshError instanceof Error ? refreshError.message : String(refreshError)}`,
          );
        }
      } else {
        setStatusMessage('Failed to connect to new MCP server');
      }

      // Close settings on success
      setShowSettings(false);
    } catch (error) {
      // Still ensure minimum display time even for errors
      const elapsed = Date.now() - startTime;
      const remainingTime = Math.max(0, minDisplayDuration - elapsed);

      if (remainingTime > 0) {
        await new Promise(resolve => setTimeout(resolve, remainingTime));
      }

      const errorMessage = error instanceof Error ? error.message : String(error);
      setLastErrorMessage(errorMessage);
      setStatusMessage(`Configuration failed: ${errorMessage}`);
      logMessage(`[ServerStatus] Save config error: ${errorMessage}`);
      // Keep settings open on error
    } finally {
      // Always reset reconnecting state
      setIsReconnecting(false);
    }
  };

  // Determine status color and icon
  const getStatusInfo = () => {
    const displayStatus = isReconnecting ? 'reconnecting' : status;

    switch (displayStatus) {
      case 'connected':
        return {
          color: 'text-[#287C7D]',
          bgColor: 'bg-[#E2F4F2]',
          icon: <Icon name="check" className="text-[#359FA0]" />,
          label: 'Connected',
        };
      case 'reconnecting':
        return {
          color: 'text-[#D95D22]',
          bgColor: 'bg-[#FFF0C5]',
          icon: <Icon name="refresh" className="text-[#FF8C52] animate-spin" />,
          label: 'Reconnecting',
        };
      case 'disconnected':
        return {
          color: 'text-[#C94A38]',
          bgColor: 'bg-[#FCE8E4]',
          icon: <Icon name="x" className="text-[#C94A38]" />,
          label: 'Disconnected',
        };
      case 'error':
        return {
          color: 'text-[#C94A38]',
          bgColor: 'bg-[#FCE8E4]',
          icon: <Icon name="info" className="text-[#C94A38]" />,
          label: 'Error',
        };
      default: // Unknown status
        return {
          color: 'text-[#546D6E]',
          bgColor: 'bg-[#FDF3D6]',
          icon: <Icon name="info" className="text-[#546D6E]" />,
          label: 'Unknown',
        };
    }
  };

  // Get status info based on current state (label reused by the details panel)
  const statusInfo = getStatusInfo();

  // Determine if we should show enhanced visual cues for disconnected/error states
  const isDisconnectedOrError = status === 'disconnected' || status === 'error';

  // Compact status presentation: a single dot + label + tool count
  const displayStatus = isReconnecting ? 'reconnecting' : status;
  const statusDotColor =
    displayStatus === 'connected'
      ? 'bg-[#359FA0]'
      : displayStatus === 'reconnecting'
        ? 'bg-[#FF8C52]'
        : displayStatus === 'disconnected' || displayStatus === 'error'
          ? 'bg-[#C94A38]'
          : 'bg-[#869998]';
  const statusLabel =
    displayStatus === 'connected'
      ? 'Connected'
      : displayStatus === 'reconnecting'
        ? 'Reconnecting…'
        : displayStatus === 'disconnected'
          ? 'Disconnected'
          : displayStatus === 'error'
            ? 'Error'
            : 'Unknown';

  const iconButtonClass =
    'h-7 w-7 flex items-center justify-center rounded-md border border-[#DFCA96] bg-[#FFFDF5] text-[#3D5557] hover:text-[#172B2D] hover:bg-[#FDF3D6] transition-colors duration-150 disabled:opacity-50';

  const activeProfile =
    profiles.find(p => p.uri === serverUri && p.connectionType === connectionType) ??
    profiles.find(p => p.uri === serverUri) ??
    null;

  const handleSelectProfile = async (profileId: string) => {
    const target = profiles.find(p => p.id === profileId);
    if (!target || hasBackgroundError) return;
    setServerUri(target.uri);
    setConnectionType(target.connectionType);
    setIsEditingUri(false);
    setIsEditingConnectionType(false);
    setIsReconnecting(true);
    setStatusMessage(`Switching bridge to ${target.name}...`);
    try {
      setServerConfig({ uri: target.uri, connectionType: target.connectionType });
      await updateServerConfig({ uri: target.uri, connectionType: target.connectionType });
      const ok = await forceReconnect();
      if (ok) {
        await refreshTools(true).catch(() => []);
      }
    } finally {
      setIsReconnecting(false);
    }
  };

  const handleSaveAsProfile = () => {
    if (!serverUri.trim()) return;
    const saved = saveServerProfile({
      name: newProfileName.trim() || serverUri.trim().replace(/^https?:\/\//, ''),
      uri: serverUri.trim(),
      connectionType,
    });
    setProfiles(loadServerProfiles());
    setNewProfileName('');
    logMessage(`[ServerStatus] Saved server profile: ${saved.name}`);
  };

  const handleDeleteProfile = (id: string) => {
    deleteServerProfile(id);
    setProfiles(loadServerProfiles());
  };

  return (
    <div className="rounded-lg border border-[#D6BE85] bg-[#FFF8E6] overflow-hidden">
      <div className="px-2.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold border',
              displayStatus === 'connected'
                ? 'bg-[#E2F4F2] text-[#287C7D] border-[#B6DFDC]'
                : displayStatus === 'reconnecting'
                  ? 'bg-[#FFF0C5] text-[#D95D22] border-[#DFCA96]'
                  : 'bg-[#FCE8E4] text-[#C94A38] border-[#E8B2AA]',
            )}>
            <span className={cn('w-2 h-2 rounded-full flex-shrink-0', statusDotColor, isReconnecting && 'animate-pulse')} />
            {statusLabel}
          </span>
          {status === 'connected' && (
            <span className="text-[11px] font-medium text-[#546D6E] tabular-nums">
              {availableTools.length} tools
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={handleReconnect}
            disabled={isReconnecting}
            className={iconButtonClass}
            aria-label="Reconnect to server"
            title="Reconnect to bridge">
            <Icon name="refresh" size="sm" className={cn(isReconnecting ? 'animate-spin' : '')} />
          </button>

          <button
            onClick={handleSettings}
            disabled={settingsAnimating}
            className={cn(iconButtonClass, showSettings && 'bg-[#E2F4F2] border-[#359FA0] text-[#287C7D]')}
            aria-label="Server settings"
            title="Bridge settings">
            <Icon name="settings" size="sm" />
          </button>

          <button
            onClick={handleDetails}
            disabled={detailsAnimating}
            className={cn(iconButtonClass, showDetails && 'bg-[#E2F4F2] border-[#359FA0] text-[#287C7D]')}
            aria-label="Show details"
            title="Connection details">
            <Icon name="info" size="sm" />
          </button>
        </div>
      </div>

      {/* Multi-Server Profile Switcher Strip */}
      <div className="px-2.5 pb-2 flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#287C7D] shrink-0">Bridge</span>
        <select
          aria-label="Switch MCP bridge profile"
          value={activeProfile?.id || ''}
          disabled={isReconnecting || hasBackgroundError}
          onChange={e => {
            if (e.target.value) void handleSelectProfile(e.target.value);
          }}
          className="flex-1 min-w-0 h-6 px-1.5 text-[11px] font-semibold rounded border border-[#DFCA96] bg-[#FFFDF5] text-[#172B2D] focus:outline-none focus:border-[#359FA0]">
          {!activeProfile && <option value="">Custom ({serverUri || 'unconfigured'})</option>}
          {profiles.map(p => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.connectionType.toUpperCase()})
            </option>
          ))}
        </select>
        {activeProfile && !activeProfile.builtin && (
          <button
            type="button"
            onClick={() => handleDeleteProfile(activeProfile.id)}
            title={`Remove profile ${activeProfile.name}`}
            className="h-6 px-1.5 rounded border border-[#E8B2AA] bg-[#FCE8E4] text-[10px] font-bold text-[#C94A38] hover:bg-[#F7D7D0]">
            ×
          </button>
        )}
      </div>

      {/* Single alert for disconnected/error states with detailed error message */}
      {isDisconnectedOrError && (
        <div className="mx-2.5 mb-2 px-2.5 py-2 rounded-md bg-[#FCE8E4] border border-[#E8B2AA]">
          <p className="text-xs font-medium text-[#C94A38]">{statusMessage}</p>
          {(backgroundConnectionError || lastErrorMessage) && (
            <p className="mt-1 text-[11px] text-[#C94A38]/85 break-words">
              {backgroundConnectionError || lastErrorMessage}
            </p>
          )}
        </div>
      )}

      {status === 'disconnected' && !hasBackgroundError && (
        <SetupHelp connectionType={connectionType} serverUri={serverUri} />
      )}

      {/* Background communication issue indicator */}
      {(hasBackgroundError || !communicationMethods.sendMessage) && (
        <div className="mx-2.5 mb-2 px-2.5 py-2 rounded-md bg-[#FFF0C5] border border-[#DFCA96]">
          <div className="flex items-center gap-2">
            <div className="animate-spin w-3 h-3 border border-[#FF8C52] border-t-transparent rounded-full"></div>
            <span className="text-xs text-[#D95D22] font-medium">Connecting to extension services...</span>
          </div>
        </div>
      )}

      {/* Settings panel */}
      {showSettings && (
        <div className="mx-2.5 mb-2.5 animate-in slide-in-from-top-2 duration-200">
          <Card className="border-[#D6BE85] bg-[#FDF3D6] shadow-sm">
            <CardContent className="p-2.5 text-xs text-[#172B2D]">
              <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#287C7D]">
                Bridge Configuration
              </div>

              <div className="mb-3">
                <label htmlFor="connection-type" className="block mb-1.5 text-[#3D5557] font-semibold">
                  Connection Type
                </label>
                <select
                  id="connection-type"
                  value={connectionType}
                  onChange={handleConnectionTypeChange}
                  onFocus={handleConnectionTypeFocus}
                  onBlur={handleConnectionTypeBlur}
                  className="w-full h-8 px-2 text-xs font-medium border border-[#DFCA96] rounded-md bg-[#FFFDF5] text-[#172B2D] focus:outline-none focus:ring-1 focus:ring-[#359FA0] focus:border-[#359FA0]"
                >
                  <option value="sse">Server-Sent Events (SSE)</option>
                  <option value="websocket">WebSocket</option>
                  <option value="streamable-http">Streamable HTTP</option>
                </select>
                <p className="mt-1 text-[11px] text-[#546D6E]">
                  {connectionType === 'sse'
                    ? 'HTTP-based streaming connection (ArtCraft default)'
                    : connectionType === 'websocket'
                      ? 'Full-duplex WebSocket connection'
                      : 'Streamable HTTP MCP protocol'}
                </p>
              </div>

              <div className="mb-3">
                <label htmlFor="server-uri" className="block mb-1.5 text-[#3D5557] font-semibold">
                  Bridge Server URI
                </label>
                <input
                  id="server-uri"
                  type="text"
                  value={serverUri}
                  onChange={handleServerUriChange}
                  onFocus={handleServerUriFocus}
                  onBlur={handleServerUriBlur}
                  placeholder={connectionType === 'sse'
                    ? "http://localhost:3006/sse"
                    : connectionType === 'websocket'
                      ? "ws://localhost:3006/message"
                      : "http://localhost:3006/mcp"}
                  className="w-full h-8 px-2 text-xs font-mono border border-[#DFCA96] rounded-md bg-[#FFFDF5] text-[#172B2D] placeholder:text-[#637877] focus:outline-none focus:ring-1 focus:ring-[#359FA0] focus:border-[#359FA0]"
                />
                <details className="mt-2 text-xs text-[#546D6E]">
                  <summary className="text-[11px] font-semibold text-[#287C7D] cursor-pointer hover:text-[#359FA0]">
                    Bridge command reference
                  </summary>
                  <div className="mt-2 mb-1.5 text-[11px] text-[#3D5557]">
                    <strong>ArtCraft Studio Bridge CLI / ArtCraft AI Hub (:3006):</strong>
                  </div>
                  <div className="bg-[#172B2D] text-[#8AD6D1] p-2 rounded-md font-mono text-[10px] border border-[#2C4C4F] break-all">
                    npx @srbhptl39/mcp-superassistant-proxy@latest --config ./config.json --outputTransport {connectionType === 'sse' ? 'sse' : connectionType === 'websocket' ? 'ws' : 'streamableHttp'}
                  </div>
                  <div className="mt-2 text-[11px]">
                    <div className="mb-1 text-[#546D6E]">
                      Supported transports: <code>sse</code>, <code>streamableHttp</code>, <code>ws</code>
                    </div>
                  </div>
                </details>
              </div>
              <div className="mb-3 pt-2 border-t border-[#E8D7AD]">
                <label className="block mb-1 text-[11px] text-[#3D5557] font-semibold">
                  Save as Switcher Profile
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={e => setNewProfileName(e.target.value)}
                    placeholder="e.g. Staging :3008"
                    className="flex-1 h-7 px-2 text-xs border border-[#DFCA96] rounded bg-[#FFFDF5] text-[#172B2D] placeholder:text-[#637877] focus:outline-none focus:border-[#359FA0]"
                  />
                  <Button
                    type="button"
                    onClick={handleSaveAsProfile}
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[11px] font-semibold border-[#359FA0] bg-[#E2F4F2] text-[#287C7D] hover:bg-[#D5EEEC]">
                    + Save Profile
                  </Button>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  onClick={() => {
                    setShowSettings(false);
                    setIsEditingUri(false);
                    setIsEditingConnectionType(false);
                    if (serverConfig.uri) {
                      setServerUri(serverConfig.uri);
                    }
                    if (serverConfig.connectionType) {
                      setConnectionType(serverConfig.connectionType);
                    }
                  }}
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs font-semibold border-[#DFCA96] bg-[#FFF8E6] text-[#3D5557] hover:bg-[#F3DFAD] hover:text-[#172B2D]">
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveServerConfig}
                  variant="default"
                  size="sm"
                  className="h-7 px-2.5 text-xs font-semibold bg-[#FF8C52] hover:bg-[#F0783D] text-[#FFFDF5] rounded-md save-button-stable"
                  disabled={hasBackgroundError || isReconnecting}>
                  {isReconnecting ? (
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 border-2 border-[#FFFDF5] border-t-transparent rounded-full animate-spin" />
                      Connecting...
                    </div>
                  ) : (
                    'Save & Reconnect'
                  )}
                </Button>
              </div>

              {hasBackgroundError && (
                <div className="mt-2.5 p-2.5 bg-[#FCE8E4] rounded-lg border border-[#E8B2AA] text-[#C94A38]">
                  <div className="flex items-center gap-2">
                    <Icon name="alert-triangle" size="sm" className="text-[#C94A38]" />
                    <p className="font-medium text-xs">Extension background services unavailable. Try reloading the page.</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Details panel */}
      {showDetails && (
        <div className="mx-2.5 mb-2.5 animate-in slide-in-from-top-2 duration-200">
          <Card className="border-[#D6BE85] bg-[#FDF3D6] shadow-sm">
            <CardContent className="p-2.5 text-xs text-[#172B2D]">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#287C7D]">
                Connection Details
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center py-0.5">
                  <span className="font-medium text-[#3D5557]">Status:</span>
                  <span
                    className={cn(
                      'text-[11px] px-1.5 py-0.5 rounded font-semibold border',
                      status === 'connected'
                        ? 'bg-[#E2F4F2] text-[#287C7D] border-[#B6DFDC]'
                        : 'bg-[#FFF8E6] text-[#546D6E] border-[#DFCA96]',
                    )}>
                    {statusInfo.label}
                  </span>
                </div>

                <div className="flex justify-between items-start py-0.5">
                  <span className="font-medium text-[#3D5557]">Server URI:</span>
                  <span className="text-right font-mono text-[11px] text-[#172B2D] max-w-[190px] break-all">
                    {serverUri || 'Not configured'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-0.5">
                  <span className="font-medium text-[#3D5557]">Transport:</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded font-medium bg-[#FFF8E6] text-[#172B2D] border border-[#DFCA96]">
                    {connectionType === 'websocket' ? 'WebSocket' : connectionType === 'streamable-http' ? 'Streamable HTTP' : 'SSE'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-0.5">
                  <span className="font-medium text-[#3D5557]">Last updated:</span>
                  <span className="text-[#546D6E] tabular-nums">{new Date().toLocaleTimeString()}</span>
                </div>

                {lastReconnectTime && (
                  <div className="flex justify-between items-center py-0.5">
                    <span className="font-medium text-[#3D5557]">Last reconnect:</span>
                    <span className="text-[#546D6E] tabular-nums">{lastReconnectTime}</span>
                  </div>
                )}
              </div>

              {status === 'disconnected' && (
                <div className="mt-3 p-2.5 bg-[#FFF0C5] rounded-lg border border-[#D6BE85] text-[#172B2D]">
                  <div className="flex items-start gap-2">
                    <Icon name="info" size="sm" className="text-[#FF8C52] mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="font-semibold mb-1 text-xs">Troubleshooting tips:</p>
                      <ul className="list-disc ml-4 space-y-0.5 text-[11px] text-[#3D5557]">
                        <li>Ensure ArtCraft AI Hub Web Bridge (:3006) is Active</li>
                        <li>Verify Server URI matches your bridge endpoint</li>
                        <li>Click Reconnect after starting the bridge</li>
                      </ul>
                      {(backgroundConnectionError || lastErrorMessage) && (
                        <div className="mt-2 p-2 bg-[#FCE8E4] rounded border border-[#E8B2AA] text-[#C94A38]">
                          <p className="font-semibold text-[11px] mb-0.5">Last Error:</p>
                          <p className="text-[11px] break-words">{backgroundConnectionError || lastErrorMessage}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {hasBackgroundError && (
                <div className="mt-3 p-2.5 bg-[#FCE8E4] rounded-lg border border-[#E8B2AA] text-[#C94A38]">
                  <div className="flex items-start gap-2">
                    <Icon name="alert-triangle" size="sm" className="text-[#C94A38] mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="font-semibold mb-1 text-xs">Extension Communication Issue:</p>
                      <ul className="list-disc ml-4 space-y-0.5 text-[11px]">
                        <li>Try reloading the current page</li>
                        <li>If the issue persists, reload the extension in chrome://extensions</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default ServerStatus;
