import type WebSocket from 'ws';

/** Connected, authenticated admin log viewers. */
export const clients = new Set<WebSocket>();
