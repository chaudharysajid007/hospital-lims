import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const pickRange = (p, gender) => {
  if (gender === 'male' && (p.refLowMale != null || p.refHighMale != null))
    return [p.refLowMale, p.refHighMale];
  if (gender === 'female' && (p.refLowFemale != null || p.refHighFemale != null))
    return [p.refLowFemale, p.refHighFemale];
  return [p.refLow, p.refHigh];
};

const rangeText = ([lo, hi]) => {
  if (lo != null && hi != null) return `${lo} - ${hi}`;
  if (lo != null) return `>= ${lo}`;
  if (hi != null) return `<= ${hi}`;
  return '-';
};

export default function ResultWorkspace() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [values, setValues] = useState({});
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: d } = await api.get(`/queue/${id}`);
      setData(d);
      const v = {};
      (d.result?.numericValues || []).forEach((n) => {
        v[n.name] = String(n.value);
      });
      setValues(v);
      setComment(d.result?.comment || '');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load test');
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (error && !data) return <p style={{ color: '#ef4444' }}>{error}</p>;
  if (!data) return <p>Loading...</p>;

  const { test, parameters, result } = data;
  const patient = test.order.patient;
  const type = test.testSnapshot.templateType;
  const isAdmin = user.role === 'admin' || user.role === 'super_admin';
  const locked = result?.status === 'final' || test.status === 'completed';
  const flags = Object.fromEntries((result?.numericValues || []).map((n) => [n.name, n.flag]));

  const run = async (fn, okMsg) => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await fn();
      setMessage(okMsg);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = () =>
    run(async () => {
      const list = Object.entries(values)
        .filter(([, v]) => v !== '')
        .map(([name, value]) => ({ name, value }));
      await api.put(`/results/${id}/draft`, { values: list, comment });
    }, 'Draft saved');

  const finalize = () => {
    if (!window.confirm('Finalize this result? It will be locked.')) return;
    run(() => api.post(`/results/${id}/finalize`), 'Result finalized');
  };

  const reopen = () => {
    const reason = window.prompt('Reason for reopening (required):');
    if (!reason || !reason.trim()) return;
    run(() => api.post(`/results/${id}/reopen`, { reason }), 'Result reopened');
  };

  return (
    <div>
      <button onClick={() => navigate('/workspace')} style={{ marginBottom: 12 }}>
        ← Back to workspace
      </button>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: 0 }}>{test.testSnapshot.name}</h3>
          <span style={{ display: 'flex', gap: 6 }}>
            <StatusBadge status={test.status} />
            {result && <StatusBadge status={result.status} />}
          </span>
        </div>
        <p style={{ margin: '8px 0 0' }}>
          {patient.name} · {patient.patientId} · {patient.age} / {patient.gender}
        </p>
        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
          {test.order.orderId} · {test.testSnapshot.specimenType}
          {test.startedBy && <> · started by {test.startedBy.name}</>}
        </p>
      </div>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      {message && <p style={{ color: '#22c55e' }}>{message}</p>}

      {type === 'numeric' && parameters.length === 0 && (
        <div className="card">
          No parameters are configured for this test yet. Only CBC has parameters so far.
        </div>
      )}

      {type === 'numeric' && parameters.length > 0 && (
        <div className="card">
          {parameters.map((p) => {
            const range = pickRange(p, patient.gender);
            const flag = flags[p.name];
            const abnormal = flag === 'high' || flag === 'low';
            const color = abnormal ? '#ef4444' : undefined;
            return (
              <div
                key={p.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 0',
                  borderBottom: '1px solid var(--border)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: '1 1 160px' }}>{p.name}</div>
                <input
                  type="number"
                  step="any"
                  disabled={locked}
                  style={{ width: 110, borderColor: color }}
                  value={values[p.name] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [p.name]: e.target.value }))}
                />
                <div style={{ width: 70, color: 'var(--muted)', fontSize: 13 }}>{p.unit}</div>
                <div style={{ width: 100, color: 'var(--muted)', fontSize: 13 }}>
                  {rangeText(range)}
                </div>
                <div style={{ width: 50, color, fontWeight: 600, fontSize: 12 }}>
                  {abnormal ? flag.toUpperCase() : ''}
                </div>
              </div>
            );
          })}

          <textarea
            placeholder="Comment (optional)"
            disabled={locked}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            style={{ width: '100%', marginTop: 12 }}
            rows={2}
          />

          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            {!locked && (
              <>
                <button onClick={saveDraft} disabled={busy}>Save draft</button>
                <button
                  onClick={finalize}
                  disabled={busy || !result}
                  style={{ background: 'var(--accent)', color: '#fff' }}
                >
                  Finalize
                </button>
              </>
            )}
            {locked && isAdmin && <button onClick={reopen} disabled={busy}>Reopen</button>}
            {locked && <span style={{ color: 'var(--muted)', alignSelf: 'center' }}>Locked</span>}
          </div>
        </div>
      )}

      {type !== 'numeric' && (
        <div className="card">The {type} form is coming in the next step.</div>
      )}
    </div>
  );
}
