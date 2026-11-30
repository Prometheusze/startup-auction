import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import type {
  AdminLiveSnapshot,
  ParticipantSessionInfo,
  PublicSessionSnapshot,
} from '../types/quiz';

export type SocketStatus = 'connecting' | 'connected' | 'reconnecting';

interface SessionContextValue {
  // In-memory auth tokens (never persisted in localStorage/sessionStorage)
  adminToken: string | null;
  participantToken: string | null;
  participantTeam: ParticipantSessionInfo | null;

  // Real-time synchronized state
  publicSnapshot: PublicSessionSnapshot | null;
  adminSnapshot: AdminLiveSnapshot | null;
  socketStatus: SocketStatus;
  clockOffsetMs: number;

  // Auth setters
  setAdminAuth: (token: string | null) => void;
  setParticipantAuth: (token: string | null, team: ParticipantSessionInfo | null) => void;
  applyPublicSnapshot: (snap: PublicSessionSnapshot) => void;
  applyAdminSnapshot: (snap: AdminLiveSnapshot) => void;
  requestManualSync: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [participantToken, setParticipantToken] = useState<string | null>(null);
  const [participantTeam, setParticipantTeam] = useState<ParticipantSessionInfo | null>(null);

  const [publicSnapshot, setPublicSnapshot] = useState<PublicSessionSnapshot | null>(null);
  const [adminSnapshot, setAdminSnapshot] = useState<AdminLiveSnapshot | null>(null);
  const [socketStatus, setSocketStatus] = useState<SocketStatus>('connecting');
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);

  const adminTokenRef = useRef<string | null>(null);
  const participantTokenRef = useRef<string | null>(null);
  adminTokenRef.current = adminToken;
  participantTokenRef.current = participantToken;

  const updateClockOffset = useCallback((serverNow: number) => {
    setClockOffsetMs(serverNow - Date.now());
  }, []);

  const applyPublicSnapshot = useCallback(
    (snap: PublicSessionSnapshot) => {
      updateClockOffset(snap.serverNow);
      setPublicSnapshot(snap);
    },
    [updateClockOffset],
  );

  const applyAdminSnapshot = useCallback(
    (snap: AdminLiveSnapshot) => {
      updateClockOffset(snap.serverNow);
      setAdminSnapshot(snap);
    },
    [updateClockOffset],
  );

  const sendSocketAuth = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'auth',
          adminToken: adminTokenRef.current ?? '',
          participantToken: participantTokenRef.current ?? '',
        }),
      );
    }
  }, []);

  const syncViaHttpFallback = useCallback(() => {
    const pToken = participantTokenRef.current;
    if (pToken) {
      api
        .getParticipantLive(pToken)
        .then((snap) => {
          if (participantTokenRef.current === pToken) {
            applyPublicSnapshot(snap);
          }
        })
        .catch(() => {
          // Handled cleanly by participant page or next WS frame
        });
    } else {
      api
        .getPublicLive()
        .then((snap) => {
          if (!participantTokenRef.current) {
            applyPublicSnapshot(snap);
          }
        })
        .catch(() => {
          // Ignore transient network errors
        });
    }
  }, [applyPublicSnapshot]);

  const requestManualSync = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'sync' }));
    } else {
      syncViaHttpFallback();
    }
  }, [syncViaHttpFallback]);

  const setAdminAuth = useCallback((token: string | null) => {
    adminTokenRef.current = token;
    setAdminToken(token);
    if (!token) {
      setAdminSnapshot(null);
    }
  }, []);

  const setParticipantAuth = useCallback(
    (token: string | null, team: ParticipantSessionInfo | null) => {
      participantTokenRef.current = token;
      setParticipantToken(token);
      setParticipantTeam(team);
    },
    [],
  );

  // Re-authenticate active WebSocket whenever either token changes
  useEffect(() => {
    adminTokenRef.current = adminToken;
    participantTokenRef.current = participantToken;
    sendSocketAuth();
  }, [adminToken, participantToken, sendSocketAuth]);

  // Initial HTTP fetch for instant first paint before WS handshake finishes
  useEffect(() => {
    let cancelled = false;
    api
      .getPublicLive()
      .then((snap) => {
        if (!cancelled && !participantTokenRef.current) {
          applyPublicSnapshot(snap);
        }
      })
      .catch(() => {
        // WebSocket will deliver initial snapshot on connect
      });
    return () => {
      cancelled = true;
    };
  }, [applyPublicSnapshot]);

  // Persistent auto-reconnecting WebSocket connection
  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      setSocketStatus(reconnectAttemptRef.current === 0 ? 'connecting' : 'reconnecting');
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setSocketStatus('connected');
        ws.send(
          JSON.stringify({
            type: 'auth',
            adminToken: adminTokenRef.current ?? '',
            participantToken: participantTokenRef.current ?? '',
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as
            | { type: 'snapshot'; teamId?: string | null; data: PublicSessionSnapshot }
            | { type: 'admin_snapshot'; data: AdminLiveSnapshot };

          if (msg.type === 'admin_snapshot') {
            applyAdminSnapshot(msg.data);
          } else if (msg.type === 'snapshot') {
            // Ignore pre-auth public frames while this client holds an active participant token
            if (participantTokenRef.current && !msg.teamId) {
              return;
            }
            applyPublicSnapshot(msg.data);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setSocketStatus('reconnecting');
        const delay = Math.min(5000, 600 * Math.pow(1.6, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    // Resync immediately when returning to a backgrounded mobile tab
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestManualSync();
        syncViaHttpFallback();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unmounted = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [applyAdminSnapshot, applyPublicSnapshot, requestManualSync, syncViaHttpFallback]);

  return (
    <SessionContext.Provider
      value={{
        adminToken,
        participantToken,
        participantTeam,
        publicSnapshot,
        adminSnapshot,
        socketStatus,
        clockOffsetMs,
        setAdminAuth,
        setParticipantAuth,
        applyPublicSnapshot,
        applyAdminSnapshot,
        requestManualSync,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useLiveSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useLiveSession must be used inside SessionProvider');
  }
  return ctx;
}
