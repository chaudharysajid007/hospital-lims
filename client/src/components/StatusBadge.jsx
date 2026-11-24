const COLORS = {
  ordered: '#8a8a8a',
  received: '#3b82f6',
  rejected: '#ef4444',
  partially_rejected: '#ef4444',
  in_progress: '#f59e0b',
  completed: '#22c55e',
  draft: '#f59e0b',
  final: '#22c55e',
  under_validation: '#f59e0b',
  approved: '#22c55e',
};

export default function StatusBadge({ status }) {
  const color = COLORS[status] || '#8a8a8a';
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 10px',
        borderRadius: 999,
        fontSize: 12,
        color,
        border: `1px solid ${color}`,
        whiteSpace: 'nowrap',
      }}
    >
      {String(status).replace(/_/g, ' ')}
    </span>
  );
}
