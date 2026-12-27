import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useDialog } from '../context/DialogContext';
import { ageLabel } from '../utils/age';

const EMPTY = { name: '', age: '', ageUnit: 'years', gender: 'male', phone: '', address: '' };

export default function NewOrder() {
  const { confirm } = useDialog();
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const location = useLocation();
  // A patient picked on the Home page comes in already selected
  const [patient, setPatient] = useState(location.state?.patient || null);
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [tests, setTests] = useState([]);
  const [selected, setSelected] = useState([]);
  const [priority, setPriority] = useState('routine');
  const [doctor, setDoctor] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [created, setCreated] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  // Forget the Home page's pick once it is used, so a refresh starts empty
  useEffect(() => {
    if (location.state?.patient) navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    api
      .get('/catalog/tests')
      .then(({ data }) => setTests(data.tests))
      .catch(() => setError('Could not load test list'));
  }, []);

  const search = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.get('/patients', { params: { q } });
      setFound(data.patients);
    } catch (err) {
      setError(err.response?.data?.message || 'Search failed');
    }
  };

  const register = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      const { data } = await api.post('/patients', { ...form, age: Number(form.age) });
      setPatient(data.patient);
      setShowForm(false);
      setForm(EMPTY);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not register patient');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (code) =>
    setSelected((s) => (s.includes(code) ? s.filter((c) => c !== code) : [...s, code]));

  const createOrder = async () => {
    setError('');
    if (!patient) return setError('Select or register a patient first');
    if (selected.length === 0) return setError('Select at least one test');

    const ok = await confirm(`Create order for ${patient.name} with ${selected.length} test(s)?`, {
      title: 'Create order',
      okText: 'Create',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const { data } = await api.post('/orders', {
        patientId: patient.patientId,
        testCodes: selected,
        priority,
        referringDoctor: doctor,
        clinicalNotes: notes,
      });
      setCreated(data.order.orderId);
      setSelected([]);
      setPatient(null);
      setFound(null);
      setQ('');
      setDoctor('');
      setNotes('');
      setPriority('routine');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create order');
    } finally {
      setBusy(false);
    }
  };

  const groups = tests.reduce((acc, t) => {
    (acc[t.department] = acc[t.department] || []).push(t);
    return acc;
  }, {});

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>New Order</h2>

      {created && (
        <div className="card" style={{ marginBottom: 16, borderColor: '#22c55e' }}>
          Order created: <strong>{created}</strong>. Write this ID on the specimen.
        </div>
      )}
      {error && <p style={{ color: '#ef4444' }}>{error}</p>}

      <div className="card" style={{ marginBottom: 16 }}>
        <strong>1. Patient</strong>

        {patient ? (
          <div style={{ marginTop: 8 }}>
            {patient.name} · {patient.patientId} · {ageLabel(patient)} / {patient.gender}{' '}
            <button onClick={() => setPatient(null)} style={{ marginLeft: 8 }}>Change</button>
          </div>
        ) : (
          <>
            <form onSubmit={search} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input
                style={{ flex: 1 }}
                placeholder="Search name, patient ID or phone"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <button type="submit" disabled={!q.trim()}>Search</button>
            </form>

            {found && found.length === 0 && (
              <p style={{ color: 'var(--muted)' }}>No patient found.</p>
            )}
            {found &&
              found.map((p) => (
                <div
                  key={p._id}
                  onClick={() => setPatient(p)}
                  style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
                >
                  {p.name} · {p.patientId} · {ageLabel(p)} / {p.gender} · {p.phone || '-'}
                </div>
              ))}

            <button onClick={() => setShowForm((s) => !s)} style={{ marginTop: 10 }}>
              {showForm ? 'Cancel' : '+ Register new patient'}
            </button>

            {showForm && (
              <form onSubmit={register} style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                <input
                  placeholder="Full name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ flex: 1, display: 'flex', gap: 6 }}>
                    <input
                      style={{ flex: 1, minWidth: 0 }}
                      type="number"
                      min="0"
                      max="130"
                      placeholder="Age"
                      required
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                    />
                    {/* A baby's normal ranges change week by week, so their age goes in days or months */}
                    <select value={form.ageUnit} onChange={(e) => setForm({ ...form, ageUnit: e.target.value })}>
                      <option value="years">years</option>
                      <option value="months">months</option>
                      <option value="days">days</option>
                    </select>
                  </div>
                  <div style={{ flex: 1, display: 'flex', gap: 6 }}>
                    {['male', 'female', 'other'].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setForm({ ...form, gender: g })}
                        style={{
                          flex: 1,
                          padding: '8px 4px',
                          textTransform: 'capitalize',
                          ...(form.gender === g
                            ? { borderColor: 'var(--accent)', color: 'var(--accent)', fontWeight: 600 }
                            : {}),
                        }}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  placeholder="Phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                <input
                  placeholder="Address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
                <button type="submit" disabled={saving} style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
                  {saving ? 'Saving...' : 'Save patient'}
                </button>
              </form>
            )}
          </>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <strong>2. Tests</strong>
        {Object.entries(groups).map(([dept, list]) => (
          <div key={dept} style={{ marginTop: 10 }}>
            <div style={{ color: 'var(--muted)', fontSize: 13, textTransform: 'capitalize' }}>
              {dept.replace(/_/g, ' ')}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {list.map((t) => (
                <button
                  key={t.code}
                  onClick={() => toggle(t.code)}
                  style={
                    selected.includes(t.code)
                      ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                      : {}
                  }
                >
                  {selected.includes(t.code) ? '✓ ' : ''}
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <strong>3. Details</strong>
        <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => setPriority('routine')}
              style={{
                flex: 1,
                ...(priority === 'routine'
                  ? { borderColor: 'var(--accent)', color: 'var(--accent)', fontWeight: 600 }
                  : {}),
              }}
            >
              Routine
            </button>
            <button
              type="button"
              onClick={() => setPriority('urgent')}
              style={{
                flex: 1,
                ...(priority === 'urgent'
                  ? { borderColor: '#ef4444', color: '#ef4444', fontWeight: 600 }
                  : {}),
              }}
            >
              Urgent
            </button>
          </div>
          <input
            placeholder="Referring doctor (optional)"
            value={doctor}
            onChange={(e) => setDoctor(e.target.value)}
          />
          <textarea
            rows={2}
            placeholder="Clinical notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <button
            onClick={createOrder}
            disabled={busy}
            style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            {busy ? 'Creating...' : `Create order (${selected.length} test${selected.length === 1 ? '' : 's'})`}
          </button>
        </div>
      </div>
    </div>
  );
}