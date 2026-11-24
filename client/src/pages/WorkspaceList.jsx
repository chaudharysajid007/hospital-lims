import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';

const TABS = ['pending', 'processing', 'completed'];
const DEPARTMENTS = ['', 'hematology', 'biochemistry', 'special_chemistry', 'microbiology', 'serology'];

export default function WorkspaceList() {
  const navigate = useNavigate();
  const [group, setGroup] = useState('processing');
  const [dept, setDept] = useState('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { group };
      if (dept) params.department = dept;
      if (q.trim()) params.q = q.trim();
      const { data } = await api.get('/queue/workspace/list', { params });
      setRows(data.rows);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load list');
    } finally {
      setLoading(false);
    }
  }, [group, dept, q]);

  useEffect(() => {
    load();
  }, [load]);

  const openRow = async (r) => {
    setError('');
    try {
      if (r.status === 'received') await api.post(`/queue/${r._id}/open`);
      navigate(`/workspace/${r._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not open test');
      load();
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Result Workspace</h2>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setGroup(t)}
            style={group === t ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : {}}
          >
            {t}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        <input
          style={{ flex: 1, minWidth: 180 }}
          placeholder="Search patient, order or test"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select value={dept} onChange={(e) => setDept(e.target.value)}>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d ? d.replace(/_/g, ' ') : 'All departments'}
            </option>
          ))}
        </select>
      </div>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}

      <div className="card">
        {loading && <p style={{ margin: 0 }}>Loading...</p>}
        {!loading && rows.length === 0 && <p style={{ margin: 0 }}>Nothing here.</p>}
        {rows.map((r) => (
          <div
            key={r._id}
            onClick={() => openRow(r)}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              padding: '10px 0',
              borderBottom: '1px solid var(--border)',
              cursor: 'pointer',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <strong>{r.testSnapshot.name}</strong>{' '}
              {r.order.priority === 'urgent' && <StatusBadge status="rejected" />}
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>
                {r.order.patient.name} ({r.order.patient.patientId}) · {r.order.orderId} ·{' '}
                {r.testSnapshot.department.replace(/_/g, ' ')}
              </div>
            </div>
            <StatusBadge status={r.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
