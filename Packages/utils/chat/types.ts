export type SenderType = 'user' | 'seller';

export type ChatMessagePayload = {
  conversationId: string;
  senderId: string;
  senderType: SenderType;
  content: string;
  createdAt: string;
};

export type IncomingMessage = {
  type?: 'MARK_AS_SEEN';
  fromUserId: string;
  toUserId: string;
  messageBody: string;
  conversationId: string;
  senderType: SenderType;
};

export type WsEvent = { type: 'NEW_MESSAGE'; payload: ChatMessagePayload } | { type: 'UNSEEN_COUNT_UPDATE'; payload: { conversationId: string; count: number } };
