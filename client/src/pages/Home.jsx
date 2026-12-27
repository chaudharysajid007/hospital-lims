import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const PLAN = {
  super_admin: {
    cards: [
      { key: 'review', label: 'Reports awaiting approval', to: '/reports', tone: 'amber' },
      { key: 'queue', label: 'All open tests', to: '/queue', tone: 'blue' },
      { key: 'processed', label: 'Processed today', to: '/processed', tone: 'green' },
    ],
    listTitle: 'Waiting for your approval',
    listLink: { to: '/reports', label: 'Open Reports' },
    actions: [
      { to: '/reports', label: 'Review pending reports' },
      { to: '/new-order', label: 'New order' },
      { to: '/users', label: 'Manage users' },
    ],
  },
  technician: {
    cards: [
      { key: 'queue', label: 'All open tests', to: '/queue', tone: 'blue' },
      { key: 'rejected', label: 'Rejected reports to redo', to: '/reports', tone: 'red' },
      { key: 'processed', label: 'Processed today', to: '/processed', tone: 'green' },
    ],
    listTitle: 'Next in your queue',
    listLink: { to: '/queue', label: 'Open Work Queue' },
    actions: [
      { to: '/receiving', label: 'Receive samples' },
      { to: '/queue', label: 'Start next test' },
      { to: '/workspace', label: 'Result workspace' },
    ],
  },
  receptionist: {
    cards: [
      { key: 'ready', label: 'Approved today', to: '/reports', tone: 'green' },
      { key: 'processed', label: 'Processed today', to: '/processed', tone: 'blue' },
    ],
    listTitle: 'Recently approved reports',
    listLink: { to: '/reports', label: 'Open Reports' },
    actions: [
      { to: '/new-order', label: 'New order' },
      { to: '/track', label: 'Track an order' },
      { to: '/reports', label: 'Download a report' },
    ],
  },
};

const GENERIC_NAMES = ['super admin', 'super_admin', 'admin', 'technician', 'receptionist'];

const fmtCount = (n) => (n === null ? '–' : String(n));

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const plan = PLAN[user.role];
  const [counts, setCounts] = useState({});
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [openError, setOpenError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    const role = user.role;
    const calls = {
      processed: api.get('/processed'),
    };
    if (role !== 'receptionist') calls.queue = api.get('/queue');
    if (role === 'super_admin') calls.review = api.get('/reports');
    if (role === 'technician') calls.rejected = api.get('/reports');
    if (role === 'receptionist') {
      calls.ready = api.get('/reports');
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      // the server counts today's approvals itself, so the number does not depend on the 100-row list
      calls.today = api.get('/reports', { params: { approvedSince: start.toISOString() } });
    }

    const keys = Object.keys(calls);
    Promise.allSettled(keys.map((k) => calls[k])).then((res) => {
      if (!alive) return;
      const next = {};
      let bad = false;
      res.forEach((r, i) => {
        if (r.status === 'fulfilled') next[keys[i]] = r.value.data;
        else bad = true;
      });
      setFailed(bad);
      setCounts({
        review: next.review?.total ?? next.review?.count ?? null,
        rejected: next.rejected?.total ?? next.rejected?.count ?? null,
        ready: next.today?.total ?? null,
        queue: next.queue?.count ?? null,
        processed: next.processed?.count ?? null,
      });
      const list =
        role === 'technician'
          ? (next.queue?.queue || [])
              .filter((q) => q.status === 'received' || q.startedBy?._id === user.id)
              .map((q) => ({
              id: q._id,
              to: `/workspace/${q._id}`,
              needsOpen: q.status === 'received',
              title: q.order?.patient?.name || '—',
              sub: `${q.order?.orderId || ''} · ${q.testSnapshot?.name || ''}`,
              badge: q.order?.priority === 'urgent' ? 'urgent' : q.status,
              cta: q.status === 'received' ? 'Open' : 'Continue',
            }))
          : (next.review || next.ready || { reports: [] }).reports.map((r) => ({
              id: r._id,
              to: '/reports',
              title: r.order?.patient?.name || '—',
              sub: r.order?.orderId || '',
              badge: r.status,
              cta: role === 'super_admin' ? 'Review' : 'Download',
            }));
      setRows(list.slice(0, 5));
    });
    return () => {
      alive = false;
    };
  }, [user.role, user.id, reloadKey]);

  // Same flow as the Work Queue page: a 'received' test must be opened first
  const openRow = async (r) => {
    setOpenError('');
    try {
      if (r.needsOpen) await api.post(`/queue/${r.id}/open`);
      navigate(r.to);
    } catch (err) {
      setOpenError(err.response?.data?.message || 'Could not open test');
      setReloadKey((k) => k + 1);
    }
  };

  if (!plan) return null;
  const fullName = (user.name || '').trim();
  const first = GENERIC_NAMES.includes(fullName.toLowerCase()) ? '' : fullName.split(' ')[0];

  return (
    <div className="home">
      <h2 className="home-hello">
        {greeting()}
        {first ? `, ${first}` : ''}
      </h2>
      <p className="home-sub">Here is what needs attention right now.</p>

      {openError && <div className="home-warn">{openError}</div>}
      {failed && <div className="home-warn">Some numbers could not be loaded. Try refreshing the page.</div>}

      <div className="home-cards">
        {plan.cards.map((c) => (
          <Link key={c.key} to={c.to} className={`stat stat-${c.tone}`}>
            <span className="stat-num">{fmtCount(counts[c.key] ?? null)}</span>
            <span className="stat-label">{c.label}</span>
          </Link>
        ))}
      </div>

      <div className="home-grid">
        <section className="card">
          <div className="home-head">
            <h3>{plan.listTitle}</h3>
            <Link to={plan.listLink.to} className="home-more">
              {plan.listLink.label}
            </Link>
          </div>
          {rows === null && <p className="home-empty">Loading…</p>}
          {rows && rows.length === 0 && <p className="home-empty">Nothing here right now.</p>}
          {rows &&
            rows.map((r) =>
              r.needsOpen !== undefined ? (
                <button key={r.id} type="button" className="home-row" onClick={() => openRow(r)}>
                  <div className="home-row-main">
                    <span className="home-row-title">{r.title}</span>
                    <span className="home-row-sub">{r.sub}</span>
                  </div>
                  <StatusBadge status={r.badge} />
                  <span className="home-row-cta">{r.cta}</span>
                </button>
              ) : (
              <Link key={r.id} to={r.to} className="home-row">
                <div className="home-row-main">
                  <span className="home-row-title">{r.title}</span>
                  <span className="home-row-sub">{r.sub}</span>
                </div>
                <StatusBadge status={r.badge} />
                <span className="home-row-cta">{r.cta}</span>
              </Link>
              )
            )}
        </section>

        <section className="card">
          <div className="home-head">
            <h3>Quick actions</h3>
          </div>
          <div className="home-actions">
            {plan.actions.map((a) => (
              <Link key={a.label} to={a.to} className="home-action">
                {a.label}
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
