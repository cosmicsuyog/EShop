'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { SellerChatInput } from '../../../components/SellerChatInput';
import { sellerApi, getSellerApiErrorMessage } from '../../../lib/sellerApi';
import { useSellerWebSocket } from '../../../context/websocket-context';

type Message = { id?: string; conversationId: string; senderId: string; senderType: 'user' | 'seller'; content: string; createdAt: string };
type User = { id: string; name: string; avatar: string | null; isOnline: boolean };
type Conversation = { conversationId: string; user: User; lastMessage: Pick<Message, 'content' | 'createdAt' | 'senderType'> | null; lastMessageAt: string | null; unreadCount: number };
type ConversationsResponse = { conversations: Conversation[] };
type MessagesResponse = { messages: Message[]; user: Omit<User, 'isOnline'>; isOnline: boolean; currentPage: number; hasMore: boolean };
type SocketEvent = { type: 'NEW_MESSAGE'; payload: Message } | { type: 'UNSEEN_COUNT_UPDATE'; payload: { conversationId: string; count: number } };

const formatTime = (value: string) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));

export default function SellerInboxPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { seller, ws } = useSellerWebSocket();
  const queryClient = useQueryClient();
  const conversationId = searchParams.get('conversationId');
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);
  const [selectedChat, setSelectedChat] = useState<Conversation | null>(null);
  const [message, setMessage] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const conversationsQuery = useQuery({
    queryKey: ['seller-conversations'],
    queryFn: async () => (await sellerApi.get<ConversationsResponse>('/chatting/api/get-seller-conversations')).data,
    enabled: Boolean(seller),
  });
  const chats = conversationsQuery.data?.conversations ?? [];
  const messagesQuery = useQuery({
    queryKey: ['seller-messages', conversationId],
    queryFn: async () => (await sellerApi.get<MessagesResponse>(`/chatting/api/get-seller-messages/${encodeURIComponent(conversationId ?? '')}?page=1`)).data,
    enabled: Boolean(seller && conversationId),
    staleTime: 120_000,
  });
  const messages = messagesQuery.data?.messages ?? [];

  useEffect(() => { if (conversationId) setSelectedChat(chats.find((chat) => chat.conversationId === conversationId) ?? null); }, [chats, conversationId]);
  useEffect(() => { if (messagesQuery.data) { setPage(1); setHasMore(messagesQuery.data.hasMore); } }, [messagesQuery.data]);
  useEffect(() => { scrollAnchorRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length, selectedChat?.conversationId]);
  useEffect(() => {
    const onEvent = (event: Event) => {
      const data = (event as CustomEvent<SocketEvent>).detail;
      if (data.type === 'UNSEEN_COUNT_UPDATE') {
        queryClient.setQueryData<ConversationsResponse>(['seller-conversations'], (current) => current ? { conversations: current.conversations.map((chat) => chat.conversationId === data.payload.conversationId ? { ...chat, unreadCount: data.payload.count } : chat) } : current);
        return;
      }
      const received = data.payload;
      queryClient.setQueryData<MessagesResponse>(['seller-messages', received.conversationId], (current) => current && current.messages.some((item) => item.createdAt === received.createdAt && item.senderId === received.senderId && item.content === received.content) ? current : current ? { ...current, messages: [...current.messages, received] } : current);
      queryClient.setQueryData<ConversationsResponse>(['seller-conversations'], (current) => current ? { conversations: current.conversations.map((chat) => chat.conversationId === received.conversationId ? { ...chat, lastMessage: received, lastMessageAt: received.createdAt } : chat) } : current);
    };
    window.addEventListener('eshop:chat-event', onEvent);
    return () => window.removeEventListener('eshop:chat-event', onEvent);
  }, [queryClient]);

  const selectChat = (chat: Conversation) => {
    setSelectedChat(chat);
    router.push(`/dashboard/inbox?conversationId=${encodeURIComponent(chat.conversationId)}`);
    if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ type: 'MARK_AS_SEEN', conversationId: chat.conversationId }));
    queryClient.setQueryData<ConversationsResponse>(['seller-conversations'], (current) => current ? { conversations: current.conversations.map((item) => item.conversationId === chat.conversationId ? { ...item, unreadCount: 0 } : item) } : current);
  };
  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = message.trim();
    if (!content || !seller || !selectedChat || ws.current?.readyState !== WebSocket.OPEN) return;
    ws.current.send(JSON.stringify({ fromUserId: seller.id, toUserId: selectedChat.user.id, conversationId: selectedChat.conversationId, messageBody: content, senderType: 'seller' }));
    setMessage('');
  };
  const loadMore = async () => {
    if (!conversationId || !hasMore) return;
    const container = messagesContainerRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    try {
      const nextPage = page + 1;
      const { data } = await sellerApi.get<MessagesResponse>(`/chatting/api/get-seller-messages/${encodeURIComponent(conversationId)}?page=${nextPage}`);
      queryClient.setQueryData<MessagesResponse>(['seller-messages', conversationId], (current) => current ? { ...current, messages: [...data.messages, ...current.messages], hasMore: data.hasMore, currentPage: data.currentPage } : data);
      setPage(nextPage); setHasMore(data.hasMore);
      requestAnimationFrame(() => { if (container) container.scrollTop += container.scrollHeight - previousHeight; });
    } catch (error) { console.error(getSellerApiErrorMessage(error)); }
  };

  if (!seller) return <main className="seller-inbox-page"><p className="seller-inbox-state">Sign in to view your messages.</p></main>;
  const activeUser = messagesQuery.data?.user ? { ...messagesQuery.data.user, isOnline: messagesQuery.data.isOnline } : selectedChat?.user;
  return <main className="seller-inbox-page"><section className="seller-inbox-card"><aside className="seller-inbox-list"><h1>Messages</h1>{conversationsQuery.isLoading ? <p className="seller-inbox-state">Loading…</p> : chats.length === 0 ? <p className="seller-inbox-state">No conversations available yet</p> : chats.map((chat) => <button type="button" key={chat.conversationId} className={`seller-inbox-conversation${selectedChat?.conversationId === chat.conversationId ? ' is-active' : ''}`} onClick={() => selectChat(chat)}><span className="seller-inbox-avatar">{chat.user.avatar ? <img src={chat.user.avatar} alt="" /> : chat.user.name.slice(0, 1).toUpperCase()}</span><span><strong>{chat.user.name}</strong><small>{chat.lastMessage?.content ?? 'Start a conversation'}</small></span>{chat.user.isOnline && <i aria-label="Online" />}{chat.unreadCount > 0 && <b>{chat.unreadCount}</b>}</button>)}</aside><section className="seller-inbox-thread">{!selectedChat ? <p className="seller-inbox-empty">Select a conversation to start chatting</p> : <><header><span className="seller-inbox-avatar">{activeUser?.avatar ? <img src={activeUser.avatar} alt="" /> : activeUser?.name.slice(0, 1).toUpperCase()}</span><div><strong>{activeUser?.name}</strong><small>{activeUser?.isOnline ? 'Online' : 'Offline'}</small></div></header><div className="seller-inbox-messages" ref={messagesContainerRef}>{hasMore && <button type="button" onClick={() => void loadMore()}>Load previous messages</button>}{messages.map((item, index) => <div key={item.id ?? `${item.createdAt}-${index}`} className={`seller-inbox-message ${item.senderType === 'seller' ? 'is-seller' : ''}`}><div>{item.content}</div><time>{formatTime(item.createdAt)}</time></div>)}<div ref={scrollAnchorRef} /></div><SellerChatInput message={message} setMessage={setMessage} onSendMessage={sendMessage} /></>}</section></section></main>;
}
