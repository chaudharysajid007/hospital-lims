import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';

const fmt = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', hour12: false }) : '-';

export default function Reports() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { confirm, prompt } = useDialog();
  const role = user.role;
  const isTech = role === 'technician';
  const isSuper = role === 'super_admin';
  const isRecep = role === 'receptionist';

  const [list, setList] = useState([]);
  const [orderId, setOrderId] = useState('');
  const [current, setCurrent] = useState('');
  const [report, setReport] = useState(null);
  const [noReport, setNoReport] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async () => {
    try {
      const { data } = await api.get('/reports');
      setList(data.reports);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load list');
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const fetchReport = async (id) => {
    setError('');
    setReport(null);
    setNoReport(false);
    setCurrent(id);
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
    setMessage('');
    fetchReport(orderId.trim().toUpperCase());
  };

  const act = async (fn, okMsg) => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await fn();
      setMessage(okMsg);
      await fetchReport(current);
      await loadList();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    act(() => api.post(`/reports/${current}`), 'Report created and sent to Super Admin');

  const approve = async () => {
    const ok = await confirm(`Approve the report for ${current}? It will be released to reception.`, {
      title: 'Approve report',
      okText: 'Approve',
    });
    if (!ok) return;
    act(() => api.post(`/reports/${current}/approve`), 'Report approved');
  };

  const amend = async () => {
    const reason = await prompt('This report is already approved. The tests will go back to the technician and a new version will be made. Write the reason.', {
      title: 'Amend approved report',
      placeholder: 'Reason (required)',
      okText: 'Amend',
      danger: true,
    });
    if (!reason) return;
    act(
      () => api.post(`/reports/${current}/amend`, { reason }),
      'Report reopened for correction. The old approved version is kept in history.'
    );
  };

  const reject = async () => {
    const reason = await prompt('The tests will go back to the technician. Write the reason.', {
      title: 'Reject report',
      placeholder: 'Reason (required)',
      okText: 'Reject',
      danger: true,
    });
    if (!reason) return;
    act(
      () => api.post(`/reports/${current}/reject`, { reason }),
      'Report rejected and sent back to the technician'
    );
  };

  const fetchPdfBlob = async (id) => {
    const res = await api.get(`/reports/${id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return url;
  };

  const viewPdf = async (id) => {
    setError('');
    const win = window.open('', '_blank');
    try {
      const url = await fetchPdfBlob(id);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch {
      if (win) win.close();
      setError('Could not open the PDF.');
    }
  };

  const downloadPdf = async (id) => {
    setError('');
    try {
      const url = await fetchPdfBlob(id);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${id}-report.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setError('Could not download. The report may not be approved yet.');
    }
  };

  const listTitle = isSuper
    ? 'Pending validation'
    : isTech
    ? 'Rejected, needs correction'
    : 'Approved reports (ready for patient)';

  const lastReject = report?.decisions
    ?.filter((d) => d.action === 'rejected' || d.action === 'amended')
    .slice(-1)[0];

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Reports</h2>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      {message && <p style={{ color: '#22c55e' }}>{message}</p>}

      <div className="card" style={{ marginBottom: 16 }}>
        <strong>{listTitle}</strong>
        {list.length === 0 && (
          <p style={{ color: 'var(--muted)', marginBottom: 0 }}>Nothing here.</p>
        )}
        {list.map((r) => (
          <div
            key={r._id}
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
            <span
              onClick={() => fetchReport(r.order.orderId)}
              style={{ cursor: 'pointer', flex: 1, minWidth: 180 }}
            >
              {r.order.orderId} · {r.order.patient.name} ({r.order.patient.patientId})
            </span>
            {isRecep ? (
              <button
                onClick={() => downloadPdf(r.order.orderId)}
                style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                Download PDF
              </button>
            ) : (
              <StatusBadge status={r.status} />
            )}
          </div>
        ))}
      </div>

      <form onSubmit={lookup} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input
          style={{ flex: 1 }}
          placeholder="Find by order ID (e.g. 2026-2511-01)"
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
        />
        <button type="submit" disabled={!orderId.trim()}>Find</button>
      </form>

      {noReport && (
        <div className="card">
          <p style={{ marginTop: 0 }}>No report for {current} yet.</p>
          {isTech ? (
            <button
              onClick={create}
              disabled={busy}
              style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              {busy ? 'Creating...' : 'Create report'}
            </button>
          ) : (
            <p style={{ color: 'var(--muted)', marginBottom: 0 }}>
              The report is not ready yet.
            </p>
          )}
        </div>
      )}

      {report && (
        <div className="card">
          <div
            style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}
          >
            <h3 style={{ margin: 0 }}>{current}</h3>
            <StatusBadge status={report.status} />
          </div>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>
            Versions: {report.versions.length}
            {report.approvedBy && (
              <> · approved by {report.approvedBy.name} at {fmt(report.approvedAt)}</>
            )}
          </p>

          {isRecep && report.status !== 'approved' && (
            <p style={{ color: '#f59e0b' }}>
              This report is not verified by Super Admin yet. It cannot be given to the patient.
            </p>
          )}

          {report.status === 'rejected' && lastReject && (
            <div style={{ marginBottom: 10 }}>
              <p style={{ color: '#ef4444', margin: '0 0 4px' }}>
                {lastReject.action === 'amended' ? 'Amended' : 'Rejected'}: {lastReject.reason}
              </p>
              {isTech && (
                <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>
                  The tests are back in your Work Queue. Correct and finalize them, and the report
                  is sent again automatically.
                </p>
              )}
            </div>
          )}

          {report.versions.map((v) => (
            <div key={v.version} style={{ fontSize: 13 }}>
              v{v.version} · created by {v.createdBy?.name} · {fmt(v.createdAt)}
            </div>
          ))}

          {report.decisions.length > 0 && !isRecep && (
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
            {isRecep && report.status === 'approved' && (
              <button
                onClick={() => downloadPdf(current)}
                style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                Download PDF
              </button>
            )}
            {(isSuper || isTech) && (
              <button onClick={() => viewPdf(current)}>{isSuper ? 'View PDF' : 'Open PDF'}</button>
            )}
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
            {isSuper && report.status === 'approved' && (
              <button
                onClick={amend}
                disabled={busy}
                style={{ borderColor: '#f59e0b', color: '#f59e0b' }}
              >
                Amend report
              </button>
            )}
            {isTech && report.status === 'rejected' && (
              <button onClick={() => navigate('/queue')}>Go to Work Queue</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}