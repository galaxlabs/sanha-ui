import { useEffect, useState } from 'react';
import { KeyRound, Wand2, Eye, EyeOff, Copy, ShieldCheck, Wrench, Save, Mail } from 'lucide-react';
import { getClientAccount, repairClientAccount, suggestClientPassword, checkClientPassword, setClientPassword, updateClientUser, sendClientResetLink } from '../../api/frappe';

const CHECKS = {
  user_exists: 'یوزر اکاؤنٹ بنا ہوا ہے',
  enabled: 'اکاؤنٹ فعال ہے',
  client_role: 'Client کا کردار لگا ہے',
  client_permission: 'اپنے Client ریکارڈ کی اجازت',
  user_permission: 'اپنے یوزر ریکارڈ کی اجازت',
  password_set: 'پاس ورڈ سیٹ ہے',
};

/* Administrators: the client's portal account, its password and details, from the Client page. */
export default function ClientAccount({ client }) {
  const [state, setState] = useState(null);
  const [hidden, setHidden] = useState(false); // not an administrator
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [check, setCheck] = useState(null);
  const [details, setDetails] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const apply = data => { setState(data); setDetails(data.user ? { first_name: data.user.first_name || '', last_name: data.user.last_name || '', mobile_no: data.user.mobile_no || '' } : null); };
  useEffect(() => {
    getClientAccount(client).then(apply).catch(e => { if (/permission|administrators/i.test(e.message)) setHidden(true); else setError(e.message); });
  }, [client]);
  // Check the typed password against the rule while typing.
  useEffect(() => {
    if (!password) { setCheck(null); return undefined; }
    const timer = setTimeout(() => checkClientPassword(password, client).then(setCheck).catch(() => {}), 350);
    return () => clearTimeout(timer);
  }, [password, client]);

  const act = async (work, done) => {
    setBusy(true); setError(''); setMessage('');
    try { const result = await work(); if (done) setMessage(done(result)); return result; } catch (e) { setError(e.message); return null; } finally { setBusy(false); }
  };

  if (hidden) return null;
  if (!state) return <div className="card" style={{ marginTop: 16 }}><p className="text-sm text-gray">{error || 'اکاؤنٹ کی معلومات لوڈ ہو رہی ہیں…'}</p></div>;
  const missing = state.missing || [];

  return <section className="card" style={{ marginTop: 16, display: 'grid', gap: 12 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <h3 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><ShieldCheck size={18} /> پورٹل اکاؤنٹ اور پاس ورڈ</h3>
      <span dir="ltr" className="text-sm text-gray">{state.email}</span>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6 }}>
      {state.username && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8 }}>
      <span className="text-sm">یوزر نیم (لاگ ان) / Username:</span>
      <strong dir="ltr" style={{ fontFamily: 'monospace', fontSize: 15 }}>{state.username}</strong>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => navigator.clipboard?.writeText(state.username).then(() => setMessage('یوزر نیم کاپی ہو گیا۔'))}>Copy</button>
      {state.short_username && state.short_username !== state.username && <span className="text-sm text-gray" dir="ltr">(short: {state.short_username})</span>}
    </div>}

    {Object.entries(CHECKS).map(([key, label]) => <div key={key} className="text-sm" style={{ color: state.checks[key] ? '#15803d' : '#c53030' }}>{state.checks[key] ? '✓' : '✗'} {label}</div>)}
    </div>
    {state.user && <p className="text-sm text-gray" style={{ margin: 0 }}>پاس ورڈ آخری بار: {state.user.password_set_on || '—'} · آخری لاگ ان: {state.user.last_login ? String(state.user.last_login).slice(0, 16) : '—'}</p>}
    {missing.filter(k => k !== 'password_set').length > 0 && <div>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act(() => repairClientAccount(client).then(d => { apply(d); return d; }), () => 'اکاؤنٹ، کردار اور اجازتیں درست کر دی گئیں۔')}><Wrench size={14} /> سب خود درست کریں</button>
    </div>}

    <div style={{ borderTop: '1px solid var(--border-color, #e5e7eb)', paddingTop: 12, display: 'grid', gap: 8 }}>
      <strong className="text-sm"><KeyRound size={14} /> {state.checks.password_set ? 'نیا پاس ورڈ سیٹ کریں' : 'پاس ورڈ ابھی سیٹ نہیں — سیٹ کریں'}</strong>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <input className="form-control" style={{ maxWidth: 320 }} dir="ltr" type={show ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="پاس ورڈ لکھیں یا بنائیں" />
        <button type="button" className="btn btn-ghost btn-sm" title={show ? 'چھپائیں' : 'دکھائیں'} onClick={() => setShow(v => !v)}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => act(() => suggestClientPassword().then(d => { setPassword(d.password); setShow(true); return d; }))}><Wand2 size={14} /> مضبوط پاس ورڈ بنائیں</button>
        {password && <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(password).then(() => setMessage('پاس ورڈ کاپی ہو گیا۔'))}><Copy size={14} /> کاپی</button>}
      </div>
      <small className="text-gray">قاعدہ: {state.rule}</small>
      {check && (check.ok ? <small style={{ color: '#15803d' }}>✓ پاس ورڈ قاعدے کے مطابق ہے</small>
        : <small style={{ color: '#b45309' }}>ابھی درکار: {check.problems.join('، ')}</small>)}
      <div>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy || !check?.ok} onClick={() => act(() => setClientPassword(client, password).then(d => { apply(d.account); setPassword(''); setShow(false); return d; }), d => `✓ پاس ورڈ سیٹ ہو گیا (${d.when})۔ کلائنٹ کو یہ پاس ورڈ محفوظ طریقے سے بتائیں؛ کلائنٹ کے پرانے لاگ ان ختم کر دیے گئے۔`)}><Save size={14} /> پاس ورڈ سیٹ کریں</button>
      </div>
    </div>

    {details && <div style={{ borderTop: '1px solid var(--border-color, #e5e7eb)', paddingTop: 12, display: 'grid', gap: 8 }}>
      <strong className="text-sm">یوزر کی معلومات</strong>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
        <label className="text-sm">پہلا نام<input className="form-control" value={details.first_name} onChange={e => setDetails(d => ({ ...d, first_name: e.target.value }))} /></label>
        <label className="text-sm">دوسرا نام<input className="form-control" value={details.last_name} onChange={e => setDetails(d => ({ ...d, last_name: e.target.value }))} /></label>
        <label className="text-sm">موبائل<input className="form-control" dir="ltr" value={details.mobile_no} onChange={e => setDetails(d => ({ ...d, mobile_no: e.target.value }))} /></label>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => act(() => updateClientUser(client, details).then(d => { apply(d); return d; }), () => 'معلومات محفوظ ہو گئیں۔')}><Save size={14} /> معلومات محفوظ کریں</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => {
          const enable = !state.user.enabled;
          if (!enable && !window.confirm('اکاؤنٹ بند ہونے پر کلائنٹ لاگ ان نہیں کر سکے گا۔ جاری رکھیں؟')) return;
          act(() => updateClientUser(client, { enabled: enable ? 1 : 0 }).then(d => { apply(d); return d; }), () => enable ? 'اکاؤنٹ فعال کر دیا گیا۔' : 'اکاؤنٹ بند کر دیا گیا۔');
        }}>{state.user.enabled ? 'اکاؤنٹ بند کریں' : 'اکاؤنٹ فعال کریں'}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => {
          if (!window.confirm(`${state.email} پر پاس ورڈ ری سیٹ کا لنک ای میل کیا جائے؟ (ایک ای میل خرچ ہوگی)`)) return;
          act(() => sendClientResetLink(client), d => `ری سیٹ لنک ${d.sent_to} پر بھیج دیا گیا۔`);
        }}><Mail size={14} /> ری سیٹ لنک ای میل کریں</button>
      </div>
    </div>}

    {error && <p role="alert" style={{ color: '#c53030', margin: 0 }}>{error}</p>}
    {message && <p role="status" style={{ color: '#15803d', margin: 0 }}>{message}</p>}
  </section>;
}
