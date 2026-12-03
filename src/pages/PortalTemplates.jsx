import { useEffect, useRef, useState } from 'react';
import { FileText, Plus, Save, Trash2 } from 'lucide-react';
import { listPortalTemplates, savePortalTemplate, deletePortalTemplate } from '../api/frappe';

const blank = { name: '', title: '', kind: 'Email', subject: '', body: '', enabled: 1 };

/* Administrators: templates for emails (email composer) and messages (portal messages). */
export default function PortalTemplates() {
  const [rows, setRows] = useState([]);
  const [placeholders, setPlaceholders] = useState({});
  const [form, setForm] = useState(null);
  const [kind, setKind] = useState('Email');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const bodyRef = useRef(null);

  const load = () => listPortalTemplates('', 1).then(data => { setRows(data.templates); setPlaceholders(data.placeholders); }).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  const set = (field, value) => setForm(current => ({ ...current, [field]: value }));

  function insert(key) {
    const input = bodyRef.current;
    const token = `{${key}}`;
    const start = input?.selectionStart ?? form.body.length;
    const end = input?.selectionEnd ?? form.body.length;
    set('body', form.body.slice(0, start) + token + form.body.slice(end));
    requestAnimationFrame(() => { input?.focus(); input?.setSelectionRange(start + token.length, start + token.length); });
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try { await savePortalTemplate(form); setMessage('ٹیمپلیٹ محفوظ ہو گیا۔'); setForm(null); load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm(`"${form.title}" مستقل طور پر حذف ہو جائے گا۔ جاری رکھیں؟`)) return;
    setBusy(true); setError('');
    try { await deletePortalTemplate(form.name); setMessage('حذف ہو گیا۔'); setForm(null); load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const shown = rows.filter(row => row.kind === kind);
  return <div className="page-body" style={{ maxWidth: 1100, margin: '0 auto' }}>
    <div className="page-header">
      <h1 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><FileText size={22} /> ای میل اور پیغام کے ٹیمپلیٹس</h1>
      <p className="text-sm text-gray" style={{ margin: 0 }}>ای میل ٹیمپلیٹس "ای میل لکھیں" صفحے پر، اور پیغام ٹیمپلیٹس Messages میں اسٹاف کو ملتے ہیں۔ {'{query}'} جیسے خانے Query سے خود بھرتے ہیں۔</p>
    </div>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {message && <p role="status" style={{ color: '#15803d' }}>{message}</p>}
    <div style={{ display: 'flex', gap: 8, margin: '12px 0', flexWrap: 'wrap' }}>
      {[['Email', 'ای میل'], ['Message', 'پیغام']].map(([value, label]) => <button key={value} type="button" className={`btn btn-sm ${kind === value ? 'btn-primary' : 'btn-outline'}`} onClick={() => setKind(value)}>{label} ({rows.filter(r => r.kind === value).length})</button>)}
      <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm({ ...blank, kind })}><Plus size={14} /> نیا ٹیمپلیٹ</button>
    </div>

    {form && <form className="card" onSubmit={save} style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
        <label className="text-sm">عنوان<input className="form-control" dir="auto" required value={form.title} onChange={e => set('title', e.target.value)} /></label>
        <label className="text-sm">قسم<select className="form-control" value={form.kind} onChange={e => set('kind', e.target.value)}><option value="Email">ای میل</option><option value="Message">پیغام</option></select></label>
        <label className="text-sm" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!form.enabled} onChange={e => set('enabled', e.target.checked ? 1 : 0)} /> فعال</label>
      </div>
      {form.kind === 'Email' && <label className="text-sm">ای میل کا موضوع<input className="form-control" dir="auto" value={form.subject} onChange={e => set('subject', e.target.value)} /></label>}
      <label className="text-sm">متن<textarea ref={bodyRef} className="form-control" dir="auto" required rows={form.kind === 'Email' ? 16 : 6} style={{ fontSize: '1rem', lineHeight: 1.9, resize: 'vertical' }} value={form.body} onChange={e => set('body', e.target.value)} /></label>
      <div className="text-sm" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>خانہ شامل کریں: {Object.entries(placeholders).map(([key, label]) => <button key={key} type="button" className="btn btn-ghost btn-sm" title={label} onClick={() => insert(key)}>{`{${key}}`}</button>)}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}><Save size={14} /> محفوظ کریں</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm(null)}>بند کریں</button>
        {form.name && <button type="button" className="btn btn-ghost btn-sm" style={{ color: '#c53030' }} disabled={busy} onClick={remove}><Trash2 size={14} /> حذف کریں</button>}
      </div>
    </form>}

    <div className="table-wrap"><table>
      <thead><tr><th>عنوان</th>{kind === 'Email' && <th>موضوع</th>}<th>متن</th><th>حالت</th></tr></thead>
      <tbody>
        {shown.map(row => <tr key={row.name}>
          <td><button type="button" className="btn btn-ghost btn-sm" style={{ textAlign: 'start' }} onClick={() => { setForm({ ...row }); setMessage(''); }}>{row.title}</button></td>
          {kind === 'Email' && <td dir="auto">{row.subject}</td>}
          <td dir="auto" style={{ maxWidth: 480 }}>{(row.body || '').slice(0, 120)}{(row.body || '').length > 120 ? '…' : ''}</td>
          <td>{row.enabled ? 'فعال' : 'بند'}</td>
        </tr>)}
        {shown.length === 0 && <tr><td colSpan={4} className="text-sm text-gray">کوئی ٹیمپلیٹ نہیں۔</td></tr>}
      </tbody>
    </table></div>
  </div>;
}
