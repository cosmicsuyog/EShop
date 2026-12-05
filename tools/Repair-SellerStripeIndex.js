// Run with mongosh against the isolated development database after Prisma db push.
// Prisma's optional @unique field needs a partial index in MongoDB to allow
// multiple sellers that have not connected Stripe yet.
if (db.getName() !== 'eshop_development') throw new Error('Expected local development database');
const collection = db.getCollection('sellers');
const index = collection.getIndexes().find((entry) => entry.name === 'sellers_stripeId_key');
if (index && (!index.unique || Object.keys(index.key).join() !== 'stripeId')) {
  throw new Error('Unexpected index definition');
}
if (!index?.partialFilterExpression) {
  if (index) collection.dropIndex('sellers_stripeId_key');
  collection.createIndex({ stripeId: 1 }, {
    name: 'sellers_stripeId_key', unique: true,
    partialFilterExpression: { stripeId: { $type: 'string' } },
  });
}
print('Seller Stripe index allows unconnected sellers and preserves assigned ID uniqueness.');
