import Autocomplete from '../components/Autocomplete';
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
    const [organism, setOrganism] = useState('');
  const [abx, setAbx] = useState([]);
    const [descValue, setDescValue] = useState('');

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
            setOrganism(d.result?.culture?.organism || '');
      setAbx(d.result?.culture?.antibiotics || []);
            setDescValue(d.result?.descriptiveValue || '');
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
  const isAdmin = ['super_admin', 'technician'].includes(user.role);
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
      const saveCulture = () =>
    run(async () => {
      await api.put(`/results/${id}/culture-draft`, {
        organism,
        antibiotics: abx.filter((a) => a.name.trim()),
        comment,
      });
    }, 'Draft saved');
      const saveDescriptive = () =>
    run(async () => {
      await api.put(`/results/${id}/descriptive-draft`, { value: descValue, comment });
    }, 'Draft saved');

  const finalize = () => {
    if (!window.confirm('Finalize this result? It will be locked.')) return;
    run(async () => {
      const { data: d } = await api.post(`/results/${id}/finalize`);
      setMessage(
        d.reportSubmitted
          ? 'Result finalized. All tests done: report sent to Super Admin.'
          : 'Result finalized. Waiting for the other tests of this order.'
      );
    }, '');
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

      {type === 'culture' && (
        <div className="card">
          <label style={{ color: 'var(--muted)', fontSize: 13 }}>Organism</label>
          <div style={{ display: 'flex', marginBottom: 14 }}>
            <Autocomplete
              kind="organism"
              value={organism}
              onChange={setOrganism}
              placeholder='Type to search, or "No growth"'
              disabled={locked}
            />
          </div>

          <label style={{ color: 'var(--muted)', fontSize: 13 }}>Antibiotics</label>
          {abx.map((a, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, margin: '6px 0', flexWrap: 'wrap' }}>
              <Autocomplete
                kind="antibiotic"
                value={a.name}
                onChange={(name) => setAbx((l) => l.map((x, j) => (j === i ? { ...x, name } : x)))}
                placeholder="Antibiotic"
                disabled={locked}
              />
              <select
                disabled={locked}
                value={a.interpretation}
                onChange={(e) =>
                  setAbx((l) => l.map((x, j) => (j === i ? { ...x, interpretation: e.target.value } : x)))
                }
              >
                <option value="S">S</option>
                <option value="I">I</option>
                <option value="R">R</option>
              </select>
              {!locked && (
                <button onClick={() => setAbx((l) => l.filter((_, j) => j !== i))}>Remove</button>
              )}
            </div>
          ))}
          {!locked && (
            <button onClick={() => setAbx((l) => [...l, { name: '', interpretation: 'S' }])}>
              + Add antibiotic
            </button>
          )}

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
                <button onClick={saveCulture} disabled={busy}>Save draft</button>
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

      {type === 'descriptive' && (
        <div className="card">
          <label style={{ color: 'var(--muted)', fontSize: 13 }}>Result</label>
          <div style={{ marginBottom: 12 }}>
            <select
              disabled={locked}
              value={descValue}
              onChange={(e) => setDescValue(e.target.value)}
              style={{ width: '100%' }}
            >
              <option value="">Select a result</option>
              {data.allowedValues.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>

          <textarea
            placeholder="Comment (optional)"
            disabled={locked}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            style={{ width: '100%' }}
            rows={2}
          />

          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            {!locked && (
              <>
                <button onClick={saveDescriptive} disabled={busy || !descValue}>Save draft</button>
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
    </div>
  );
}
