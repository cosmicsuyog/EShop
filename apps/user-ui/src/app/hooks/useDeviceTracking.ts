'use client';

import { useEffect, useState } from 'react';
import { UAParser } from 'ua-parser-js';

export type UserDevice = {
  deviceType: string;
  osName: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
};

const EMPTY_DEVICE: UserDevice = {
  deviceType: '',
  osName: '',
  osVersion: '',
  browserName: '',
  browserVersion: '',
};

export const useDeviceTracking = (): UserDevice => {
  const [device, setDevice] = useState<UserDevice>(EMPTY_DEVICE);

  useEffect(() => {
    const result = UAParser(navigator.userAgent);

    setDevice({
      deviceType: result.device.type || 'desktop',
      osName: result.os.name || 'unknown',
      osVersion: result.os.version || 'unknown',
      browserName: result.browser.name || 'unknown',
      browserVersion: result.browser.version || 'unknown',
    });
  }, []);

  return device;
};

