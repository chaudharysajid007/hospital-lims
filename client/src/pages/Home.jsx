import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { ageLabel } from '../utils/age';

// One job per role: the next test, the reports to approve, or a patient search.
// Everything else is in the sidebar.

const GENERIC_NAMES = ['super admin', 'super_admin', 'admin', 'technician', 'receptionist'];

const fmtCount = (n) => (n === null || n === undefined ? '–' : String(n));

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

// Loads every call; a failed call leaves its key undefined and sets failed
const loadAll = async (calls) => {
  const keys = Object.keys(calls);
  const res = await Promise.allSettled(keys.map((k) => calls[k]));
  const data = {};
  let failed = false;
  res.forEach((r, i) => {
    if (r.status === 'fulfilled') data[keys[i]] = r.value.data;
    else failed = true;
  });
  return { data, failed };
};

function TechnicianHome({ user }) {
  const navigate = useNavigate();
  const [tests, setTests] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .get('/queue')
      .then(({ data }) => {
        if (!alive) return;
        // Tests nobody has opened, and tests this technician already has open
        setTests(
          (data.queue || []).filter((q) => q.status === 'received' || q.startedBy?._id === user.id)
        );
      })
      .catch(() => alive && setError('Could not load your queue. Try refreshing the page.'));
    return () => {
      alive = false;
    };
  }, [user.id, reloadKey]);

  // Same flow as the Work Queue page: a 'received' test must be opened first
  const start = async (t) => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (t.status === 'received') await api.post(`/queue/${t._id}/open`);
      navigate(`/workspace/${t._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not open test');
      setReloadKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  const next = tests?.[0];
  const later = tests ? tests.slice(1, 4) : [];
  const label = (t) => (t.status === 'received' ? 'Start' : 'Continue');

  return (
    <>
      {error && <div className="home-warn">{error}</div>}
      {tests === null && !error && <p className="home-empty">Loading…</p>}
      {tests && tests.length === 0 && (
        <section className="card home-next">
          <div className="home-next-main">
            <span className="home-label">Next test</span>
            <h3>Nothing in your queue</h3>
            <span className="home-row-sub">New samples show here once they are received.</span>
          </div>
        </section>
      )}
      {next && (
        <section className="card home-next" aria-labelledby="home-next-title">
          <div className="home-next-main">
            <span className="home-label">Next test</span>
            <h3 id="home-next-title">{next.testSnapshot?.name || 'Test'}</h3>
            <div className="home-next-meta">
              <span>
                {next.order?.patient?.name || '—'}
                {next.order?.patient ? ` · ${ageLabel(next.order.patient)} / ${next.order.patient.gender}` : ''}
              </span>
              <span>{next.order?.orderId}</span>
              <StatusBadge status={next.order?.priority === 'urgent' ? 'urgent' : next.status} />
            </div>
          </div>
          <button className="home-btn home-btn-big" onClick={() => start(next)} disabled={busy}>
            {label(next)}
          </button>
        </section>
      )}
      {later.length > 0 && (
        <section className="card">
          <h3 className="home-title">After this</h3>
          <div className="home-list">
            {later.map((t) => (
              <div key={t._id} className="home-row">
                <div className="home-row-main">
                  <span className="home-row-title">{t.testSnapshot?.name}</span>
                  <span className="home-row-sub">
                    {t.order?.patient?.name || '—'} · {t.order?.orderId}
                  </span>
                </div>
                {t.order?.priority === 'urgent' && <StatusBadge status="urgent" />}
                <button className="home-act" onClick={() => start(t)} disabled={busy}>
                  {label(t)}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function AdminHome() {
  const [state, setState] = useState(null);

  useEffect(() => {
    let alive = true;
    loadAll({
      review: api.get('/reports'),
      approved: api.get('/reports', { params: { status: 'approved', approvedSince: startOfToday() } }),
      processed: api.get('/processed'),
    }).then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);

  const d = state?.data || {};
  const reports = d.review?.reports || [];
  const stats = [
    { label: 'Waiting for you', value: d.review?.total ?? d.review?.count, to: '/reports', tone: 'amber' },
    { label: 'Approved today', value: d.approved?.total, to: '/reports', tone: 'green' },
    { label: 'Processed today', value: d.processed?.count, to: '/processed', tone: 'blue' },
  ];

  return (
    <>
      {state?.failed && <div className="home-warn">Some numbers could not be loaded. Try refreshing the page.</div>}
      <div className="home-stats">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className={`stat stat-${s.tone}`}>
            <span className="stat-num">{state ? fmtCount(s.value) : '–'}</span>
            <span className="stat-label">{s.label}</span>
          </Link>
        ))}
      </div>
      <section className="card">
        <h3 className="home-title">Reports to approve</h3>
        {!state && <p className="home-empty">Loading…</p>}
        {state && reports.length === 0 && <p className="home-empty">Nothing is waiting for approval.</p>}
        <div className="home-list">
          {reports.slice(0, 6).map((r) => (
            <div key={r._id} className="home-row">
              <div className="home-row-main">
                <span className="home-row-title">{r.order?.patient?.name || '—'}</span>
                <span className="home-row-sub">{r.order?.orderId}</span>
              </div>
              <Link to="/reports" className="home-act">Review</Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function ReceptionistHome() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api
      .get('/reports')
      .then(({ data }) => alive && setReports(data.reports || []))
      .catch(() => alive && setReports([]));
    return () => {
      alive = false;
    };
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

  const download = async (orderId) => {
    setError('');
    try {
      const res = await api.get(`/reports/${orderId}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${orderId}-report.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setError('Could not download the report.');
    }
  };

  return (
    <>
      {error && <div className="home-warn">{error}</div>}
      <section className="card home-search">
        <label htmlFor="home-q" className="home-search-label">Find a patient</label>
        <form onSubmit={search} className="home-search-form">
          <input
            id="home-q"
            type="search"
            placeholder="Name, patient ID or phone"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
          />
          <button type="submit" className="home-btn" disabled={!q.trim()}>Search</button>
        </form>
        {found && found.length === 0 && (
          <p className="home-empty">
            No patient found. <Link to="/new-order">Register a new patient</Link>
          </p>
        )}
        {found && found.length > 0 && (
          <div className="home-list">
            {found.slice(0, 5).map((p) => (
              <div key={p._id} className="home-row">
                <div className="home-row-main">
                  <span className="home-row-title">{p.name}</span>
                  <span className="home-row-sub">
                    {p.patientId} · {ageLabel(p)} / {p.gender} · {p.phone || '-'}
                  </span>
                </div>
                <button className="home-act" onClick={() => navigate('/new-order', { state: { patient: p } })}>
                  New order
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="card">
        <h3 className="home-title">Ready reports</h3>
        {reports === null && <p className="home-empty">Loading…</p>}
        {reports && reports.length === 0 && <p className="home-empty">No approved reports yet.</p>}
        <div className="home-list">
          {(reports || []).slice(0, 5).map((r) => (
            <div key={r._id} className="home-row">
              <div className="home-row-main">
                <span className="home-row-title">{r.order?.patient?.name || '—'}</span>
                <span className="home-row-sub">{r.order?.orderId}</span>
              </div>
              <button className="home-act" onClick={() => download(r.order?.orderId)} disabled={!r.order?.orderId}>
                Download PDF
              </button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

const VIEW = { technician: TechnicianHome, super_admin: AdminHome, receptionist: ReceptionistHome };

export default function Home() {
  const { user } = useAuth();
  const View = VIEW[user.role];
  if (!View) return null;
  const fullName = (user.name || '').trim();
  const first = GENERIC_NAMES.includes(fullName.toLowerCase()) ? '' : fullName.split(' ')[0];

  return (
    <div className="home">
      <h2 className="home-hello">
        {greeting()}
        {first ? `, ${first}` : ''}
      </h2>
      <View user={user} />
    </div>
  );
}
