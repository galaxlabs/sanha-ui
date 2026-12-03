import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Save, RotateCcw } from 'lucide-react';
import { getMonthlyEmailText, saveMonthlyEmailText, previewMonthlyEmail } from '../../api/frappe';
import RichTextEditor from './RichTextEditor';

/* Monthly email: edit the subject and text on the left, see the email exactly as a client receives it on the right.
   The logo, the portal button and the footer are fixed; only the text between them is edited. */
const MonthlyEmailText = forwardRef(function MonthlyEmailText({ dueClients = [] }, ref) {
  const [saved, setSaved] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [placeholders, setPlaceholders] = useState({});
  const [client, setClient] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const top = useRef(null);

  const apply = data => { setSaved(data); setSubject(data.subject); setBody(data.body); setPlaceholders(data.placeholders || {}); };
  useEffect(() => { getMonthlyEmailText().then(apply).catch(e => setError(e.message)); }, []);
  // Show a chosen client's email from the list below.
  useImperativeHandle(ref, () => ({ showClient: name => { setClient(name); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }));
  useEffect(() => {
    if (!saved) return undefined;
    const timer = setTimeout(() => previewMonthlyEmail({ client, body, subject }).then(setPreview).catch(e => setError(e.message)), 500);
    return () => clearTimeout(timer);
  }, [body, subject, client, saved]);

  const changed = saved && (subject !== saved.subject || body !== saved.body);
  const insert = key => document.execCommand('insertText', false, `{${key}}`);

  async function save(reset = false) {
    if (reset && !window.confirm('اپنی ترمیم ہٹا کر اصل متن واپس لایا جائے؟')) return;
    setBusy(true); setError(''); setMessage('');
    try { apply(await saveMonthlyEmailText({ subject, body, reset })); setMessage(reset ? 'اصل متن واپس آ گیا۔' : 'متن محفوظ ہو گیا؛ اگلی ای میلز اسی متن سے جائیں گی۔'); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return <section ref={top} className="card" style={{ marginBottom: 16 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <h3 style={{ margin: 0 }}>ای میل کا متن اور نمونہ</h3>
      <span className="text-sm text-gray">{saved?.customised ? 'ترمیم شدہ متن استعمال ہو رہا ہے' : 'اصل متن استعمال ہو رہا ہے'}{changed ? ' · غیر محفوظ تبدیلیاں' : ''}</span>
    </div>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {message && <p role="status" style={{ color: '#15803d' }}>{message}</p>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 16, marginTop: 10 }}>
      <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
        <label className="text-sm">موضوع (Subject)<input className="form-control" dir="auto" value={subject} onChange={e => setSubject(e.target.value)} /></label>
        <div className="text-sm" style={{ display: 'grid', gap: 4 }}>متن (لوگو، پورٹل کا بٹن اور نیچے کا پتہ خود لگتے ہیں)
          <RichTextEditor value={body} onChange={setBody} minHeight={420} />
        </div>
        <div className="text-sm" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          خانہ ڈالیں:{Object.entries(placeholders).map(([key, label]) => <button key={key} type="button" className="btn btn-ghost btn-sm" title={label} onMouseDown={e => e.preventDefault()} onClick={() => insert(key)}>{`{${key}}`}</button>)}
        </div>
        <small className="text-gray">{'{activity_ur}'} اور {'{activity_en}'} خود بدلتے ہیں: جس کلائنٹ کی آخری Query ہو اس کی تاریخ، اور جس نے کبھی Query نہ کی ہو اس کے لیے الگ جملہ۔</small>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || !changed} onClick={() => save(false)}><Save size={14} /> متن محفوظ کریں</button>
          {changed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => apply(saved)}>تبدیلیاں چھوڑیں</button>}
          {saved?.customised && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => save(true)}><RotateCcw size={14} /> اصل متن واپس لائیں</button>}
        </div>
      </div>
      <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
        <label className="text-sm">نمونہ کس کلائنٹ کے لیے
          <select className="form-control" value={client} onChange={e => setClient(e.target.value)}>
            <option value="">پہلا کلائنٹ (خود)</option>
            {dueClients.map(row => <option key={row.client} value={row.client}>{row.client_name}</option>)}
          </select>
        </label>
        <p className="text-sm text-gray" dir="auto" style={{ margin: 0 }}>Subject: {preview?.subject || '—'}</p>
        {preview ? <iframe title="Monthly email preview" sandbox="" srcDoc={preview.html} style={{ width: '100%', height: '78vh', border: '1px solid var(--border-color, #e5e7eb)', borderRadius: 8, background: '#fff' }} />
          : <p className="text-sm text-gray">نمونہ تیار ہو رہا ہے…</p>}
      </div>
    </div>
  </section>;
});

export default MonthlyEmailText;
