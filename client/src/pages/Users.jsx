import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';

const ROLES = ['super_admin', 'admin', 'technician', 'receptionist'];
const EMPTY = { name: '', email: '', password: '', role: 'technician' };

export default function Users() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/users');
      setUsers(data.users);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load users');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await api.post('/users', form);
      setMessage(`User ${form.email} created`);
      setForm(EMPTY);
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create user');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Users</h2>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      {message && <p style={{ color: '#22c55e' }}>{message}</p>}

      <button onClick={() => setShowForm((s) => !s)} style={{ marginBottom: 12 }}>
        {showForm ? 'Cancel' : '+ Add user'}
      </button>

      {showForm && (
        <form onSubmit={submit} className="card" style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
          <input
            placeholder="Full name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            type="email"
            placeholder="Email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <input
            type="password"
            placeholder="Password (min 8 characters)"
            required
            minLength={8}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <button type="submit" disabled={busy} style={{ background: 'var(--accent)', color: '#fff' }}>
            {busy ? 'Saving...' : 'Create user'}
          </button>
        </form>
      )}

      <div className="card">
        {users.map((u) => (
          <div
            key={u._id}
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
              <strong>{u.name}</strong>
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>{u.email}</div>
            </div>
            <span style={{ display: 'flex', gap: 6 }}>
              <StatusBadge status={u.role.replace(/_/g, ' ')} />
              {!u.isActive && <StatusBadge status="rejected" />}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
