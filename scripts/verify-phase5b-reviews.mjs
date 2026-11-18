import { request, expect } from '@playwright/test';
import { fixtures } from './phase5b-fixtures.mjs';
const data = await fixtures();
const contexts = [];
const results = [];
const input = { rating: 5, title: 'Integration review', body: 'A real local API integration review.', displayName: 'Test customer', images: [] };
try {
  for (const user of data.users.slice(0, 14)) {
    const api = await request.newContext({ baseURL: 'http://localhost:8000', extraHTTPHeaders: { Origin: 'http://localhost:3000' } });
    const response = await api.post('/api/login-user', { data: { email: user.email, password: data.password } });
    expect(response.status(), await response.text()).toBe(200);
    contexts.push(api);
  }
  const path = `/product/api/products/${data.productId}/reviews`;
  for (let index = 0; index < 12; index++) {
    const api = contexts[index];
    const current = await (await api.get(path)).json();
    if (current.myReview) await api.delete(`/product/api/reviews/${current.myReview.id}`);
    const response = await api.post(path, { data: input });
    expect(response.status(), await response.text()).toBe(201);
  }
  const api = contexts[13];
  for (const query of ['?sort=recent', '?sort=helpful&rating=5', '?page=2&limit=10']) {
    const response = await api.get(path + query); expect(response.status()).toBe(200);
    const body = await response.json(); expect(body.items.length).toBeGreaterThan(0);
    results.push({ action: `GET ${query}`, status: response.status(), count: body.items.length });
  }
  const list = await (await contexts[0].get(path)).json();
  const id = list.myReview.id;
  for (const voted of [true, true, false, false]) {
    const response = await api.post(`/product/api/reviews/${id}/helpful`, { data: { voted } });
    expect(response.status()).toBe(200); const body = await response.json();
    expect(body.voted).toBe(voted); expect(body.helpfulCount).toBe(voted ? 1 : 0);
    results.push({ action: `helpful ${voted}`, status: 200 });
  }
  expect((await contexts[0].post(`/product/api/reviews/${id}/helpful`, { data: { voted: true } })).status()).toBe(400);
  expect((await api.put(`/product/api/reviews/${id}`, { data: input })).status()).toBe(403);
  expect((await api.delete(`/product/api/reviews/${id}`)).status()).toBe(403);
  for (const index of [1, 2, 3]) expect((await contexts[index].post(`/product/api/reviews/${id}/report`, { data: { reason: 'OTHER' } })).status()).toBe(201);
  expect((await contexts[1].post(`/product/api/reviews/${id}/report`, { data: { reason: 'OTHER' } })).status()).toBe(409);
  const hidden = await (await api.get(path)).json(); expect(hidden.summary.count).toBe(11);
  const edit = await contexts[0].put(`/product/api/reviews/${id}`, { data: { ...input, rating: 2 } }); expect(edit.status()).toBe(200);
  const removed = await contexts[0].delete(`/product/api/reviews/${id}`); expect(removed.status()).toBe(200);
  results.push({ action: 'create/edit/delete', status: '201/200/200' }, { action: 'self-vote/non-owner/report duplicate/auto-hide', status: '400/403/409; summary 11' });
  console.log(JSON.stringify(results, null, 2));
} finally { await Promise.all(contexts.map(context => context.dispose())); }
