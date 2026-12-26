import { useId, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { safeNext } from '../utils/draftBackup';

const TUBES = [
  { x: 10, top: 50, color: '#f43f5e', dur: 7, delay: 0, wave: 3.2, bubbles: [{ cx: 12, dur: 3.6, delay: 0 }, { cx: 19, dur: 4.4, delay: 1.8 }] },
  { x: 70, top: 35, color: '#fbbf24', dur: 6, delay: -2, wave: 2.8, bubbles: [] },
  { x: 130, top: 60, color: '#2dd4bf', dur: 8, delay: -4, wave: 3.6, bubbles: [{ cx: 15, dur: 3.2, delay: 0.8 }] },
  { x: 190, top: 45, color: '#818cf8', dur: 6.5, delay: -1, wave: 3, bubbles: [] },
];

const WAVE = 'M-26 0q6.5-5 13 0t13 0t13 0t13 0t13 0t13 0t13 0t13 0V130H-26z';
const TUBE_INNER = 'M2 4H28V100a13 13 0 0 1-26 0z';

function TubeRack({ className }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg className={className} viewBox="0 0 250 120" fill="none" aria-hidden="true">
      <rect x="0" y="46" width="250" height="9" rx="4.5" fill="#fff" fillOpacity="0.16" />
      {TUBES.map((t) => (
        <g key={t.x} transform={'translate(' + t.x + ' 0)'}>
          <clipPath id={'lgc' + uid + t.x}>
            <path d={TUBE_INNER} />
          </clipPath>
          <g clipPath={'url(#lgc' + uid + t.x + ')'}>
            <g transform={'translate(0 ' + t.top + ')'}>
              <g className="lg-level" style={{ animationDuration: t.dur + 's', animationDelay: t.delay + 's' }}>
                <g className="lg-wave" style={{ animationDuration: t.wave + 's' }}>
                  <path d={WAVE} fill={t.color} fillOpacity="0.85" />
                </g>
              </g>
            </g>
            {t.bubbles.map((b) => (
              <circle
                key={b.cx}
                className="lg-bub"
                cx={b.cx}
                cy="100"
                r="2.5"
                fill="#fff"
                style={{ animationDuration: b.dur + 's', animationDelay: b.delay + 's' }}
              />
            ))}
          </g>
          <path d="M0 4h30v96a15 15 0 0 1-30 0z" stroke="#fff" strokeOpacity="0.75" strokeWidth="2" />
          <path d="M-4 4h38" stroke="#fff" strokeOpacity="0.75" strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

function FlaskIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#052e2b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" />
    </svg>
  );
}

function EyeIcon({ off }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate(safeNext(location.search), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach the server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lg-page">
      <section className="lg-hero">
        <div className="lg-brand">
          <span className="lg-logo"><FlaskIcon /></span>
          Chaudhary Diagnostic
        </div>
        <div className="lg-headrow">
          <h1 className="lg-title">Results you<br />can trust.</h1>
          <TubeRack className="lg-tubes-m" />
        </div>
        <p className="lg-lead">
          Laboratory Information System for registering, testing and reporting, all in one place.
        </p>
        <TubeRack className="lg-tubes-d" />
      </section>

      <form className="lg-card" onSubmit={handleSubmit}>
        <div>
          <h2 className="lg-welcome">Welcome back</h2>
          <p className="lg-sub">Sign in to continue</p>
        </div>

        <label className="lg-field">
          <span>Email</span>
          <input
            type="email"
            placeholder="name@lab.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
            autoFocus
          />
        </label>

        <label className="lg-field">
          <span>Password</span>
          <div className="lg-pw">
            <input
              type={show ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="lg-eye"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              <EyeIcon off={show} />
            </button>
          </div>
        </label>

        {error && <p className="lg-error" role="alert">{error}</p>}

        <button className="lg-btn" type="submit" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
