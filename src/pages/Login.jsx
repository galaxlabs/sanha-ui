import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getPortalLogoUrl, getPortalUrl, isPortalOrigin, requestPasswordReset } from '../api/frappe';

export default function Login() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const location  = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';
  const [usr, setUsr] = useState('');
  const [pwd, setPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Always shows the same message, so the page does not reveal which emails have accounts.
  const handleForgot = async e => {
    e.preventDefault();
    setForgotBusy(true);
    setNotice('');
    try {
      await requestPasswordReset(forgotEmail.trim());
    } catch (_) {
      // ignored on purpose; the message below is the same in every case
    } finally {
      setForgotBusy(false);
      setNotice('اگر یہ ای میل رجسٹر ہے تو پاس ورڈ ری سیٹ کا لنک بھیج دیا گیا ہے۔ ای میل چیک کریں۔');
    }
  };
  const [logoUrl, setLogoUrl] = useState(() => getPortalLogoUrl());

  const handleSubmit = async e => {
    e.preventDefault();
    setErr('');
    if (!usr.trim() || !pwd) { setErr('Email and password are required.'); return; }
    setLoading(true);
    try {
      const loggedInUser = await login(usr.trim(), pwd);
      const isClientUser = loggedInUser?.roles?.includes('Client') || !!loggedInUser?.clientName || !!loggedInUser?.clientData;
      if (isClientUser && !isPortalOrigin()) {
        window.location.href = getPortalUrl(from);
        return;
      }
      navigate(from, { replace: true });
    } catch (ex) {
      setErr(ex.message || 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        {/* Logo */}
        <div className="login-logo">
          <img
            src={logoUrl}
            alt="SANHA"
            style={{ height: 90, width: 'auto', objectFit: 'contain', marginBottom: 6 }}
            onError={e => { e.target.onerror = null; e.target.src = '/sanha-logo.png'; }}
          />
          <h1>SANHA</h1>
          <p>Halal Certification Query Portal</p>
        </div>

        {/* Redirect notice */}
        {from !== '/dashboard' && (
          <div style={{ background: 'rgba(56,178,172,.12)', border: '1px solid rgba(56,178,172,.35)', color: 'var(--brand-700)', padding: '9px 14px', borderRadius: 12, fontSize: '0.8rem', marginBottom: 12, textAlign: 'center' }}>
            Please sign in to continue to <code style={{ fontSize: '0.75rem' }}>{from}</code>
          </div>
        )}

        {/* Card */}
        <div className="card">
          <h3 style={{ marginBottom: 4 }}>Welcome back</h3>
          <p className="text-sm" style={{ marginBottom: 22 }}>Sign in to access your portal</p>

          {err && (
            <div role="alert" style={{ background: 'rgba(229,62,62,.08)', color: '#c53030', padding: '10px 14px', borderRadius: 12, fontSize: '0.875rem', marginBottom: 16, border: '1px solid rgba(229,62,62,.3)' }}>
              {err}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Email / Username <span className="required">*</span></label>
              <input
                className="form-control"
                type="text"
                placeholder="your@email.com"
                value={usr}
                onChange={e => setUsr(e.target.value)}
                autoFocus
                autoComplete="username"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Password <span className="required">*</span></label>
              <div style={{ position: 'relative' }}>
                <input
                  className="form-control"
                  type={showPwd ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={pwd}
                  onChange={e => setPwd(e.target.value)}
                  autoComplete="current-password"
                  style={{ paddingRight: 42 }}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', padding: '6px', color: 'var(--text-muted)' }}
                  onClick={() => setShowPwd(v => !v)}
                >
                  {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={loading}
              style={{ marginTop: 10, justifyContent: 'center', padding: '11px', fontSize: '0.9rem', letterSpacing: '.02em' }}
            >
              {loading
                ? <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
                    Signing in…
                  </span>
                : 'Sign In'}
            </button>
          </form>

          <div style={{ marginTop: 14, textAlign: 'center' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setShowForgot(v => !v); setNotice(''); }}>
              {showForgot ? 'واپس لاگ ان' : 'پاس ورڈ بھول گئے؟'}
            </button>
          </div>

          {showForgot && (
            <form onSubmit={handleForgot} style={{ marginTop: 10 }}>
              <div className="form-group">
                <label className="form-label">اپنا ای میل درج کریں <span className="required">*</span></label>
                <input
                  className="form-control"
                  type="email"
                  required
                  placeholder="your@email.com"
                  value={forgotEmail}
                  onChange={e => setForgotEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
              <button type="submit" className="btn btn-primary w-full" disabled={forgotBusy} style={{ justifyContent: 'center', padding: '11px' }}>
                {forgotBusy ? 'بھیجا جا رہا ہے…' : 'ری سیٹ لنک بھیجیں'}
              </button>
              {notice && <p role="status" style={{ marginTop: 10, fontSize: '0.85rem', textAlign: 'center' }}>{notice}</p>}
            </form>
          )}
        </div>

        <p className="login-footnote">
          SANHA Halal Pakistan · Certification Query Management System
        </p>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
