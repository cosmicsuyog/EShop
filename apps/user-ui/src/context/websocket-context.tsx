'use client';

import { createContext, type MutableRefObject, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '../app/components/AuthProvider';

type ChatSocketEvent =
  | { type: 'NEW_MESSAGE'; payload: { conversationId: string; senderId: string; senderType: 'user' | 'seller'; content: string; createdAt: string } }
  | { type: 'UNSEEN_COUNT_UPDATE'; payload: { conversationId: string; count: number } };

type WebSocketContextValue = {
  ws: MutableRefObject<WebSocket | null>;
  unseenCounts: Record<string, number>;
  wsReady: boolean;
};

const WebSocketContext = createContext<WebSocketContextValue | null>(null);

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const ws = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [unseenCounts, setUnseenCounts] = useState<Record<string, number>>({});
  const [wsReady, setWsReady] = useState(false);

  useEffect(() => {
    if (!user?.id) {
      ws.current?.close();
      ws.current = null;
      setUnseenCounts({});
      setWsReady(false);
      return;
    }
    const uri = process.env.NEXT_PUBLIC_CHATTING_WEBSOCKET_URI;
    if (!uri) {
      console.warn('NEXT_PUBLIC_CHATTING_WEBSOCKET_URI is not configured.');
      return;
    }
    let disposed = false;
    let attempts = 0;
    const connect = () => {
      if (disposed) return;
      const socket = new WebSocket(uri);
      ws.current = socket;
      socket.onopen = () => {
        attempts = 0;
        setWsReady(true);
        // The server authenticates the cookie handshake; this is a backwards-compatible hint only.
        socket.send(`user_${user.id}`);
      };
      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as ChatSocketEvent;
          if (parsed.type === 'UNSEEN_COUNT_UPDATE') {
            setUnseenCounts((counts) => ({ ...counts, [parsed.payload.conversationId]: parsed.payload.count }));
          }
          if (parsed.type === 'NEW_MESSAGE' || parsed.type === 'UNSEEN_COUNT_UPDATE') {
            window.dispatchEvent(new CustomEvent<ChatSocketEvent>('eshop:chat-event', { detail: parsed }));
          }
        } catch (error) {
          console.warn('Ignoring malformed chat WebSocket event.', error);
        }
      };
      socket.onclose = () => {
        setWsReady(false);
        if (disposed) return;
        const delay = Math.min(1_000 * 2 ** attempts, 30_000);
        attempts += 1;
        reconnectTimer.current = setTimeout(connect, delay);
      };
    };
    connect();
    return () => {
      disposed = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
      ws.current?.close();
      ws.current = null;
      setWsReady(false);
    };
  }, [user?.id]);

  return <WebSocketContext.Provider value={{ ws, unseenCounts, wsReady }}>{children}</WebSocketContext.Provider>;
}

export function useWebSocket() {
  const context = useContext(WebSocketContext);
  if (!context) throw new Error('useWebSocket must be used within WebSocketProvider.');
  return context;
}
