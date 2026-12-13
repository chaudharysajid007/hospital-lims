import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';

const DEPARTMENTS = ['', 'hematology', 'biochemistry', 'special_chemistry', 'microbiology', 'serology'];

const fmtTime = (d) =>
  new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Karachi', hour12: false });

export default function TodayProcessed() {
  const [date, setDate] = useState('');
  const [dept, setDept] = useState('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [shownDate, setShownDate] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (date) params.date = date;
      if (dept) params.department = dept;
      if (q.trim()) params.q = q.trim();
      const { data } = await api.get('/processed', { params });
      setRows(data.processed);
      setShownDate(data.date);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load list');
    } finally {
      setLoading(false);
    }
  }, [date, dept, q]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Today Processed</h2>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select value={dept} onChange={(e) => setDept(e.target.value)}>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d ? d.replace(/_/g, ' ') : 'All departments'}
            </option>
          ))}
        </select>
        <input
          style={{ flex: 1, minWidth: 160 }}
          placeholder="Search patient or order"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <p style={{ color: 'var(--muted)', margin: '0 0 8px' }}>
        {shownDate} · {rows.length} processed
      </p>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}

      <div className="card">
        {loading && <p style={{ margin: 0 }}>Loading...</p>}
        {!loading && rows.length === 0 && <p style={{ margin: 0 }}>Nothing processed on this date.</p>}
        {rows.map((r) => (
          <div
            key={r.resultId}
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
              <strong>{r.test}</strong>
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>
                {r.patient.name} ({r.patient.patientId}) · {r.orderId} ·{' '}
                {r.department.replace(/_/g, ' ')} · {r.specimenType}
              </div>
              <div style={{ color: 'var(--muted)', fontSize: 12 }}>
                Entered by {r.enteredBy} · finalized by {r.finalizedBy} at {fmtTime(r.finalizedAt)}
              </div>
            </div>
            <StatusBadge status={r.sentBack ? 'sent_back' : r.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
