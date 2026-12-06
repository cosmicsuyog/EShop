'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

type LogType = 'success' | 'error' | 'warning' | 'info' | 'debug';
type LogItem = { type: LogType; message: string; timestamp: string; source: string };
const colors: Record<LogType, string> = { success: '#4ade80', error: '#f87171', warning: '#facc15', info: '#60a5fa', debug: '#94a3b8' };

export default function LoggersPage() {
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [filter, setFilter] = useState<LogType | 'all'>('all');
  const terminal = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let delay = 500;
    const connect = () => {
      const uri = process.env.NEXT_PUBLIC_SOCKET_URI || 'ws://localhost:6008/ws';
      const socket = new WebSocket(uri);
      socket.onopen = () => { delay = 500; };
      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as Partial<LogItem>;
          if (!parsed.message || !parsed.timestamp || !parsed.type) return;
          const item: LogItem = { type: parsed.type as LogType, message: parsed.message, timestamp: parsed.timestamp, source: parsed.source || 'unknown' };
          setLogs((current) => [...current, item].slice(-1000));
        } catch { /* Ignore malformed log payloads. */ }
      };
      socket.onclose = () => { if (!stopped) { retry = setTimeout(connect, delay); delay = Math.min(delay * 2, 10_000); } };
      return socket;
    };
    const socket = connect();
    return () => { stopped = true; if (retry) clearTimeout(retry); socket.close(); };
  }, []);

  useEffect(() => { if (terminal.current) terminal.current.scrollTop = terminal.current.scrollHeight; }, [logs]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches('input,textarea,select,[contenteditable="true"]')) return;
      const filters: Record<string, LogType | 'all'> = { '0': 'all', '1': 'error', '2': 'success', '3': 'warning', '4': 'info', '5': 'debug' };
      if (filters[event.key]) setFilter(filters[event.key]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const visible = useMemo(() => filter === 'all' ? logs : logs.filter((log) => log.type === filter), [filter, logs]);
  const download = () => {
    const text = logs.map((log) => `[${log.timestamp}] [${log.type}] [${log.source}] ${log.message}`).join('\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'eshop-logs.log'; anchor.click(); URL.revokeObjectURL(url);
  };
  return <section className="admin-logs-page">
    <div className="admin-page-head"><div><p className="admin-muted">OPERATIONS</p><h1>Application Logs</h1><p className="admin-muted">Live service events from the authenticated logger stream.</p></div><button className="admin-button" onClick={download} type="button">Download logs</button></div>
    <div className="admin-logs-toolbar"><span>Filter</span>{(['all', 'error', 'success', 'warning', 'info', 'debug'] as const).map((item) => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)} type="button">{item}</button>)}</div>
    <div className="admin-log-hints">Shortcuts: 0 all · 1 error · 2 success · 3 warning · 4 info · 5 debug</div>
    <div className="admin-log-terminal" ref={terminal}>{visible.length === 0 ? <p className="admin-muted">Waiting for logs… Restart the backend if the stream remains empty.</p> : visible.map((log, index) => <div className="admin-log-line" key={`${log.timestamp}-${index}`}><time>{new Date(log.timestamp).toLocaleTimeString()}</time><strong style={{ color: colors[log.type] }}>{log.type}</strong><span className="admin-log-source">{log.source}</span><span>{log.message}</span></div>)}</div>
  </section>;
}
