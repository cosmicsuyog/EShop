import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/index.js';

const databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl.includes('127.0.0.1:27018') || !databaseUrl.includes('eshop_development') || !databaseUrl.includes('replicaSet=eshop-dev')) {
  throw new Error('Refusing to repair chat data outside the local eshop_development database.');
}

const prisma = new PrismaClient();

try {
  const sellers = await prisma.sellers.findMany({ select: { id: true } });
  const sellerIds = sellers.map(({ id }) => id);
  const malformedParticipants = await prisma.participant.findMany({
    where: { sellerId: null, userId: { in: sellerIds } },
    select: { id: true, userId: true },
  });

  for (const participant of malformedParticipants) {
    await prisma.participant.update({
      where: { id: participant.id },
      data: { userId: null, sellerId: participant.userId },
    });
  }

  console.log(JSON.stringify({ repairedParticipants: malformedParticipants.length }));
} finally {
  await prisma.$disconnect();
}
