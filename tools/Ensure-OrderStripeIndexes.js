// Run only on the isolated development database after Prisma db push.
// Optional external IDs need partial unique indexes so pending orders can coexist.
if (db.getName() !== 'eshop_development' || db.hello().setName !== 'eshop-dev') {
  throw new Error('Expected the isolated EShop development replica set');
}

for (const [collectionName, field] of [
  ['orders', 'stripeSessionId'],
  ['orders', 'paymentIntentId'],
  ['orderTransfers', 'stripeTransferId'],
]) {
  const collection = db.getCollection(collectionName);
  const name = `${collectionName}_${field}_partial_unique`;
  const existing = collection.getIndexes().find((entry) => entry.name === name);
  if (existing) {
    if (!existing.unique || existing.key[field] !== 1 || !existing.partialFilterExpression) {
      throw new Error(`Unexpected ${name} index definition`);
    }
    continue;
  }
  collection.createIndex({ [field]: 1 }, {
    name,
    unique: true,
    partialFilterExpression: { [field]: { $type: 'string' } },
  });
}
print('Order Stripe IDs have partial unique indexes.');
