import { useEffect, useState } from 'react';
import { Mail, Save, Send, Eye } from 'lucide-react';
import * as api from '../api/frappe';

const REASONS = { active: 'حال ہی میں Query جمع کی', never_submitted: 'کبھی Query جمع نہیں کی', expired: 'سرٹیفیکیشن Expired', no_email: 'ای میل پتہ نہیں', sent_recently: 'اس ماہ بھیجی جا چکی', excluded: 'ایڈمن نے باہر رکھا' };

/* Monthly bilingual email to clients without a Query for a while. Off until an administrator enables it. */
export default function MonthlyEmail() {
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showSkipped, setShowSkipped] = useState(false);

  const apply = data => { setInfo(data); setForm({ ...data.settings }); };
  const load = () => api.getClientReminderOverview().then(apply).catch(e => setError(e.message));
  useEffect(() => { load(); api.getClientReminderPreview().then(setPreview).catch(() => {}); }, []);

  const act = async (work, done) => {
    setBusy(true); setError(''); setMessage('');
    try { const result = await work(); if (done) setMessage(done(result)); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const set = (field, value) => setForm(current => ({ ...current, [field]: value }));

  if (!info || !form) return <div className="page-body"><p className="text-sm text-gray">{error || 'لوڈ ہو رہا ہے…'}</p></div>;
  const s = info.settings;

  return <div className="page-body" style={{ maxWidth: 1100, margin: '0 auto' }}>
    <div className="page-header">
      <h1 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><Mail size={22} /> ماہانہ ای میل (غیر فعال کلائنٹس)</h1>
      <p className="text-sm text-gray" style={{ margin: 0 }}>جن کلائنٹس نے مقررہ مدت سے کوئی Query جمع نہیں کی، انہیں مہینے میں ایک بار اردو اور انگریزی میں ای میل۔ ہر ای میل ای میل لاگ میں "ماہانہ ای میل" کے طور پر نظر آئے گی۔</p>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, margin: '14px 0' }}>
      <div className="card"><div className="text-sm text-gray">حالت</div><strong style={{ color: s.enabled ? '#15803d' : '#b45309' }}>{s.enabled ? 'فعال' : 'بند'}</strong></div>
      <div className="card"><div className="text-sm text-gray">ابھی بھیجنے کے قابل</div><strong>{info.due.length} کلائنٹس</strong></div>
      <div className="card"><div className="text-sm text-gray">اگلی تاریخ</div><strong dir="ltr">{s.enabled ? info.next_send : '—'}</strong></div>
      <div className="card"><div className="text-sm text-gray">آخری بار</div><strong dir="ltr">{s.last_run ? `${String(s.last_run).slice(0, 16)} · ${s.last_run_count}` : '—'}</strong></div>
    </div>

    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {message && <p role="status" style={{ color: 'var(--brand-700, #15803d)' }}>{message}</p>}

    <form className="card" style={{ display: 'grid', gap: 12, marginBottom: 16 }} onSubmit={e => { e.preventDefault(); act(() => api.saveClientReminderSettings(form).then(data => { apply(data); return data; }), () => 'ترتیبات محفوظ ہو گئیں۔'); }}>
      <h3 style={{ margin: 0 }}>ترتیبات</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        <label className="text-sm">غیر فعال مدت (دن)<input className="form-control" type="number" min={7} max={730} value={form.inactive_days} onChange={e => set('inactive_days', Number(e.target.value))} /></label>
        <label className="text-sm">مہینے کی تاریخ (1 سے 28)<input className="form-control" type="number" min={1} max={28} value={form.send_day} onChange={e => set('send_day', Number(e.target.value))} /></label>
        <label className="text-sm">ایک بار میں زیادہ سے زیادہ<input className="form-control" type="number" min={1} max={1000} value={form.max_per_run} onChange={e => set('max_per_run', Number(e.target.value))} /></label>
        <label className="text-sm">جواب کا پتہ (Reply-to)<input className="form-control" dir="ltr" type="email" value={form.reply_to} onChange={e => set('reply_to', e.target.value)} /></label>
        <label className="text-sm">پورٹل لنک<input className="form-control" dir="ltr" value={form.portal_link} onChange={e => set('portal_link', e.target.value)} /></label>
      </div>
      <label className="text-sm" style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={!!form.include_never} onChange={e => set('include_never', e.target.checked ? 1 : 0)} /> وہ کلائنٹس بھی شامل کریں جنہوں نے کبھی Query جمع نہیں کی (ان کے لیے متن الگ ہے)</label>
      <label className="text-sm" style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={!!form.exclude_expired} onChange={e => set('exclude_expired', e.target.checked ? 1 : 0)} /> جن کی سرٹیفیکیشن Expired ہے انہیں نہ بھیجیں</label>
      <label className="text-sm" style={{ display: 'flex', gap: 8, fontWeight: 600 }}><input type="checkbox" checked={!!form.enabled} onChange={e => set('enabled', e.target.checked ? 1 : 0)} /> ماہانہ ای میل فعال کریں (ہر ماہ مقررہ تاریخ کو خود جائے گی)</label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}><Save size={14} /> محفوظ کریں</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => act(api.sendClientReminderTest, r => `ٹیسٹ ای میل ${r.sent_to} پر بھیج دی گئی۔`)}><Send size={14} /> ٹیسٹ ای میل مجھے بھیجیں</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy || info.due.length === 0} onClick={() => {
          if (!window.confirm(`${info.due.length} کلائنٹس کو ابھی ای میل بھیجی جائے گی۔ یہ واپس نہیں ہو سکتی۔ جاری رکھیں؟`)) return;
          act(api.sendClientReminderNow, r => `${r.queued_for} کلائنٹس کے لیے ای میل قطار میں لگ گئی۔ چند منٹ بعد ای میل لاگ دیکھیں۔`).then(load);
        }}>ابھی سب کو بھیجیں ({info.due.length})</button>
      </div>
      <small className="text-gray">ترتیبات میں تبدیلی کے بعد "محفوظ کریں" دبائیں، پھر فہرست تازہ ہو گی۔ ایک کلائنٹ کو مہینے میں ایک سے زیادہ ای میل نہیں جاتی۔</small>
    </form>

    <section className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>کن کو جائے گی ({info.due.length})</h3>
      <div className="table-wrap" style={{ maxHeight: 380, overflow: 'auto' }}><table>
        <thead><tr><th>کلائنٹ</th><th>آخری Query</th><th>دن</th><th>ای میل</th><th>حالت</th><th></th></tr></thead>
        <tbody>
          {info.due.map(row => <tr key={row.client}>
            <td dir="auto">{row.client_name}</td>
            <td dir="ltr">{row.last_query || 'کبھی نہیں'}</td>
            <td>{row.days ?? '—'}</td>
            <td dir="ltr" title={row.emails.join(', ')}>{row.emails[0]}{row.emails.length > 1 ? ` +${row.emails.length - 1}` : ''}</td>
            <td>{row.status || '—'}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => api.getClientReminderPreview(row.client).then(setPreview)}><Eye size={14} /> دیکھیں</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => api.setClientReminderExcluded(row.client, 1), () => `${row.client_name} کو ماہانہ ای میل سے باہر رکھا گیا۔`).then(load)}>باہر رکھیں</button>
            </td>
          </tr>)}
          {info.due.length === 0 && <tr><td colSpan={6} className="text-sm text-gray">ابھی کوئی کلائنٹ اس شرط پر پورا نہیں اترتا۔</td></tr>}
        </tbody>
      </table></div>
      <p className="text-sm text-gray" style={{ marginBottom: 0 }}>
        شامل نہیں: {Object.entries(info.skipped_counts).map(([key, count]) => `${REASONS[key] || key} ${count}`).join(' · ') || '—'}
        {' '}<button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowSkipped(v => !v)}>{showSkipped ? 'چھپائیں' : 'فہرست دیکھیں'}</button>
      </p>
      {showSkipped && <div className="table-wrap" style={{ maxHeight: 300, overflow: 'auto' }}><table>
        <thead><tr><th>کلائنٹ</th><th>وجہ</th><th>آخری Query</th><th></th></tr></thead>
        <tbody>{info.skipped.map(row => <tr key={row.client}>
          <td dir="auto">{row.client_name}</td><td>{REASONS[row.reason] || row.reason}</td><td dir="ltr">{row.last_query || '—'}</td>
          <td>{row.reason === 'excluded' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => api.setClientReminderExcluded(row.client, 0), () => `${row.client_name} دوبارہ شامل۔`).then(load)}>دوبارہ شامل کریں</button>}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>

    {preview && <section className="card">
      <h3 style={{ marginTop: 0 }}>ای میل کا نمونہ: {preview.client_name}</h3>
      <p className="text-sm text-gray" dir="auto" style={{ marginTop: 0 }}>Subject: {preview.subject}</p>
      <iframe title="Monthly email preview" sandbox="" srcDoc={preview.html} style={{ width: '100%', height: '70vh', border: '1px solid var(--border-color, #e5e7eb)', background: '#fff' }} />
    </section>}
  </div>;
}
