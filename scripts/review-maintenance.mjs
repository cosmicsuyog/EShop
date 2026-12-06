export function requireLocalReviewDatabase(value = process.env.DATABASE_URL) {
  const url = new URL(value);
  if (url.protocol !== 'mongodb:' || url.host !== '127.0.0.1:27018' ||
      url.pathname !== '/eshop_development' || url.searchParams.get('replicaSet') !== 'eshop-dev') {
    throw new Error('Review maintenance requires the isolated local eshop-dev replica set.');
  }
}

export function summarizeRatings(rows) {
  const ratingDistribution = [0, 0, 0, 0, 0];
  let sum = 0;
  for (const { rating } of rows) {
    ratingDistribution[rating - 1]++;
    sum += rating;
  }
  const ratingAverage = rows.length ? sum / rows.length : 0;
  return { ratingAverage, ratingCount: rows.length, ratingDistribution, rattings: ratingAverage };
}
