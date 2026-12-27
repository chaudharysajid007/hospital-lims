import { useState } from 'react';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { ageLabel } from '../utils/age';

const fmt = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', hour12: false }) : '-';

export default function TrackOrder() {
  const [q, setQ] = useState('');
  const [orders, setOrders] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const search = async (e) => {
    e.preventDefault();
    setError('');
    setDetail(null);
    setLoading(true);
    try {
      const { data } = await api.get('/track', { params: { q } });
      setOrders(data.orders);
    } catch (err) {
      setError(err.response?.data?.message || 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const openOrder = async (orderId) => {
    setError('');
    try {
      const { data } = await api.get(`/orders/${orderId}`);
      setDetail(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load order');
    }
  };

  const fetchPdfUrl = async (orderId) => {
    const res = await api.get(`/reports/${orderId}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return url;
  };

  const viewPdf = async (orderId) => {
    setError('');
    const win = window.open('', '_blank');
    try {
      const url = await fetchPdfUrl(orderId);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch {
      if (win) win.close();
      setError('Could not open the PDF.');
    }
  };

  const downloadPdf = async (orderId) => {
    setError('');
    try {
      const url = await fetchPdfUrl(orderId);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${orderId}-report.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setError('Could not download the PDF.');
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Track Order</h2>

      <form onSubmit={search} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input
          style={{ flex: 1 }}
          placeholder="Order ID, patient ID, name or phone"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit" disabled={loading || !q.trim()}>
          {loading ? '...' : 'Search'}
        </button>
      </form>

      {error && <p style={{ color: '#ef4444' }}>{error}</p>}

      {orders && !detail && (
        <div className="card">
          {orders.length === 0 && <p>No orders found.</p>}
          {orders.map((o) => (
            <div
              key={o.orderId}
              onClick={() => openOrder(o.orderId)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                padding: '10px 0',
                borderBottom: '1px solid var(--border)',
                cursor: 'pointer',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <strong>{o.orderId}</strong>{' '}
                {o.priority === 'urgent' && <StatusBadge status="urgent" />}
                <div style={{ color: 'var(--muted)', fontSize: 13 }}>
                  {o.patient.name} ({o.patient.patientId}) · {o.completedCount}/{o.testCount} done
                </div>
              </div>
              <StatusBadge status={o.status} />
            </div>
          ))}
        </div>
      )}

      {detail && (
        <div>
          <button onClick={() => setDetail(null)} style={{ marginBottom: 12 }}>
            ← Back to results
          </button>

          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>{detail.order.orderId}</h3>
              <StatusBadge status={detail.status} />
            </div>
            <p style={{ margin: '8px 0 0' }}>
              {detail.order.patient.name} · {detail.order.patient.patientId} ·{' '}
              {ageLabel(detail.order.patient)} / {detail.order.patient.gender}
            </p>
            <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
              Priority: {detail.order.priority} · Created {fmt(detail.order.createdAt)} by{' '}
              {detail.order.createdBy?.name}
            </p>

            <div style={{ marginTop: 12 }}>
              {detail.reportStatus === 'approved' ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <StatusBadge status="approved" />
                  <span style={{ color: 'var(--muted)', fontSize: 13 }}>Report verified</span>
                  <button onClick={() => viewPdf(detail.order.orderId)}>Open PDF</button>
                  <button
                    onClick={() => downloadPdf(detail.order.orderId)}
                    style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
                  >
                    Download PDF
                  </button>
                </div>
              ) : detail.reportStatus === 'under_validation' ? (
                <span style={{ color: '#f59e0b', fontSize: 13 }}>
                  Report is waiting for Super Admin verification
                </span>
              ) : detail.reportStatus === 'rejected' ? (
                <span style={{ color: '#ef4444', fontSize: 13 }}>
                  Report was rejected and is being corrected
                </span>
              ) : (
                <span style={{ color: 'var(--muted)', fontSize: 13 }}>Report not ready yet</span>
              )}
            </div>
          </div>

          {detail.tests.map((t) => (
            <div className="card" key={t._id} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <strong>{t.testSnapshot.name}</strong>
                <StatusBadge status={t.status} />
              </div>
              <div style={{ color: 'var(--muted)', fontSize: 13, margin: '4px 0 8px' }}>
                {t.testSnapshot.department} · {t.testSnapshot.specimenType}
                {t.result && <> · result: <StatusBadge status={t.result.status} /></>}
              </div>
              {t.startedBy && (
                <div style={{ fontSize: 13 }}>
                  Started by {t.startedBy.name} at {fmt(t.startedAt)}
                </div>
              )}
              {t.result?.finalizedAt && (
                <div style={{ fontSize: 13 }}>
                  Finalized by {t.result.finalizedBy?.name} at {fmt(t.result.finalizedAt)}
                </div>
              )}
              {t.receivingHistory.map((h, i) => (
                <div key={i} style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {h.action} by {h.by?.name} at {fmt(h.at)}
                  {h.reason && <> — {h.reason}</>}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}