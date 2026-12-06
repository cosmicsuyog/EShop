'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';
import { authApi, getApiErrorMessage } from '../lib/authApi';

/** Creates or reuses a customer-to-seller conversation without allowing repeat clicks. */
export function ProductChatButton({ sellerId, productSlug }: { sellerId?: string; productSlug: string }) {
  const router = useRouter();
  const { user, status } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const handleChat = async () => {
    if (isLoading) return;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/product/${productSlug}`)}`);
      return;
    }
    if (!sellerId) {
      toast.error('Seller messaging is unavailable for this product.');
      return;
    }
    setIsLoading(true);
    try {
      const { data } = await authApi.post<{ conversation?: { id?: string } }>(
        '/chatting/api/create-user-conversationGroup',
        { sellerId },
        { requireAuth: true }
      );
      const conversationId = data.conversation?.id;
      if (!conversationId) throw new Error('The chat service returned an invalid conversation.');
      router.push(`/inbox?conversationId=${encodeURIComponent(conversationId)}`);
    } catch (error) {
      console.error('Unable to create a seller conversation.', error);
      toast.error(getApiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button type="button" onClick={() => void handleChat()} disabled={isLoading || status === 'loading'}>
      {isLoading ? 'Opening chat…' : 'Chat with seller'}
    </button>
  );
}
