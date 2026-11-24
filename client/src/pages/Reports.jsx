import { useState } from 'react';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const fmt = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', hour12: false }) : '-';

export default function Reports() {
  const { user } = useAuth();
  const canCreate = user.role === 'admin' || user.role === 'super_admin';
    const isSuper = user.role === 'super_admin';

  const [orderId, setOrderId] = useState('');
  const [current, setCurrent] = useState('');
  const [report, setReport] = useState(null);
  const [noReport, setNoReport] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchReport = async (id) => {
    setError('');
    setReport(null);
    setNoReport(false);
    try {
      const { data } = await api.get(`/reports/${id}`);
      setReport(data.report);
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not load report';
      if (msg === 'No report for this order yet') setNoReport(true);
      else setError(msg);
    }
  };

  const lookup = (e) => {
    e.preventDefault();
    const id = orderId.trim().toUpperCase();
    setMessage('');
    setCurrent(id);
    fetchReport(id);
  };

  const create = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await api.post(`/reports/${current}`);
      setMessage('Report created and sent for validation');
      await fetchReport(current);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create report');
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setError('');
    try {
      const res = await api.get(`/reports/${current}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.download = `${current}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError('Could not download. The report may not be approved yet.');
      console.error(err);
    }
  };
    const decide = async (action, body = {}) => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await api.post(`/reports/${current}/${action}`, body);
      setMessage(action === 'approve' ? 'Report approved' : 'Report rejected');
      await fetchReport(current);
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const approve = () => {
    if (!window.confirm(`Approve the report for ${current}?`)) return;
    decide('approve');
  };

  const reject = () => {
    const reason = window.prompt('Reason for rejection (required):');
    if (!reason || !reason.trim()) return;
    decide('reject', { reason });
  };

  const canDownload =
    report && (canCreate || (user.role === 'receptionist' && report.status === 'approved'));

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Reports</h2>

      <form onSubmit={lookup} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input
          style={{ flex: 1 }}
          placeholder="Order ID (e.g. ORD-000003)"
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
        />
        <button type="submit" disabled={!orderId.trim()}>Find</button>
      </form>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      {message && <p style={{ color: '#22c55e' }}>{message}</p>}

      {noReport && (
        <div className="card">
          <p style={{ marginTop: 0 }}>No report for {current} yet.</p>
          {canCreate ? (
            <button onClick={create} disabled={busy} style={{ background: 'var(--accent)', color: '#fff' }}>
              {busy ? 'Creating...' : 'Create report'}
            </button>
          ) : (
            <p style={{ color: 'var(--muted)', marginBottom: 0 }}>An Admin must create it first.</p>
          )}
        </div>
      )}

      {report && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>{current}</h3>
            <StatusBadge status={report.status} />
          </div>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>
            Versions: {report.versions.length}
            {report.approvedBy && <> · approved by {report.approvedBy.name} at {fmt(report.approvedAt)}</>}
          </p>

          {report.versions.map((v) => (
            <div key={v.version} style={{ fontSize: 13 }}>
              v{v.version} · created by {v.createdBy?.name} · {fmt(v.createdAt)}
            </div>
          ))}

          {report.decisions.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <strong style={{ fontSize: 13 }}>Decisions</strong>
              {report.decisions.map((d, i) => (
                <div key={i} style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {d.action} (v{d.version}) by {d.by?.name} · {fmt(d.at)}
                  {d.reason && <> — {d.reason}</>}
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {canDownload && <button onClick={download}>Download PDF</button>}
                        {isSuper && report.status === 'under_validation' && (
              <>
                <button
                  onClick={approve}
                  disabled={busy}
                  style={{ borderColor: '#22c55e', color: '#22c55e' }}
                >
                  Approve
                </button>
                <button
                  onClick={reject}
                  disabled={busy}
                  style={{ borderColor: '#ef4444', color: '#ef4444' }}
                >
                  Reject
                </button>
              </>
            )}
            {canCreate && report.status === 'rejected' && (
              <button onClick={create} disabled={busy} style={{ background: 'var(--accent)', color: '#fff' }}>
                {busy ? 'Creating...' : 'Regenerate report'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
