import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useDialog } from '../context/DialogContext';
import { useAuth } from '../context/AuthContext';

const ROLES = ['super_admin', 'technician', 'receptionist'];
const EMPTY = { name: '', email: '', password: '', role: 'technician' };

export default function Users() {
  const { confirm, prompt } = useDialog();
  const { user: me, logout } = useAuth();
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

  const amOwner = users.some((u) => u._id === me?.id && u.isOwner);
  // Owner manages everyone except themselves; other Super Admins manage only staff
  const canManage = (u) => u._id !== me?.id && !u.isOwner && (u.role !== 'super_admin' || amOwner);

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

  const toggle = async (u) => {
    const next = !u.isActive;
    const verb = next ? 'Unblock' : 'Block';
    const ok = await confirm(`${u.name} (${u.email})`, {
      title: `${verb} user`,
      okText: verb,
      danger: !next,
    });
    if (!ok) return;
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch(`/users/${u._id}/active`, { isActive: next });
      const moved = data.released ? `. ${data.released} open test(s) went back to the queue` : '';
      setMessage(`${u.name} ${next ? 'unblocked' : 'blocked'}${moved}`);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    }
  };

  const remove = async (u) => {
    const ok = await confirm(
      `Delete ${u.name} (${u.email})? They disappear from this list and can never log in again. Their old work and history stay and still show their name. The email can be used again.`,
      { title: 'Delete user', okText: 'Delete', danger: true }
    );
    if (!ok) return;
    setError('');
    setMessage('');
    try {
      const { data } = await api.delete(`/users/${u._id}`);
      const moved = data.released ? `. ${data.released} open test(s) went back to the queue` : '';
      setMessage(`${u.name} deleted${moved}`);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete user');
    }
  };

  const changePw = async (u) => {
    const pw = await prompt(`Type a new password for ${u.name} (min 8 characters).`, {
      title: 'Change password',
      placeholder: 'New password',
      okText: 'Change',
    });
    if (!pw) return;
    if (pw.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setError('');
    setMessage('');
    try {
      await api.post(`/users/${u._id}/password`, { password: pw });
      setMessage(`Password changed for ${u.name}. Tell them the new password.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change password');
    }
  };

  const changeMyPw = async () => {
    const current = await prompt('Type your current password.', {
      title: 'Change my password',
      placeholder: 'Current password',
      okText: 'Next',
      inputType: 'password',
    });
    if (!current) return;
    const pw = await prompt('Type your new password (min 8 characters).', {
      title: 'Change my password',
      placeholder: 'New password',
      okText: 'Change',
      inputType: 'password',
    });
    if (!pw) return;
    if (pw.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setError('');
    setMessage('');
    try {
      await api.post(`/users/${me.id}/password`, { password: pw, currentPassword: current });
      await confirm('Your password was changed. Log in again with the new password.', {
        title: 'Password changed',
        okText: 'OK',
      });
      logout();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change password');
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
            {ROLES.filter((r) => r !== 'super_admin' || amOwner).map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <button type="submit" disabled={busy} style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}>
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
              opacity: u.isActive ? 1 : 0.55,
            }}
          >
            <div>
              <strong>{u.name}</strong>
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>{u.email}</div>
            </div>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusBadge status={u.role.replace(/_/g, ' ')} />
              {u.isOwner && <StatusBadge status="owner" />}
              {!u.isActive && <StatusBadge status="blocked" />}
              {u._id === me?.id && <button onClick={changeMyPw}>Change my password</button>}
              {canManage(u) && (
                <>
                  <button onClick={() => changePw(u)}>Change password</button>
                  <button
                    onClick={() => toggle(u)}
                    style={
                      u.isActive
                        ? { borderColor: '#ef4444', color: '#ef4444' }
                        : { borderColor: '#22c55e', color: '#22c55e' }
                    }
                  >
                    {u.isActive ? 'Block' : 'Unblock'}
                  </button>
                  {amOwner && (
                    <button onClick={() => remove(u)} style={{ background: '#ef4444', borderColor: '#ef4444', color: '#fff' }}>
                      Delete
                    </button>
                  )}
                </>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}