const labels: Record<string, string> = {
  users: 'Users',
  sellers: 'Sellers',
  events: 'Events',
};

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const label = labels[section] ?? 'Admin section';
  return <><h1>{label}</h1><p style={{ color: '#94a3b8' }}>This section is ready for the next admin workflow.</p><section className="admin-card" style={{ marginTop: 20 }}><strong>{label}</strong><p style={{ color: '#94a3b8' }}>No data is available yet.</p></section></>;
}
