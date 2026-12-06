import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, NotFoundError, ValidationError } from '@packages/error-handler/index.js';
import prisma from '@packages/libs/prisma/index.js';
import redis from '@packages/libs/redis/index.js';
import {
  clearUnseenCount,
  getUnseenCount,
} from '@packages/libs/redis/message.redis.js';

const MAX_PAGE_SIZE = 100;

const parsePagination = (query: Request['query']) => {
  const asPositiveInteger = (value: unknown, fallback: number, max: number) => {
    const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : NaN;
    return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
  };
  return {
    page: asPositiveInteger(query.page, 1, Number.MAX_SAFE_INTEGER),
    pageSize: asPositiveInteger(query.pageSize, 10, MAX_PAGE_SIZE),
  };
};

const onlineKey = (type: 'user' | 'seller', id: string) => `online:${type}:${id}`;

const directParticipantKey = (userId: string, sellerId: string) =>
  [userId, sellerId].sort().join(':');

const hasPrismaCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error &&
  (error as { code?: unknown }).code === code;

const firstImageUrl = (images: Array<{ url: string }>) => images[0]?.url ?? null;

const findLastMessages = async (conversationIds: string[]) => {
  if (conversationIds.length === 0) return new Map<string, { content: string; createdAt: Date; senderType: string }>();
  const messages = await prisma.message.findMany({
    where: { conversationId: { in: conversationIds } },
    orderBy: { createdAt: 'desc' },
    select: { conversationId: true, content: true, createdAt: true, senderType: true },
  });
  const lastMessages = new Map<string, { content: string; createdAt: Date; senderType: string }>();
  for (const message of messages) {
    if (!lastMessages.has(message.conversationId)) lastMessages.set(message.conversationId, message);
  }
  return lastMessages;
};

/** Creates or reuses a direct customer-to-seller conversation. */
export const createUserConversationGroup = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.authenticatedUser?.id;
    const sellerId = typeof req.body?.sellerId === 'string' ? req.body.sellerId.trim() : '';
    if (!userId) return next(new ValidationError('Authenticated user is required.'));
    if (!sellerId) return next(new ValidationError('Seller ID is required'));

    const seller = await prisma.sellers.findUnique({ where: { id: sellerId }, select: { id: true } });
    if (!seller) return next(new NotFoundError('Seller not found'));

    const participantKey = directParticipantKey(userId, sellerId);

    const existing = await prisma.conversationGroup.findUnique({ where: { participantKey } });
    if (existing) return res.json({ conversation: existing, isNew: false });

    try {
      const conversation = await prisma.$transaction(async (tx) => {
        const group = await tx.conversationGroup.create({
          data: { isGroup: false, creatorId: userId, participantIds: [userId, sellerId], participantKey },
        });
        await tx.participant.createMany({
          data: [
            { conversationId: group.id, userId },
            { conversationId: group.id, sellerId },
          ],
        });
        return group;
      });

      return res.status(201).json({ conversation, isNew: true });
    } catch (error) {
      if (!hasPrismaCode(error, 'P2002')) throw error;
      const conversation = await prisma.conversationGroup.findUnique({ where: { participantKey } });
      if (!conversation) throw error;
      return res.json({ conversation, isNew: false });
    }
  } catch (error) {
    return next(error);
  }
};

/** Lists conversations visible to the authenticated customer. */
export const getUserConversations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) return next(new ValidationError('Authenticated user is required.'));
    const groups = await prisma.conversationGroup.findMany({
      where: { isGroup: false, participantIds: { has: userId } },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });
    const conversationIds = groups.map((group) => group.id);
    const [participants, lastMessages] = await Promise.all([
      prisma.participant.findMany({
        where: { conversationId: { in: conversationIds }, sellerId: { not: null } },
        select: { conversationId: true, sellerId: true },
      }),
      findLastMessages(conversationIds),
    ]);
    const sellerIds = participants.flatMap((participant) => participant.sellerId ? [participant.sellerId] : []);
    const sellers = await prisma.sellers.findMany({
      where: { id: { in: sellerIds } },
      select: { id: true, name: true, images: { select: { url: true } } },
    });
    const sellerById = new Map(sellers.map((seller) => [seller.id, seller]));
    const sellerByConversation = new Map(participants.flatMap((participant) => participant.sellerId ? [[participant.conversationId, sellerById.get(participant.sellerId)] as const] : []));

    const conversations = await Promise.all(groups.flatMap(async (group) => {
      const seller = sellerByConversation.get(group.id);
      if (!seller) return [];
      const [isOnline, unreadCount] = await Promise.all([
        redis.exists(onlineKey('seller', seller.id)).then(Boolean),
        getUnseenCount('user', userId, group.id),
      ]);
      const lastMessage = lastMessages.get(group.id) ?? null;
      return [{
        conversationId: group.id,
        seller: { id: seller.id, name: seller.name, avatar: firstImageUrl(seller.images), isOnline },
        lastMessage,
        lastMessageAt: lastMessage?.createdAt ?? null,
        unreadCount,
      }];
    }));
    return res.json({ conversations: conversations.flat() });
  } catch (error) {
    return next(error);
  }
};

/** Lists conversations visible to the authenticated seller. */
export const getSellerConversations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sellerId = req.authenticatedSeller?.id;
    if (!sellerId) return next(new ValidationError('Authenticated seller is required.'));
    const groups = await prisma.conversationGroup.findMany({
      where: { isGroup: false, participantIds: { has: sellerId } },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });
    const conversationIds = groups.map((group) => group.id);
    const [participants, lastMessages] = await Promise.all([
      prisma.participant.findMany({
        where: { conversationId: { in: conversationIds }, userId: { not: null } },
        select: { conversationId: true, userId: true },
      }),
      findLastMessages(conversationIds),
    ]);
    const userIds = participants.flatMap((participant) => participant.userId ? [participant.userId] : []);
    const users = await prisma.users.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, avatar: { select: { url: true } } },
    });
    const userById = new Map(users.map((user) => [user.id, user]));
    const userByConversation = new Map(participants.flatMap((participant) => participant.userId ? [[participant.conversationId, userById.get(participant.userId)] as const] : []));

    const conversations = await Promise.all(groups.flatMap(async (group) => {
      const user = userByConversation.get(group.id);
      if (!user) return [];
      const [isOnline, unreadCount] = await Promise.all([
        redis.exists(onlineKey('user', user.id)).then(Boolean),
        getUnseenCount('seller', sellerId, group.id),
      ]);
      const lastMessage = lastMessages.get(group.id) ?? null;
      return [{
        conversationId: group.id,
        user: { id: user.id, name: user.name, avatar: firstImageUrl(user.avatar), isOnline },
        lastMessage,
        lastMessageAt: lastMessage?.createdAt ?? null,
        unreadCount,
      }];
    }));
    return res.json({ conversations: conversations.flat() });
  } catch (error) {
    return next(error);
  }
};

const getMessages = async (
  req: Request,
  res: Response,
  next: NextFunction,
  role: 'user' | 'seller'
) => {
  try {
    const actorId = role === 'user' ? req.authenticatedUser?.id : req.authenticatedSeller?.id;
    const conversationId = req.params.conversationId;
    if (!actorId) return next(new ValidationError(`Authenticated ${role} is required.`));
    if (!conversationId) return next(new ValidationError('Conversation ID is required.'));
    const conversation = await prisma.conversationGroup.findUnique({ where: { id: conversationId } });
    if (!conversation) return next(new NotFoundError('Conversation not found'));
    if (!conversation.participantIds.includes(actorId)) return next(new ForbiddenError('Access denied to this conversation'));

    const { page, pageSize } = parsePagination(req.query);
    const participant = await prisma.participant.findFirst({
      where: role === 'user'
        ? { conversationId, sellerId: { not: null } }
        : { conversationId, userId: { not: null } },
      select: { sellerId: true, userId: true },
    });
    if (!participant) return next(new NotFoundError('Conversation participant not found'));

    const counterpart = role === 'user'
      ? await prisma.sellers.findUnique({ where: { id: participant.sellerId as string }, select: { id: true, name: true, images: { select: { url: true } } } })
      : await prisma.users.findUnique({ where: { id: participant.userId as string }, select: { id: true, name: true, avatar: { select: { url: true } } } });
    if (!counterpart) return next(new NotFoundError('Conversation participant no longer exists'));
    const counterpartAvatar = role === 'user'
      ? firstImageUrl((counterpart as { images: Array<{ url: string }> }).images)
      : firstImageUrl((counterpart as { avatar: Array<{ url: string }> }).avatar);

    const [records, online] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize + 1,
      }),
      redis.exists(onlineKey(role === 'user' ? 'seller' : 'user', counterpart.id)).then(Boolean),
    ]);
    const hasMore = records.length > pageSize;
    const messages = (hasMore ? records.slice(0, pageSize) : records).reverse();
    await Promise.all([
      clearUnseenCount(role, actorId, conversationId),
      prisma.participant.updateMany({
        where: role === 'user' ? { conversationId, userId: actorId } : { conversationId, sellerId: actorId },
        data: { lastSeenAt: new Date(), unreadCount: 0 },
      }),
    ]);
    return res.json({
      messages,
      [role === 'user' ? 'seller' : 'user']: { id: counterpart.id, name: counterpart.name, avatar: counterpartAvatar },
      isOnline: online,
      currentPage: page,
      hasMore,
    });
  } catch (error) {
    return next(error);
  }
};

/** Returns paginated messages to an authorized customer and clears their unseen count. */
export const getUserMessages = (req: Request, res: Response, next: NextFunction) =>
  getMessages(req, res, next, 'user');

/** Returns paginated messages to an authorized seller and clears their unseen count. */
export const getSellerMessages = (req: Request, res: Response, next: NextFunction) =>
  getMessages(req, res, next, 'seller');
