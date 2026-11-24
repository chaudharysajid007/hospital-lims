import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const DEPARTMENTS = [
  '',
  'hematology',
  'biochemistry',
  'special_chemistry',
  'microbiology',
  'serology',
];

export default function WorkQueue() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dept, setDept] = useState('');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/queue', {
        params: dept ? { department: dept } : {},
      });
      setRows(data.queue);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load queue');
    } finally {
      setLoading(false);
    }
  }, [dept]);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (row) => {
    setError('');
    try {
      if (row.status === 'received') {
        await api.post(`/queue/${row._id}/open`);
      }
      navigate(`/workspace/${row._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not open test');
      load();
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Work Queue</h2>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        <select value={dept} onChange={(e) => setDept(e.target.value)}>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d ? d.replace(/_/g, ' ') : 'All departments'}
            </option>
          ))}
        </select>
        <button onClick={load} disabled={loading}>
          {loading ? '...' : 'Refresh'}
        </button>
        <span style={{ alignSelf: 'center', color: 'var(--muted)' }}>{rows.length} pending</span>
      </div>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}

      <div className="card">
        {rows.length === 0 && <p style={{ margin: 0 }}>Nothing in the queue.</p>}
        {rows.map((r) => {
          const mine = r.startedBy && r.startedBy._id === user.id;
          const taken = r.status === 'in_progress' && !mine;
          const isAdmin = user.role === 'admin' || user.role === 'super_admin';
          return (
            <div
              key={r._id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                padding: '10px 0',
                borderBottom: '1px solid var(--border)',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <strong>{r.testSnapshot.name}</strong>{' '}
                {r.order.priority === 'urgent' && <StatusBadge status="rejected" />}
                <div style={{ color: 'var(--muted)', fontSize: 13 }}>
                  {r.order.patient.name} ({r.order.patient.patientId}) · {r.order.orderId} ·{' '}
                  {r.testSnapshot.department.replace(/_/g, ' ')} · {r.testSnapshot.specimenType}
                </div>
                {taken && (
                  <div style={{ fontSize: 12, color: '#f59e0b' }}>
                    In progress by {r.startedBy?.name}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <StatusBadge status={r.status} />
                <button onClick={() => open(r)} disabled={taken && !isAdmin}>
                  {r.status === 'received' ? 'Open' : 'Continue'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
