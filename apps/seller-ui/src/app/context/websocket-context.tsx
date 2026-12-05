'use client';

import { createContext, type MutableRefObject, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { getCurrentSeller } from '../lib/sellerApi';
import type { SafeSeller } from '../lib/sellerApi';

type ChatSocketEvent =
  | { type: 'NEW_MESSAGE'; payload: { conversationId: string; senderId: string; senderType: 'user' | 'seller'; content: string; createdAt: string } }
  | { type: 'UNSEEN_COUNT_UPDATE'; payload: { conversationId: string; count: number } };

type SellerWebSocketContextValue = {
  ws: MutableRefObject<WebSocket | null>;
  seller: SafeSeller | null;
  wsReady: boolean;
};

const SellerWebSocketContext = createContext<SellerWebSocketContextValue | null>(null);

export function SellerWebSocketProvider({ children }: { children: ReactNode }) {
  const ws = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [seller, setSeller] = useState<SafeSeller | null>(null);
  const [wsReady, setWsReady] = useState(false);

  useEffect(() => {
    let disposed = false;
    void getCurrentSeller().then((profile) => { if (!disposed) setSeller(profile); }).catch(() => { if (!disposed) setSeller(null); });
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    if (!seller?.id) return;
    const uri = process.env.NEXT_PUBLIC_CHATTING_WEBSOCKET_URI;
    if (!uri) return;
    let disposed = false;
    let attempts = 0;
    const connect = () => {
      if (disposed) return;
      const socket = new WebSocket(uri);
      ws.current = socket;
      socket.onopen = () => { attempts = 0; setWsReady(true); socket.send(`seller_${seller.id}`); };
      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as ChatSocketEvent;
          if (parsed.type === 'NEW_MESSAGE' || parsed.type === 'UNSEEN_COUNT_UPDATE') {
            window.dispatchEvent(new CustomEvent<ChatSocketEvent>('eshop:chat-event', { detail: parsed }));
          }
        } catch { /* Ignore malformed server events. */ }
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
  }, [seller?.id]);

  return <SellerWebSocketContext.Provider value={{ ws, seller, wsReady }}>{children}</SellerWebSocketContext.Provider>;
}

export function useSellerWebSocket() {
  const context = useContext(SellerWebSocketContext);
  if (!context) throw new Error('useSellerWebSocket must be used within SellerWebSocketProvider.');
  return context;
}
