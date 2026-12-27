import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import Autocomplete from '../components/Autocomplete';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { readBackup, writeBackup, dropBackup } from '../utils/draftBackup';

const pickRange = (p, gender) => {
  if (gender === 'male' && (p.refLowMale != null || p.refHighMale != null))
    return [p.refLowMale, p.refHighMale];
  if (gender === 'female' && (p.refLowFemale != null || p.refHighFemale != null))
    return [p.refLowFemale, p.refHighFemale];
  const m = p.refLowMale != null || p.refHighMale != null;
  const f = p.refLowFemale != null || p.refHighFemale != null;
  if (p.refLow == null && p.refHigh == null && (m || f)) {
    // Gender "other": combined male and female range
    if (!m || !f) return [null, null, true];
    const lo = p.refLowMale != null && p.refLowFemale != null ? Math.min(p.refLowMale, p.refLowFemale) : null;
    const hi = p.refHighMale != null && p.refHighFemale != null ? Math.max(p.refHighMale, p.refHighFemale) : null;
    return [lo, hi, true];
  }
  return [p.refLow, p.refHigh];
};

const rangeText = ([lo, hi, bySex]) => {
  let t = '-';
  if (lo != null && hi != null) t = lo < 0 ? `${lo} to ${hi}` : `${lo} - ${hi}`;
  else if (lo != null) t = `>= ${lo}`;
  else if (hi != null) t = `<= ${hi}`;
  if (!bySex) return t;
  return t === '-' ? 'Depends on sex' : `${t} (by sex)`;
};

// A child range from the server, with the age group it is for
const childRangeText = (c) => {
  const t = rangeText([c.low, c.high]);
  return t === '-' ? `(${c.label})` : `${t} (${c.label})`;
};

export default function ResultWorkspace() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { confirm, prompt } = useDialog();
  const [data, setData] = useState(null);
  const [values, setValues] = useState({});
  const [comment, setComment] = useState('');
  const [organism, setOrganism] = useState('');
  const [abx, setAbx] = useState([]);
  const [descValue, setDescValue] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [techs, setTechs] = useState([]);
  const [handTo, setHandTo] = useState('');
  // What the server has, as text, so we can tell when the screen has unsaved changes
  const [savedText, setSavedText] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data: d } = await api.get(`/queue/${id}`);
      const v = {};
      [...(d.result?.numericValues || []), ...(d.result?.mixedValues || [])].forEach((n) => {
        v[n.name] = String(n.value);
      });
      let s = {
        values: v,
        comment: d.result?.comment || '',
        organism: d.result?.culture?.organism || '',
        abx: d.result?.culture?.antibiotics || [],
        descValue: d.result?.descriptiveValue || '',
      };
      const serverText = JSON.stringify(s);

      // Values typed before the login ran out come back, if nobody changed the result since
      const backup = readBackup(user.id, id);
      const open = d.result?.status !== 'final' && d.test.status === 'in_progress';
      if (backup && open && backup.version === (d.result ? d.result.__v : null)) {
        s = backup.state;
        setMessage('Your values from before you were logged out are back. They are not saved yet: check them and save.');
      } else if (backup) {
        dropBackup(user.id, id);
        if (open) setError('Someone changed this result while you were logged out, so your unsaved values were not put back.');
      }

      setSavedText(serverText);
      setData(d);
      setValues(s.values);
      setComment(s.comment);
      setOrganism(s.organism);
      setAbx(s.abx);
      setDescValue(s.descValue);
      if (user.role === 'super_admin') {
        const { data: u } = await api.get('/users');
        setTechs(u.users.filter((x) => x.role === 'technician' && x.isActive));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load test');
    }
  }, [id, user.role, user.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep unsaved changes in this tab, so they survive being sent to the login page
  useEffect(() => {
    if (!data || savedText === null) return;
    const state = { values, comment, organism, abx, descValue };
    const open = data.result?.status !== 'final' && data.test.status === 'in_progress';
    if (open && JSON.stringify(state) !== savedText) {
      writeBackup(user.id, id, { version: data.result ? data.result.__v : null, state });
    } else {
      dropBackup(user.id, id);
    }
  }, [data, savedText, values, comment, organism, abx, descValue, user.id, id]);

  if (error && !data) return <p style={{ color: '#ef4444' }}>{error}</p>;
  if (!data) return <p>Loading...</p>;

  const { test, parameters, result } = data;
  const patient = test.order.patient;
  const type = test.testSnapshot.templateType;
  const canReopen = ['super_admin', 'technician'].includes(user.role);
  const locked = result?.status === 'final' || test.status === 'completed';
  const savedLines = [...(result?.numericValues || []), ...(result?.mixedValues || [])];
  const flags = Object.fromEntries(savedLines.map((n) => [n.name, n.flag]));
  const crits = Object.fromEntries((result?.numericValues || []).map((n) => [n.name, n.critical]));
  const anyCritical = Object.values(crits).some((c) => c === 'low' || c === 'high');
  const notDone = new Set(locked ? (result?.notDone || []).map((n) => n.name) : []);
  // Yes/no tests: an answer outside the normal list (like Reactive) shows in red.
  // A final result keeps the flag it was saved with.
  const normalAnswers = data.normalValues || [];
  const descAbnormal =
    locked && result?.descriptiveFlag
      ? result.descriptiveFlag === 'abnormal'
      : Boolean(descValue) && normalAnswers.length > 0 && !normalAnswers.includes(descValue);

  // The version of the result this page loaded. The server refuses a save if someone changed it since.
  const version = result ? result.__v : null;

  const run = async (fn, okMsg) => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const custom = await fn();
      dropBackup(user.id, id);
      setMessage(typeof custom === 'string' ? custom : okMsg);
      await load();
    } catch (err) {
      // Someone else saved first: show their values, then the message
      if (err.response?.status === 409 && err.response.data?.code === 'STALE') await load();
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const saveNumeric = () =>
    run(async () => {
      const list = Object.entries(values)
        .filter(([, v]) => v !== '')
        .map(([name, value]) => ({ name, value }));
      await api.put(`/results/${id}/draft`, { values: list, comment, version });
    }, 'Draft saved');

  const saveCulture = () =>
    run(async () => {
      await api.put(`/results/${id}/culture-draft`, {
        organism,
        antibiotics: abx.filter((a) => a.name.trim()),
        comment,
        version,
      });
    }, 'Draft saved');

  const mixedList = () =>
    Object.entries(values)
      .filter(([, v]) => String(v).trim() !== '')
      .map(([name, value]) => ({ name, value }));

  const saveMixed = () =>
    run(async () => {
      await api.put(`/results/${id}/mixed-draft`, { values: mixedList(), comment, version });
    }, 'Draft saved');

  const saveDescriptive = () =>
    run(async () => {
      await api.put(`/results/${id}/descriptive-draft`, { value: descValue, comment, version });
    }, 'Draft saved');

  // Saves whatever is currently on the screen, so Finalize never uses old saved values.
  // Returns the new version, so Finalize can say which version it is locking.
  const persistDraft = async () => {
    let r;
    if (type === 'numeric') {
      const list = Object.entries(values)
        .filter(([, v]) => v !== '')
        .map(([name, value]) => ({ name, value }));
      r = await api.put(`/results/${id}/draft`, { values: list, comment, version });
    } else if (type === 'mixed') {
      r = await api.put(`/results/${id}/mixed-draft`, { values: mixedList(), comment, version });
    } else if (type === 'culture') {
      r = await api.put(`/results/${id}/culture-draft`, {
        organism,
        antibiotics: abx.filter((a) => a.name.trim()),
        comment,
        version,
      });
    } else {
      r = await api.put(`/results/${id}/descriptive-draft`, { value: descValue, comment, version });
    }
    return r.data.result.__v;
  };

  const finalize = async () => {
    const ok = await confirm('This result will be locked after finalizing.', {
      title: 'Finalize result',
      okText: 'Finalize',
    });
    if (!ok) return;
    run(async () => {
      const saved = await persistDraft();
      let d;
      try {
        ({ data: d } = await api.post(`/results/${id}/finalize`, { version: saved }));
      } catch (err) {
        const info = err.response?.data;
        if (err.response?.status === 409 && info?.code === 'PARTIAL') {
          const names = (info.missing || []).map((m) => (typeof m === 'string' ? m : m.name)).join(', ');
          const go = await confirm('These parameters have no value and will stay empty: ' + names + '. Finalize anyway?', {
            title: 'Some parameters are empty',
            okText: 'Finalize anyway',
          });
          if (!go) return 'Finalize cancelled';
          ({ data: d } = await api.post(`/results/${id}/finalize`, { confirmPartial: true, version: saved }));
        } else {
          throw err;
        }
      }
      return d.reportSubmitted
        ? 'Result finalized. All tests done: report sent to Super Admin.'
        : 'Result finalized. Waiting for the other tests of this order.';
    }, 'Result finalized');
  };

  const reopen = async () => {
    const reason = await prompt('Why do you need to reopen this result?', {
      title: 'Reopen result',
      placeholder: 'Reason (required)',
      okText: 'Reopen',
    });
    if (!reason) return;
    run(() => api.post(`/results/${id}/reopen`, { reason }), 'Result reopened');
  };

  const handOver = async () => {
    const reason = await prompt('Why are you handing this test to another technician?', {
      title: 'Hand over test',
      placeholder: 'Reason (required)',
      okText: 'Hand over',
    });
    if (!reason) return;
    run(() => api.post(`/queue/${id}/handover`, { toUserId: handTo, reason }), 'Test handed over');
  };

  const actions = (saveFn, saveDisabled = false) => (
    <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
      {!locked && (
        <>
          <button onClick={saveFn} disabled={busy || saveDisabled}>Save draft</button>
          <button
            onClick={finalize}
            disabled={busy || !result}
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            Finalize
          </button>
        </>
      )}
      {locked && canReopen && <button onClick={reopen} disabled={busy}>Reopen</button>}
      {locked && <span style={{ color: 'var(--muted)', alignSelf: 'center' }}>Locked</span>}
    </div>
  );

  const commentBox = (
    <textarea
      placeholder="Comment (optional)"
      disabled={locked}
      value={comment}
      onChange={(e) => setComment(e.target.value)}
      style={{ width: '100%', marginTop: 12 }}
      rows={2}
    />
  );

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
          {patient.name} · {patient.patientId} · {data.ageText ?? patient.age} / {patient.gender}
        </p>
        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
          {test.order.orderId} · {test.testSnapshot.specimenType}
          {test.startedBy && <> · started by {test.startedBy.name}</>}
        </p>
      </div>

      {user.role === 'super_admin' && test.status === 'in_progress' && (
        <div className="card" style={{ marginBottom: 16, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Hand over to</span>
          <select value={handTo} onChange={(e) => setHandTo(e.target.value)}>
            <option value="">Pick a technician</option>
            {techs.filter((t) => t._id !== test.startedBy?._id).map((t) => (
              <option key={t._id} value={t._id}>{t.name}</option>
            ))}
          </select>
          <button onClick={handOver} disabled={busy || !handTo}>Hand over</button>
        </div>
      )}
      {(test.workHistory || []).map((h, i) => (
        <p key={i} style={{ color: 'var(--muted)', fontSize: 13, margin: '0 0 8px' }}>
          {h.action === 'handed_over'
            ? `Handed over from ${h.from?.name || 'nobody'} to ${h.to?.name} by ${h.by?.name}`
            : `Put back in the queue from ${h.from?.name || 'nobody'} by ${h.by?.name}`}
          {` on ${new Date(h.at).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', hour12: false })}: ${h.reason}`}
        </p>
      ))}

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      {message && <p style={{ color: '#22c55e' }}>{message}</p>}

      {type === 'numeric' && parameters.length === 0 && (
        <div className="card">No parameters are configured for this test yet.</div>
      )}

      {type === 'numeric' && parameters.length > 0 && (
        <div className="card">
          {anyCritical && (
            <p style={{ color: '#b91c1c', fontWeight: 700, margin: '0 0 8px' }}>
              Critical result. Tell the doctor at once.
            </p>
          )}
          {parameters.map((p) => {
            const child = data.ageRefs?.[p.name];
            const flag = flags[p.name];
            const crit = crits[p.name] === 'low' || crits[p.name] === 'high' ? crits[p.name] : '';
            const abnormal = flag === 'high' || flag === 'low';
            const color = crit ? '#b91c1c' : abnormal ? '#ef4444' : undefined;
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
                  placeholder={notDone.has(p.name) ? 'Not done' : undefined}
                  style={{ width: 110, borderColor: color }}
                  value={values[p.name] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [p.name]: e.target.value }))}
                />
                <div style={{ width: 70, color: 'var(--muted)', fontSize: 13 }}>{p.unit}</div>
                <div style={{ width: 100, color: 'var(--muted)', fontSize: 13 }}>
                  {child ? childRangeText(child) : rangeText(pickRange(p, patient.gender))}
                </div>
                <div style={{ minWidth: 50, color, fontWeight: crit ? 700 : 600, fontSize: 12 }}>
                  {crit ? `CRITICAL ${crit.toUpperCase()}` : abnormal ? flag.toUpperCase() : ''}
                </div>
              </div>
            );
          })}
          {commentBox}
          {actions(saveNumeric)}
        </div>
      )}

      {type === 'mixed' && (data.fields || []).length === 0 && (
        <div className="card">No fields are configured for this test yet.</div>
      )}

      {type === 'mixed' && (data.fields || []).length > 0 && (
        <div className="card">
          {data.fields.map((f, i) => {
            const flag = flags[f.name];
            const bad = flag === 'high' || flag === 'low' || flag === 'abnormal';
            const color = bad ? '#ef4444' : undefined;
            const ref =
              f.kind === 'number'
                ? f.refLow != null || f.refHigh != null
                  ? rangeText([f.refLow, f.refHigh])
                  : f.refText || '-'
                : f.refText || (f.normal || []).join(', ') || '-';
            const value = values[f.name] ?? '';
            const set = (x) => setValues((v) => ({ ...v, [f.name]: x }));
            // A pick saved before the list changed (like 4-6): still shown, but it has to be picked again
            const oldPick = f.kind === 'choice' && value !== '' && !(f.options || []).includes(value);
            return (
              <div key={f.name}>
                {f.section && f.section !== data.fields[i - 1]?.section && (
                  <div style={{ fontWeight: 700, marginTop: i ? 14 : 0, color: 'var(--muted)', fontSize: 13 }}>
                    {f.section.toUpperCase()}
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 0',
                    borderBottom: '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: '1 1 160px' }}>{f.name}</div>
                  {f.kind === 'number' && (
                    <input
                      type="number"
                      step="any"
                      disabled={locked}
                      placeholder={notDone.has(f.name) ? 'Not done' : undefined}
                      style={{ width: 140, borderColor: color }}
                      value={value}
                      onChange={(e) => set(e.target.value)}
                    />
                  )}
                  {f.kind === 'choice' && (
                    <select disabled={locked} style={{ width: 140, borderColor: color }} value={value} onChange={(e) => set(e.target.value)}>
                      <option value="">{notDone.has(f.name) ? 'Not done' : 'Select'}</option>
                      {(f.options || []).map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                      {oldPick && <option value={value}>{value} (old choice)</option>}
                    </select>
                  )}
                  {f.kind === 'text' && (
                    <input
                      type="text"
                      maxLength={200}
                      disabled={locked}
                      placeholder={notDone.has(f.name) ? 'Not done' : undefined}
                      style={{ width: 220 }}
                      value={value}
                      onChange={(e) => set(e.target.value)}
                    />
                  )}
                  <div style={{ width: 50, color: 'var(--muted)', fontSize: 13 }}>{f.unit}</div>
                  <div style={{ width: 120, color: 'var(--muted)', fontSize: 13 }}>{ref}</div>
                  <div style={{ minWidth: 50, color, fontWeight: 600, fontSize: 12 }}>
                    {bad ? flag.toUpperCase() : ''}
                  </div>
                  {oldPick && !locked && (
                    <div style={{ flexBasis: '100%', color: '#ef4444', fontSize: 13 }}>
                      {value} is no longer a choice. Pick again before you save.
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {commentBox}
          {actions(saveMixed)}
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
          {commentBox}
          {actions(saveCulture)}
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
              style={{ width: '100%', borderColor: descAbnormal ? '#ef4444' : undefined }}
            >
              <option value="">Select a result</option>
              {data.allowedValues.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
            {descAbnormal && (
              <div style={{ color: '#ef4444', fontWeight: 600, fontSize: 13, marginTop: 6 }}>
                ABNORMAL. This prints in red on the report.
              </div>
            )}
          </div>
          {commentBox}
          {actions(saveDescriptive, !descValue)}
        </div>
      )}
    </div>
  );
}