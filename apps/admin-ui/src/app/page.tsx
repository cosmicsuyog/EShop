'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, getErrorMessage } from './lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [pending, setPending] = useState(false);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setPending(true); setError(''); try { await adminApi.post('/api/login-admin', { email, password }); router.push('/dashboard'); } catch (requestError) { setError(getErrorMessage(requestError)); } finally { setPending(false); } };
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}><form className="admin-card" style={{ width: '100%', maxWidth: 450, display: 'grid', gap: 16 }} onSubmit={submit}><h1>Welcome Admin</h1><label>Email<input className="admin-input" type="email" required placeholder="support@eshop.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input className="admin-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="admin-button" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Login'}</button>{error && <p className="admin-error" role="alert">{error}</p>}</form></main>;
}
