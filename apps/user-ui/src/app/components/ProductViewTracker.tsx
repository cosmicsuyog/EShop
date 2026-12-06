'use client';

import { useEffect, useRef } from 'react';
import { sendKafkaEvent } from '../actions/trackUser';
import { useAuth } from './AuthProvider';
import { useDeviceTracking } from '../hooks/useDeviceTracking';
import { useLocationTracking } from '../hooks/useLocationTracking';

type ProductViewTrackerProps = {
  productId: string;
  shopId?: string;
};

export function ProductViewTracker({ productId, shopId }: ProductViewTrackerProps) {
  const tracked = useRef(false);
  const { user, status } = useAuth();
  const device = useDeviceTracking();
  const location = useLocationTracking();

  useEffect(() => {
    if (tracked.current || status !== 'authenticated' || !user || !device.osName) return;
    tracked.current = true;
    void sendKafkaEvent({
      productId,
      shopId,
      action: 'product_view',
      device: [device.deviceType, device.osName, device.browserName].filter(Boolean).join(' / '),
      country: location.country,
      city: location.city,
    }).catch(() => undefined);
  }, [device, location, productId, shopId, status, user]);

  return null;
}
