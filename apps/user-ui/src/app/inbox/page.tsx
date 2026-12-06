'use client';

import { Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ChatInput } from '../../shared/components/chats/chat-input';
import { useAuth } from '../components/AuthProvider';
import { authApi, getApiErrorMessage } from '../lib/authApi';
import { useWebSocket } from '../../context/websocket-context';

type ChatMessage = { id?: string; conversationId: string; senderId: string; senderType: 'user' | 'seller'; content: string; createdAt: string };
type Seller = { id: string; name: string; avatar: string | null; isOnline: boolean };
type Conversation = { conversationId: string; seller: Seller; lastMessage: Pick<ChatMessage, 'content' | 'createdAt' | 'senderType'> | null; lastMessageAt: string | null; unreadCount: number };
type ConversationsResponse = { conversations: Conversation[] };
type MessagesResponse = { messages: ChatMessage[]; seller: Omit<Seller, 'isOnline'>; isOnline: boolean; currentPage: number; hasMore: boolean };
type SocketEvent = { type: 'NEW_MESSAGE'; payload: ChatMessage } | { type: 'UNSEEN_COUNT_UPDATE'; payload: { conversationId: string; count: number } };

const formatTime = (value: string) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));

function InboxContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, status } = useAuth();
  const { ws, unseenCounts } = useWebSocket();
  const queryClient = useQueryClient();
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);
  const [selectedChat, setSelectedChat] = useState<Conversation | null>(null);
  const [message, setMessage] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [hasFetchedOnce, setHasFetchedOnce] = useState(false);
  const conversationId = searchParams.get('conversationId');

  const conversationsQuery = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => (await authApi.get<ConversationsResponse>('/chatting/api/get-user-conversations', { requireAuth: true })).data,
    enabled: status === 'authenticated',
  });
  const chats = conversationsQuery.data?.conversations ?? [];
  const messagesQuery = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: async () => (await authApi.get<MessagesResponse>(`/chatting/api/get-user-messages/${encodeURIComponent(conversationId ?? '')}?page=1`, { requireAuth: true })).data,
    enabled: status === 'authenticated' && Boolean(conversationId),
    staleTime: 2 * 60 * 1_000,
  });
  const messages = messagesQuery.data?.messages ?? [];
  const activeSeller = useMemo(() => {
    if (!selectedChat) return null;
    return messagesQuery.data?.seller
      ? { ...messagesQuery.data.seller, isOnline: messagesQuery.data.isOnline }
      : selectedChat.seller;
  }, [messagesQuery.data, selectedChat]);

  useEffect(() => {
    if (!conversationId || chats.length === 0) return;
    const chat = chats.find((item) => item.conversationId === conversationId);
    if (chat) setSelectedChat(chat);
  }, [chats, conversationId]);

  useEffect(() => {
    if (!messagesQuery.data) return;
    setPage(1);
    setHasMore(messagesQuery.data.hasMore);
    setHasFetchedOnce(true);
  }, [messagesQuery.data]);

  useEffect(() => {
    if (!selectedChat?.conversationId || ws.current?.readyState !== WebSocket.OPEN) return;
    ws.current.send(JSON.stringify({ type: 'MARK_AS_SEEN', conversationId: selectedChat.conversationId }));
    queryClient.setQueryData<ConversationsResponse>(['conversations'], (current) => current ? {
      conversations: current.conversations.map((chat) => chat.conversationId === selectedChat.conversationId ? { ...chat, unreadCount: 0 } : chat),
    } : current);
  }, [queryClient, selectedChat?.conversationId, ws]);

  useEffect(() => {
    const handleSocketEvent = (event: Event) => {
      const custom = event as CustomEvent<SocketEvent>;
      const payload = custom.detail;
      if (payload.type === 'UNSEEN_COUNT_UPDATE') {
        queryClient.setQueryData<ConversationsResponse>(['conversations'], (current) => current ? {
          conversations: current.conversations.map((chat) => chat.conversationId === payload.payload.conversationId ? { ...chat, unreadCount: payload.payload.count } : chat),
        } : current);
        return;
      }
      const received = payload.payload;
      queryClient.setQueryData<MessagesResponse>(['messages', received.conversationId], (current) => {
        if (!current || current.messages.some((item) => item.createdAt === received.createdAt && item.senderId === received.senderId && item.content === received.content)) return current;
        return { ...current, messages: [...current.messages, received] };
      });
      queryClient.setQueryData<ConversationsResponse>(['conversations'], (current) => current ? {
        conversations: current.conversations.map((chat) => chat.conversationId === received.conversationId ? { ...chat, lastMessage: received, lastMessageAt: received.createdAt } : chat),
      } : current);
    };
    window.addEventListener('eshop:chat-event', handleSocketEvent);
    return () => window.removeEventListener('eshop:chat-event', handleSocketEvent);
  }, [queryClient]);

  useEffect(() => { scrollAnchorRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length, selectedChat?.conversationId]);

  const handleChatSelect = (chat: Conversation) => {
    setHasFetchedOnce(false);
    setSelectedChat(chat);
    router.push(`/inbox?conversationId=${encodeURIComponent(chat.conversationId)}`);
  };

  const loadMoreMessages = async () => {
    if (!conversationId || !hasMore) return;
    const container = messagesContainerRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    try {
      const nextPage = page + 1;
      const { data } = await authApi.get<MessagesResponse>(`/chatting/api/get-user-messages/${encodeURIComponent(conversationId)}?page=${nextPage}`, { requireAuth: true });
      queryClient.setQueryData<MessagesResponse>(['messages', conversationId], (current) => current ? {
        ...current,
        messages: [...data.messages, ...current.messages],
        hasMore: data.hasMore,
        currentPage: data.currentPage,
      } : data);
      setPage(nextPage);
      setHasMore(data.hasMore);
      requestAnimationFrame(() => {
        if (container) container.scrollTop += container.scrollHeight - previousHeight;
      });
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  const handleSend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = message.trim();
    if (!content || !user || !selectedChat) return;
    if (ws.current?.readyState !== WebSocket.OPEN) {
      toast.error('Chat is reconnecting. Please try again in a moment.');
      return;
    }
    ws.current.send(JSON.stringify({ fromUserId: user.id, toUserId: selectedChat.seller.id, messageBody: content, conversationId: selectedChat.conversationId, senderType: 'user' }));
    setMessage('');
  };

  if (status === 'loading') return <main className="inbox-page"><p>Loading messages…</p></main>;
  if (!user) return <main className="inbox-page"><p>Please sign in to view your messages.</p></main>;

  return <main className="inbox-page">
    <section className="inbox-card" aria-label="Seller messages">
      <aside className="inbox-list">
        <h1>Messages</h1>
        {conversationsQuery.isLoading ? <p className="inbox-state">Loading…</p> : chats.length === 0 ? <p className="inbox-state">No conversations yet</p> : chats.map((chat) => {
          const unreadCount = unseenCounts[chat.conversationId] ?? chat.unreadCount;
          return <button type="button" key={chat.conversationId} className={`inbox-conversation ${selectedChat?.conversationId === chat.conversationId ? 'is-active' : ''}`} onClick={() => handleChatSelect(chat)}>
            <span className="inbox-avatar" aria-hidden="true">{chat.seller.avatar ? <img src={chat.seller.avatar} alt="" /> : chat.seller.name.slice(0, 1).toUpperCase()}</span>
            <span className="inbox-summary"><strong>{chat.seller.name}</strong><small>{chat.lastMessage?.content ?? 'Start a conversation'}</small></span>
            {chat.seller.isOnline && <span className="inbox-online" aria-label="Online" />}
            {unreadCount > 0 && <span className="inbox-unread">{unreadCount}</span>}
          </button>;
        })}
      </aside>
      <section className="inbox-thread">
        {!selectedChat ? <p className="inbox-empty">Select a conversation to start chatting</p> : <>
          <header className="inbox-thread-header"><span className="inbox-avatar" aria-hidden="true">{activeSeller?.avatar ? <img src={activeSeller.avatar} alt="" /> : activeSeller?.name.slice(0, 1).toUpperCase()}</span><div><strong>{activeSeller?.name}</strong><small>{activeSeller?.isOnline ? 'Online' : 'Offline'}</small></div></header>
          <div ref={messagesContainerRef} className="inbox-messages">
            {hasMore && <button type="button" className="inbox-load-more" onClick={() => void loadMoreMessages()}>Load previous messages</button>}
            {messages.map((item, index) => <div key={item.id ?? `${item.createdAt}-${index}`} className={`inbox-message ${item.senderType === 'user' ? 'is-user' : 'is-seller'}`}><div>{item.content}</div><time>{formatTime(item.createdAt)}</time></div>)}
            {hasFetchedOnce && messages.length === 0 && <p className="inbox-state">Say hello to start the conversation.</p>}
            <div ref={scrollAnchorRef} />
          </div>
          <ChatInput message={message} setMessage={setMessage} onSendMessage={handleSend} />
        </>}
      </section>
    </section>
  </main>;
}

export default function InboxPage() {
  return <Suspense fallback={<main className="inbox-page"><p>Loading messages…</p></main>}><InboxContent /></Suspense>;
}
