import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mail, Send, FileText } from 'lucide-react';
import { listPortalTemplates, renderPortalTemplate, previewPortalEmail, sendPortalEmail, getMailboxMessage } from '../api/frappe';
import RichTextEditor from '../components/UI/RichTextEditor';

const escapeHtml = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Template text is plain: blank lines become paragraphs, single line breaks stay.
const toHtml = plain => String(plain || '').split(/\n\s*\n/).filter(part => part.trim()).map(part => `<p dir="auto">${escapeHtml(part).replace(/\n/g, '<br>')}</p>`).join('');
const textOf = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/* Write an email from the portal: choose a Query, a template, recipients; edit; preview in the SANHA layout; send.
   The email is saved on the Query (history, email log, material memory). */
export default function EmailCompose() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('query') || '');
  const [loadedQuery, setLoadedQuery] = useState('');
  const [templates, setTemplates] = useState([]);
  const [placeholders, setPlaceholders] = useState({});
  const [template, setTemplate] = useState('');
  const [suggested, setSuggested] = useState([]);
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [preview, setPreview] = useState('');
  const [info, setInfo] = useState(null); // the selected Query's material, client and state
  const [rendered, setRendered] = useState(null); // the template text as last filled
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [replyTo, setReplyTo] = useState(''); // the mailbox email being answered

  useEffect(() => { listPortalTemplates('Email').then(data => { setTemplates(data.templates); setPlaceholders(data.placeholders); }).catch(e => setError(e.message)); }, []);
  // Reply or forward from the mailbox: fill the addresses, subject and the quoted original.
  useEffect(() => {
    const source = params.get('reply') || params.get('forward');
    if (!source) return;
    const forward = !!params.get('forward');
    getMailboxMessage(source, 0).then(mail => {
      const quote = `<p><br></p><p dir="ltr" style="color:#6b7280">${forward ? '---------- Forwarded message ----------<br>' : ''}On ${escapeHtml(String(mail.date).slice(0, 16))}, ${escapeHtml(mail.sender_full_name || mail.sender)} &lt;${escapeHtml(mail.sender)}&gt; wrote:</p><blockquote style="margin:0 0 0 8px;padding-inline-start:10px;border-inline-start:3px solid #cbd5e1">${mail.html || ''}</blockquote>`;
      const plainSubject = String(mail.subject || '').replace(/^\s*((re|fwd?)\s*:\s*)+/i, '');
      setSubject(`${forward ? 'Fwd' : 'Re'}: ${plainSubject}`);
      setBody(quote);
      if (!forward) {
        setReplyTo(mail.name);
        const own = new Set(String(mail.recipients || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
        const others = params.get('all') ? String(mail.cc || '').split(',').map(s => s.trim()).filter(s => s && !own.has(s.toLowerCase())) : [];
        setTo([mail.sender, ...others].filter(Boolean).join(', '));
      }
      if (mail.reference_doctype === 'Query' && mail.reference_name) setQuery(mail.reference_name);
    }).catch(e => setError(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (params.get('query')) loadQuery(params.get('query')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const timer = setTimeout(() => { if (textOf(body)) previewPortalEmail(body, 1).then(data => setPreview(data.html)).catch(() => {}); else setPreview(''); }, 500);
    return () => clearTimeout(timer);
  }, [body]);

  // "605" or "Query-605" becomes Query-0000000605.
  const normalise = value => {
    const digits = String(value || '').trim().replace(/^query-?/i, '');
    return /^\d{1,10}$/.test(digits) ? `Query-${digits.padStart(10, '0')}` : String(value || '').trim();
  };
  const fillPlaceholders = (text, values, html = false) => (text || '').replace(/\{(\w+)\}/g, (match, key) => (values?.[key] ? (html ? escapeHtml(values[key]) : values[key]) : match));

  async function loadQuery(name = query, chosen = template) {
    const id = normalise(name);
    if (!id) return;
    setError(''); setMessage('');
    try {
      const data = await renderPortalTemplate(chosen, id);
      setQuery(id);
      setLoadedQuery(id);
      setInfo(data.values || null);
      setSuggested(data.recipients || []);
      if (!to && data.recipients?.length) setTo(data.recipients.map(r => r.email).join(', '));
      if (chosen && (!rendered || (subject === rendered.subject && body === rendered.body) || (!subject && !body))) {
        // The text is still the template's own text: fill it for this Query.
        const html = toHtml(data.body);
        setSubject(data.subject); setBody(html); setRendered({ subject: data.subject, body: html });
      } else {
        // The text was edited by hand: only fill the {placeholders} still in it.
        setSubject(current => fillPlaceholders(current, data.values));
        setBody(current => fillPlaceholders(current, data.values, true));
      }
    } catch (e) { setInfo(null); setLoadedQuery(''); setError(e.message); }
  }

  // Load the Query by itself once a full Query number is typed.
  useEffect(() => {
    const id = normalise(query);
    if (!/^Query-\d{10}$/.test(id) || id === loadedQuery) return undefined;
    const timer = setTimeout(() => loadQuery(id), 600);
    return () => clearTimeout(timer);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  async function chooseTemplate(name) {
    setTemplate(name);
    if (!name) return;
    if ((subject || textOf(body)) && !window.confirm('موجودہ متن ٹیمپلیٹ سے بدل جائے گا۔ جاری رکھیں؟')) return;
    setError('');
    try {
      const data = await renderPortalTemplate(name, loadedQuery || normalise(query));
      const html = toHtml(data.body);
      setSubject(data.subject); setBody(html); setRendered({ subject: data.subject, body: html });
      if (data.values?.query) { setInfo(data.values); setSuggested(data.recipients || []); if (!to && data.recipients?.length) setTo(data.recipients.map(r => r.email).join(', ')); }
    } catch (e) { setError(e.message); }
  }

  const addRecipient = email => setTo(current => current.split(',').map(s => s.trim()).filter(Boolean).includes(email) ? current : (current.trim() ? `${current.trim()}, ${email}` : email));
  const unfilled = [...new Set([...(subject + body).matchAll(/\{(\w+)\}/g)].map(m => m[1]))];

  async function send(event) {
    event.preventDefault();
    if (!window.confirm(`یہ ای میل ${to} کو بھیجی جائے گی۔ بھیجنے کے بعد واپس نہیں ہو سکتی۔ جاری رکھیں؟`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await sendPortalEmail({ recipients: to, cc, subject, body, is_html: 1, query: loadedQuery || query.trim() || undefined, template, reply_to_message: replyTo || undefined });
      setMessage(`ای میل ${result.sent_to.join(', ')} کو بھیجنے کے لیے قطار میں لگ گئی۔ ای میل لاگ میں حالت دیکھیں۔`);
      setSubject(''); setBody(''); setTemplate(''); setReplyTo('');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return <div className="page-body" style={{ maxWidth: 1200, margin: '0 auto' }}>
    <div className="page-header">
      <h1 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><Mail size={22} /> ای میل لکھیں</h1>
      <p className="text-sm text-gray" style={{ margin: 0 }}>عام ای میل کے لیے Query اور ٹیمپلیٹ ضروری نہیں: صرف پتہ، موضوع اور متن لکھیں۔ Query کے بارے میں ای میل کے لیے Query منتخب کریں، ٹیمپلیٹ چنیں، متن میں ترمیم کریں اور بھیجیں۔ ای میل SANHA کے ڈیزائن میں جاتی ہے، Query کی تاریخ اور ای میل لاگ میں محفوظ رہتی ہے۔ جواب karachi@sanha.org.pk پر آئے گا۔</p>
    </div>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {message && <p role="status" style={{ color: '#15803d' }}>{message} <Link to="/email?tab=log">ای میل لاگ</Link></p>}

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(380px,1fr))', gap: 16, marginTop: 12 }}>
      <form className="card" onSubmit={send} style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
          <label className="text-sm" style={{ flex: '1 1 200px' }}>Query<input className="form-control" dir="ltr" value={query} onChange={e => setQuery(e.target.value)} placeholder="Query-0000013503 یا صرف 13503" /></label>
          <button type="button" className="btn btn-outline btn-sm" disabled={!query.trim()} onClick={() => loadQuery()}>Query لائیں</button>
          {loadedQuery && <Link className="text-sm" to={`/queries/${encodeURIComponent(loadedQuery)}`}>{loadedQuery}</Link>}
        </div>
        {info?.query && <div className="text-sm" style={{ background: 'var(--brand-50, #f0fdfa)', border: '1px solid var(--border-color, #e5e7eb)', borderRadius: 8, padding: '8px 12px', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <span>خام مال: <strong dir="auto">{info.raw_material || '—'}</strong></span>
          <span>کلائنٹ: <strong dir="auto">{info.client_name || '—'}</strong></span>
          {info.manufacturer && <span>Manufacturer: <strong dir="auto">{info.manufacturer}</strong></span>}
          {info.status && <span>حالت: <strong>{info.status}</strong></span>}
        </div>}
        <label className="text-sm"><FileText size={14} /> ٹیمپلیٹ
          <select className="form-control" value={template} onChange={e => chooseTemplate(e.target.value)}>
            <option value="">— ٹیمپلیٹ کے بغیر —</option>
            {templates.map(row => <option key={row.name} value={row.name}>{row.title}</option>)}
          </select>
        </label>
        <label className="text-sm">کس کو (کوما سے الگ کریں)<input className="form-control" dir="ltr" required value={to} onChange={e => setTo(e.target.value)} placeholder="client@example.com" /></label>
        {suggested.length > 0 && <div className="text-sm" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>تجویز: {suggested.map(r => <button key={r.email} type="button" className="btn btn-ghost btn-sm" onClick={() => addRecipient(r.email)} title={r.label}>{r.email} ({r.label})</button>)}</div>}
        <label className="text-sm">CC (اختیاری)<input className="form-control" dir="ltr" value={cc} onChange={e => setCc(e.target.value)} /></label>
        <label className="text-sm">موضوع<input className="form-control" dir="auto" required value={subject} onChange={e => setSubject(e.target.value)} /></label>
        <div className="text-sm" style={{ display: 'grid', gap: 4 }}>متن (ٹیمپلیٹ کے بغیر عام ای میل بھی یہیں لکھیں)
          <RichTextEditor value={body} onChange={setBody} placeholder="یہاں ای میل لکھیں…" />
        </div>
        {unfilled.length > 0 && <p className="text-sm" style={{ color: '#b45309', margin: 0 }}>یہ خانے ابھی نہیں بھرے: {unfilled.map(name => `{${name}}`).join(' ')} — Query لائیں یا متن میں خود لکھیں۔</p>}
        <small className="text-gray">دستیاب خانے: {Object.entries(placeholders).map(([key, label]) => `{${key}} ${label}`).join(' · ')}</small>
        <div><button type="submit" className="btn btn-primary" disabled={busy || !to.trim() || !subject.trim() || !textOf(body) || unfilled.length > 0}><Send size={16} /> بھیجیں</button></div>
      </form>
      <section className="card" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
        <h3 style={{ margin: 0 }}>نمونہ (جیسی ای میل جائے گی)</h3>
        <p className="text-sm text-gray" style={{ margin: 0 }} dir="auto">موضوع: {subject || '—'}</p>
        {preview ? <iframe title="Email preview" sandbox="" srcDoc={preview} style={{ width: '100%', height: '75vh', border: '1px solid var(--border-color, #e5e7eb)', background: '#fff' }} />
          : <p className="text-sm text-gray">متن لکھنے پر نمونہ یہاں دکھے گا۔</p>}
      </section>
    </div>
  </div>;
}
