'use client';

import { UAParser } from 'ua-parser-js';
import { authApi } from '../lib/authApi';
import { getCachedLocation } from '../hooks/useLocationTracking';

export type UserActivityAction =
  | 'product_view'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'add_to_wishlist'
  | 'remove_from_wishlist'
  | 'purchase';

export type UserActivityEvent = {
  productId?: string;
  shopId?: string;
  action: UserActivityAction;
  device?: string;
  country?: string;
  city?: string;
};

const getDeviceLabel = () => {
  if (typeof navigator === 'undefined') return undefined;
  const result = UAParser(navigator.userAgent);
  return [result.device.type || 'desktop', result.os.name, result.browser.name]
    .filter(Boolean)
    .join(' / ')
    .slice(0, 120);
};

/** Queue one authenticated activity event without exposing Kafka credentials to the browser. */
export async function sendKafkaEvent(eventData: UserActivityEvent) {
  const cachedLocation = typeof window === 'undefined' ? null : getCachedLocation();
  await authApi.post('/api/user-events', {
    ...eventData,
    device: eventData.device ?? getDeviceLabel(),
    country: eventData.country ?? cachedLocation?.country,
    city: eventData.city ?? cachedLocation?.city,
  });
}
