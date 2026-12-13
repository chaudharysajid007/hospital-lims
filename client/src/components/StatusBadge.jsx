const STYLES = {
  ordered: { color: '#f59e0b', label: 'waiting for receiving' },
  received: { color: '#3b82f6', label: 'received' },
  partially_received: { color: '#3b82f6', label: 'partly received' },
  rejected: { color: '#ef4444', label: 'rejected' },
  partially_rejected: { color: '#ef4444', label: 'sample rejected' },
  in_progress: { color: '#f59e0b', label: 'in progress' },
  completed: { color: '#22c55e', label: 'completed' },
  draft: { color: '#f59e0b', label: 'draft' },
  final: { color: '#22c55e', label: 'final' },
  under_validation: { color: '#f59e0b', label: 'under validation' },
  approved: { color: '#22c55e', label: 'approved' },
  urgent: { color: '#ef4444', label: 'URGENT' },
  blocked: { color: '#ef4444', label: 'blocked' },
  owner: { color: '#8b5cf6', label: 'owner' },
  sent_back: { color: '#ef4444', label: 'sent back' },
};

export default function StatusBadge({ status }) {
  const s = STYLES[status] || { color: '#8a8a8a', label: String(status).replace(/_/g, ' ') };
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 10px',
        borderRadius: 999,
        fontSize: 12,
        color: s.color,
        border: `1px solid ${s.color}`,
        whiteSpace: 'nowrap',
      }}
    >
      {s.label}
    </span>
  );
}