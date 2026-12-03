import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Inbox, Send, Link2, RefreshCw, Reply, Forward, Mail, MailOpen, Paperclip, Search, PenSquare, Unlink } from 'lucide-react';
import { getMailboxOverview, listMailbox, getMailboxMessage, setMailboxSeen, linkMailboxQuery, unlinkMailboxQuery, syncMailbox } from '../api/frappe';

const FOLDERS = [['inbox', 'موصول', Inbox], ['unlinked', 'Query سے نہ جڑی', Link2], ['sent', 'بھیجی گئی', Send]];
const when = value => {
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value || '').slice(0, 16);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/* Mailbox: emails Frappe pulls from the configured incoming account, and emails sent from the portal. */
export default function Mailbox() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [folder, setFolder] = useState('inbox');
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [rows, setRows] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [open, setOpen] = useState(null);
  const [linkTo, setLinkTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadOverview = () => getMailboxOverview().then(setOverview).catch(e => setError(e.message));
  const load = (append = false) => {
    setError('');
    return listMailbox({ folder, search, unreadOnly, start: append ? rows.length : 0 })
      .then(data => { setRows(current => append ? [...current, ...data.rows] : data.rows); setHasMore(data.has_more); })
      .catch(e => setError(e.message));
  };
  useEffect(() => { loadOverview(); }, []);
  useEffect(() => { setOpen(null); load(); }, [folder, unreadOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  // New emails arrive in the background; refresh the list every minute.
  useEffect(() => { const timer = setInterval(() => { load(); loadOverview(); }, 60000); return () => clearInterval(timer); }, [folder, unreadOnly, search]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openMessage(name) {
    setMessage(''); setError('');
    try {
      const mail = await getMailboxMessage(name);
      setOpen(mail); setLinkTo(mail.query_hint?.[0] || '');
      setRows(current => current.map(row => row.name === name ? { ...row, seen: 1 } : row));
      loadOverview();
    } catch (e) { setError(e.message); }
  }
  const act = async (work, done) => {
    setBusy(true); setError(''); setMessage('');
    try { const result = await work(); if (done) setMessage(done(result)); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const normalise = value => {
    const digits = String(value || '').trim().replace(/^query-?/i, '');
    return /^\d{1,10}$/.test(digits) ? `Query-${digits.padStart(10, '0')}` : String(value || '').trim();
  };

  const counts = overview?.counts || {};
  const noAccount = overview && overview.accounts.length === 0;

  return <div className="page-body" style={{ maxWidth: 1400, margin: '0 auto' }}>
    <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
      <div>
        <h1 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><Mail size={22} /> ای میل باکس</h1>
        <p className="text-sm text-gray" style={{ margin: 0 }}>کنفیگر کیے گئے ای میل اکاؤنٹ کی ای میلز یہاں آتی ہیں۔ جس ای میل میں Query نمبر ہو وہ خود اس Query سے جڑ جاتی ہے؛ باقی کو یہاں سے Query سے جوڑیں تاکہ وہ Query کی تاریخ اور مادہ یادداشت میں شامل ہوں۔</p>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/email?tab=compose')}><PenSquare size={14} /> نئی ای میل</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => { load(); loadOverview(); }}><RefreshCw size={14} /> تازہ کریں</button>
        {overview?.can_sync && !noAccount && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => act(syncMailbox, r => `${r.queued.join('، ')} سے نئی ای میلز لائی جا رہی ہیں۔ چند منٹ بعد تازہ کریں۔`)}>ابھی سنک کریں</button>}
      </div>
    </div>

    {noAccount && <div className="card" style={{ margin: '12px 0', borderInlineStart: '4px solid #d97706' }}>
      <strong>ابھی کوئی ای میل اکاؤنٹ موصولی کے لیے کنفیگر نہیں۔</strong>
      <p className="text-sm" style={{ margin: '6px 0 0' }}>ایڈمن Frappe ڈیسک میں Email Account کھول کر (مثلاً karachi@sanha.org.pk) "Enable Incoming" اور IMAP کی تفصیل خود ڈالے؛ پاس ورڈ یا app password صرف وہیں ڈالیں، چیٹ یا نوٹس میں نہیں۔ اس کے بعد ای میلز ہر چند منٹ بعد خود یہاں آئیں گی، اور "ابھی سنک کریں" سے فوراً۔ تفصیل: ref/old-email-import-plan.md</p>
    </div>}
    {overview?.accounts?.length > 0 && <p className="text-sm text-gray">اکاؤنٹ: {overview.accounts.map(a => a.email_id).join('، ')}</p>}
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {message && <p role="status" style={{ color: '#15803d' }}>{message}</p>}

    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 420px) 1fr', gap: 14, alignItems: 'start' }}>
      <section className="card" style={{ padding: 10, display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {FOLDERS.map(([key, label, Icon]) => <button key={key} type="button" className={`btn btn-sm ${folder === key ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFolder(key)}>
            <Icon size={14} /> {label}{key === 'inbox' && counts.unread ? ` (${counts.unread})` : key === 'unlinked' && counts.unlinked ? ` (${counts.unlinked})` : ''}
          </button>)}
        </div>
        <form onSubmit={e => { e.preventDefault(); load(); }} style={{ display: 'flex', gap: 6 }}>
          <input className="form-control" value={search} onChange={e => setSearch(e.target.value)} placeholder="موضوع، بھیجنے والا یا Query" />
          <button type="submit" className="btn btn-outline btn-sm" aria-label="Search"><Search size={14} /></button>
        </form>
        {folder !== 'sent' && <label className="text-sm" style={{ display: 'flex', gap: 6 }}><input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)} /> صرف نہ پڑھی ہوئی</label>}
        <div style={{ maxHeight: '68vh', overflowY: 'auto', display: 'grid' }}>
          {rows.map(row => <button key={row.name} type="button" onClick={() => openMessage(row.name)}
            style={{ textAlign: 'start', border: 0, borderBottom: '1px solid var(--border-color, #e5e7eb)', padding: '10px 8px', cursor: 'pointer', borderRadius: 6,
              background: open?.name === row.name ? 'var(--brand-50, #f0fdfa)' : 'transparent', fontWeight: row.sent_or_received === 'Received' && !row.seen ? 700 : 400 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span dir="auto" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{folder === 'sent' ? (row.recipients || '') : (row.sender_full_name || row.sender)}</span>
              <span className="text-sm text-gray" style={{ whiteSpace: 'nowrap' }}>{when(row.communication_date || row.creation)}</span>
            </div>
            <div dir="auto" className="text-sm" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.has_attachment ? <Paperclip size={12} /> : null} {row.subject || '(بغیر موضوع)'}</div>
            {row.reference_name && <div className="text-sm" style={{ color: 'var(--brand-700, #15803d)' }}>{row.reference_name}</div>}
          </button>)}
          {rows.length === 0 && <p className="text-sm text-gray" style={{ padding: 8 }}>{noAccount && folder !== 'sent' ? 'اکاؤنٹ کنفیگر ہونے کے بعد ای میلز یہاں آئیں گی۔' : 'کوئی ای میل نہیں۔'}</p>}
          {hasMore && <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(true)}>مزید</button>}
        </div>
      </section>

      <section className="card" style={{ minHeight: 400 }}>
        {!open ? <p className="text-sm text-gray">بائیں فہرست سے ای میل کھولیں۔</p> : <div style={{ display: 'grid', gap: 10 }}>
          <h2 dir="auto" style={{ margin: 0, fontSize: '1.2rem' }}>{open.subject || '(بغیر موضوع)'}</h2>
          <div className="text-sm" dir="ltr" style={{ display: 'grid', gap: 2 }}>
            <span><strong>From:</strong> {open.sender_full_name ? `${open.sender_full_name} <${open.sender}>` : open.sender}</span>
            <span><strong>To:</strong> {open.recipients}</span>
            {open.cc && <span><strong>CC:</strong> {open.cc}</span>}
            <span className="text-gray">{String(open.date).slice(0, 16)}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/email?tab=compose&reply=${encodeURIComponent(open.name)}`)}><Reply size={14} /> جواب دیں</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/email?tab=compose&reply=${encodeURIComponent(open.name)}&all=1`)}><Reply size={14} /> سب کو جواب</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/email?tab=compose&forward=${encodeURIComponent(open.name)}`)}><Forward size={14} /> آگے بھیجیں</button>
            {open.sent_or_received === 'Received' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => setMailboxSeen(open.name, 0), () => 'نہ پڑھی ہوئی کا نشان لگ گیا۔').then(() => { setRows(c => c.map(r => r.name === open.name ? { ...r, seen: 0 } : r)); loadOverview(); })}><Mail size={14} /> نہ پڑھی کریں</button>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', background: 'var(--surface-2, #f8fafa)', padding: 8, borderRadius: 8 }}>
            {open.reference_doctype === 'Query' && open.reference_name
              ? <><span className="text-sm">Query: <Link to={`/queries/${encodeURIComponent(open.reference_name)}`}>{open.reference_name}</Link></span>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => unlinkMailboxQuery(open.name), () => 'Query سے جوڑ ہٹا دیا۔').then(() => { setOpen(o => ({ ...o, reference_doctype: null, reference_name: null })); load(); loadOverview(); })}><Unlink size={14} /> جوڑ ہٹائیں</button></>
              : <><span className="text-sm">Query سے جوڑیں:</span>
                <input className="form-control" dir="ltr" style={{ maxWidth: 220 }} value={linkTo} onChange={e => setLinkTo(e.target.value)} placeholder="Query-0000013503 یا 13503" />
                <button type="button" className="btn btn-outline btn-sm" disabled={busy || !linkTo.trim()} onClick={() => { const id = normalise(linkTo); act(() => linkMailboxQuery(open.name, id), () => `${id} سے جوڑ دیا گیا۔`).then(() => { setOpen(o => ({ ...o, reference_doctype: 'Query', reference_name: id })); load(); loadOverview(); }); }}><Link2 size={14} /> جوڑیں</button>
                {open.query_hint?.length > 0 && <span className="text-sm text-gray">ای میل میں ملا: {open.query_hint.join('، ')}</span>}</>}
          </div>
          {open.attachments?.length > 0 && <div className="text-sm" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Paperclip size={14} /> {open.attachments.map(file => <a key={file.name} href={file.file_url} target="_blank" rel="noreferrer">{file.file_name}</a>)}</div>}
          <iframe title="Email" sandbox="" srcDoc={`<div dir="auto" style="font-family:Tahoma,Arial,sans-serif;line-height:1.7">${open.html || ''}</div>`} style={{ width: '100%', height: '62vh', border: '1px solid var(--border-color, #e5e7eb)', borderRadius: 8, background: '#fff' }} />
          <p className="text-sm text-gray" style={{ margin: 0 }}><MailOpen size={12} /> کھولنے پر ای میل "پڑھی ہوئی" ہو جاتی ہے۔</p>
        </div>}
      </section>
    </div>
  </div>;
}
