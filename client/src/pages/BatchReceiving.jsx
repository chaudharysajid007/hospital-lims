import { useRef, useState } from 'react';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useDialog } from '../context/DialogContext';

export default function BatchReceiving() {
  const { confirm } = useDialog();
  const inputRef = useRef(null);
  const [orderId, setOrderId] = useState('');
  const [detail, setDetail] = useState(null);
  const [choices, setChoices] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [session, setSession] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setDetail(null);
    setChoices({});
    try {
      const { data } = await api.get(`/orders/${orderId.trim().toUpperCase()}`);
      setDetail(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load order');
    }
  };

  const setChoice = (code, patch) =>
    setChoices((c) => ({ ...c, [code]: { ...c[code], ...patch } }));

  const submit = async () => {
    setError('');
    setMessage('');

    const decisions = Object.entries(choices)
      .filter(([, c]) => c.action)
      .map(([testCode, c]) => ({ testCode, action: c.action, reason: c.reason || '' }));

    if (decisions.length === 0) {
      setError('Choose Accept or Reject for at least one test');
      return;
    }
    const missing = decisions.find((d) => d.action === 'reject' && !d.reason.trim());
    if (missing) {
      setError(`Enter a rejection reason for ${missing.testCode}`);
      return;
    }

    const ok = await confirm(`Submit ${decisions.length} decision(s) for ${detail.order.orderId}?`, {
      title: 'Submit decisions',
      okText: 'Submit',
    });
    if (!ok) return;

    setBusy(true);
    try {
      await api.post(`/receiving/${detail.order.orderId}`, { decisions });
      setSession((s) => [
        {
          orderId: detail.order.orderId,
          patient: detail.order.patient.name,
          accepted: decisions.filter((d) => d.action === 'accept').length,
          rejected: decisions.filter((d) => d.action === 'reject').length,
          at: new Date().toLocaleTimeString('en-GB'),
        },
        ...s,
      ]);
      setMessage(`Saved for ${detail.order.orderId}`);
      setDetail(null);
      setChoices({});
      setOrderId('');
      inputRef.current?.focus();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save');
      if (err.response?.status === 409) {
        // Someone else saved first: show the order as it is now
        try {
          const { data } = await api.get(`/orders/${detail.order.orderId}`);
          setDetail(data);
          setChoices({});
        } catch {
          // keep the old view if the reload fails
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Batch Receiving</h2>

      <form onSubmit={load} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input
          ref={inputRef}
          autoFocus
          style={{ flex: 1 }}
          placeholder="Order ID (e.g. 2026-2511-01)"
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
        />
        <button type="submit" disabled={!orderId.trim()}>Load</button>
      </form>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      {message && <p style={{ color: '#22c55e' }}>{message}</p>}

      {detail && (
        <div className="card" style={{ marginBottom: 16 }}>
          <strong>{detail.order.orderId}</strong>{' '}
          <span style={{ color: 'var(--muted)' }}>
            {detail.order.patient.name} · {detail.order.patient.patientId} · {detail.order.priority}
          </span>

          {detail.tests.map((t) => {
            const code = t.testSnapshot.code;
            const canReceive = t.status === 'ordered' || t.status === 'rejected';
            const c = choices[code] || {};
            return (
              <div key={t._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span>
                    {t.testSnapshot.name}{' '}
                    <small style={{ color: 'var(--muted)' }}>({t.testSnapshot.specimenType})</small>
                  </span>
                  <StatusBadge status={t.status} />
                </div>

                {t.status === 'rejected' && t.rejectionReason && (
                  <small style={{ color: '#ef4444' }}>Previously rejected: {t.rejectionReason}</small>
                )}

                {canReceive ? (
                  <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => setChoice(code, { action: c.action === 'accept' ? null : 'accept' })}
                      style={c.action === 'accept' ? { borderColor: '#22c55e', color: '#22c55e' } : {}}
                    >
                      Accept
                    </button>
                    {t.status === 'ordered' && (
                      <button
                        onClick={() => setChoice(code, { action: c.action === 'reject' ? null : 'reject' })}
                        style={c.action === 'reject' ? { borderColor: '#ef4444', color: '#ef4444' } : {}}
                      >
                        Reject
                      </button>
                    )}
                    {c.action === 'reject' && (
                      <input
                        style={{ flex: 1, minWidth: 160 }}
                        placeholder="Rejection reason (required)"
                        value={c.reason || ''}
                        onChange={(e) => setChoice(code, { reason: e.target.value })}
                      />
                    )}
                  </div>
                ) : (
                  <small style={{ color: 'var(--muted)' }}>Already received, cannot receive again</small>
                )}
              </div>
            );
          })}

          <button onClick={submit} disabled={busy} style={{ marginTop: 14, background: 'var(--accent)', color: 'var(--accent-text)' }}>
            {busy ? 'Saving...' : 'Submit decisions'}
          </button>
        </div>
      )}

      {session.length > 0 && (
        <div className="card">
          <strong>Received this session</strong>
          {session.map((s, i) => (
            <div key={i} style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>
              {s.at} · {s.orderId} · {s.patient} · accepted {s.accepted}, rejected {s.rejected}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}