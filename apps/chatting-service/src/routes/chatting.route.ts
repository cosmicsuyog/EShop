import { Router } from 'express';
import { requireAuthenticatedSeller } from '@packages/middleware/seller-auth.middleware.js';
import { requireAuthenticatedUser } from '@packages/middleware/user-auth.middleware.js';
import {
  createUserConversationGroup,
  getSellerConversations,
  getSellerMessages,
  getUserConversations,
  getUserMessages,
} from '../controllers/chatting.controller.js';

export const chattingRouter = Router();

chattingRouter.post('/create-user-conversationGroup', requireAuthenticatedUser, createUserConversationGroup);
chattingRouter.get('/get-user-conversations', requireAuthenticatedUser, getUserConversations);
chattingRouter.get('/get-seller-conversations', requireAuthenticatedSeller, getSellerConversations);
chattingRouter.get('/get-user-messages/:conversationId', requireAuthenticatedUser, getUserMessages);
chattingRouter.get('/get-seller-messages/:conversationId', requireAuthenticatedSeller, getSellerMessages);
