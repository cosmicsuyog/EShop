'use client';

import { useMemo, type ReactNode } from 'react';

export type AdminRow = Record<string, unknown>;

export function SearchBar({ value, onChange, placeholder = 'Search...' }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <input className="admin-input admin-search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={placeholder} />;
}

const csvCell = (value: unknown) => {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function ExportCsvButton({ rows, columns, filename }: { rows: AdminRow[]; columns: Array<{ key: string; label: string }>; filename: string }) {
  const csv = useMemo(() => [columns.map((column) => csvCell(column.label)).join(','), ...rows.map((row) => columns.map((column) => csvCell(row[column.key])).join(','))].join('\n'), [columns, rows]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
  };
  return <button className="admin-button admin-button-secondary" type="button" onClick={download}>Export CSV</button>;
}

export function DataTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
