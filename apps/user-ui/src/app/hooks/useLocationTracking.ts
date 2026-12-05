'use client';

import { useEffect, useState } from 'react';

export type UserLocation = {
  country: string;
  city: string;
};

type CachedUserLocation = UserLocation & {
  expiresAt: number;
};

type IpApiResponse = {
  status?: string;
  message?: string;
  country?: string;
  city?: string;
};

const LOCATION_CACHE_KEY = 'eshop:user-location';
const LOCATION_CACHE_DURATION_MS = 20 * 24 * 60 * 60 * 1000;
const LOCATION_API_URL =
  'http://ip-api.com/json/?fields=status,message,country,city';
const EMPTY_LOCATION: UserLocation = { country: '', city: '' };

const readCachedLocation = (): UserLocation | null => {
  try {
    const storedValue = window.localStorage.getItem(LOCATION_CACHE_KEY);

    if (!storedValue) {
      return null;
    }

    const parsedValue: unknown = JSON.parse(storedValue);

    if (
      typeof parsedValue !== 'object' ||
      parsedValue === null ||
      !('country' in parsedValue) ||
      !('city' in parsedValue) ||
      !('expiresAt' in parsedValue) ||
      typeof parsedValue.country !== 'string' ||
      typeof parsedValue.city !== 'string' ||
      typeof parsedValue.expiresAt !== 'number'
    ) {
      window.localStorage.removeItem(LOCATION_CACHE_KEY);
      return null;
    }

    if (parsedValue.expiresAt <= Date.now()) {
      window.localStorage.removeItem(LOCATION_CACHE_KEY);
      return null;
    }

    return {
      country: parsedValue.country,
      city: parsedValue.city,
    };
  } catch {
    return null;
  }
};

/** Read the optional location cache without triggering a network request. */
export const getCachedLocation = (): UserLocation | null => readCachedLocation();

export const useLocationTracking = (): UserLocation => {
  const [location, setLocation] = useState<UserLocation>(EMPTY_LOCATION);

  useEffect(() => {
    const cachedLocation = readCachedLocation();

    if (cachedLocation) {
      setLocation(cachedLocation);
      return;
    }

    const abortController = new AbortController();

    const loadLocation = async () => {
      try {
        const response = await fetch(LOCATION_API_URL, {
          signal: abortController.signal,
        });

        if (!response.ok) {
          throw new Error(`Location request failed with HTTP ${response.status}`);
        }

        const data = (await response.json()) as IpApiResponse;

        if (data.status !== 'success' || !data.country || !data.city) {
          throw new Error(data.message || 'Location response was incomplete');
        }

        const nextLocation: UserLocation = {
          country: data.country,
          city: data.city,
        };
        const cachedValue: CachedUserLocation = {
          ...nextLocation,
          expiresAt: Date.now() + LOCATION_CACHE_DURATION_MS,
        };

        window.localStorage.setItem(
          LOCATION_CACHE_KEY,
          JSON.stringify(cachedValue),
        );
        setLocation(nextLocation);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }

        // Location tracking is optional and must not interrupt the storefront.
        console.warn('Unable to determine the visitor location.', error);
      }
    };

    void loadLocation();

    return () => abortController.abort();
  }, []);

  return location;
};

