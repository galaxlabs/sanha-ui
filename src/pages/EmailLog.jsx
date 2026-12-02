import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { getEmailLog, getEmailMessage } from '../api/frappe';
import Modal from '../components/UI/Modal';

const STATUS_COLORS = { Sent: '#15803d', 'Not Sent': '#b45309', Sending: '#2563eb', Error: '#c53030', Expired: '#6b7280', 'Partially Sent': '#b45309' };
const STATUS_LABELS = { Sent: 'گئی', 'Not Sent': 'ابھی نہیں گئی', Sending: 'جا رہی ہے', Error: 'خرابی', Expired: 'ختم', 'Partially Sent': 'کچھ کو گئی' };

/* Outgoing email log for administrators: who, which subject, sent or not. Message bodies are never shown. */
export default function EmailLog() {
  const [data, setData] = useState({ rows: [], counts: {} });
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(null); // the email being read
  const [openError, setOpenError] = useState('');

  const openEmail = name => {
    setOpened({ name, loading: true });
    setOpenError('');
    getEmailMessage(name).then(mail => setOpened(mail)).catch(e => { setOpened(null); setOpenError(e.message); });
  };

  const load = () => {
    setLoading(true);
    setError('');
    getEmailLog({ status, search })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="page-body">
    <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div>
        <h1 style={{ margin: 0 }}>ای میل لاگ</h1>
        <p className="text-sm text-gray" style={{ margin: 0 }}>کس کو، کس موضوع پر، اور ای میل گئی یا نہیں۔ صرف ایڈمن کے لیے۔</p>
      </div>
      <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={loading}><RefreshCw size={14} /> تازہ کریں</button>
    </div>

    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '12px 0' }}>
      <select className="form-control" style={{ maxWidth: 200 }} value={status} onChange={e => setStatus(e.target.value)} aria-label="Status">
        <option value="">تمام حالتیں</option>
        {Object.keys(STATUS_LABELS).map(key => <option key={key} value={key}>{STATUS_LABELS[key]} ({key})</option>)}
      </select>
      <form onSubmit={e => { e.preventDefault(); load(); }} style={{ display: 'flex', gap: 8, flex: '1 1 260px' }}>
        <input className="form-control" value={search} onChange={e => setSearch(e.target.value)} placeholder="موضوع، ای میل یا Query تلاش کریں" />
        <button type="submit" className="btn btn-primary btn-sm">تلاش</button>
      </form>
    </div>

    <p className="text-sm text-gray">{Object.entries(data.counts || {}).map(([key, count]) => `${STATUS_LABELS[key] || key}: ${count}`).join(' · ') || '—'}</p>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {openError && <p role="alert" style={{ color: '#c53030' }}>{openError}</p>}
    {opened && <Modal onClose={() => setOpened(null)}>
      <div style={{ width: 'min(900px, 92vw)' }}>
        {opened.loading ? <p className="text-sm text-gray">ای میل کھل رہی ہے…</p> : <>
          <h3 dir="auto" style={{ marginTop: 0 }}>{opened.subject || '—'}</h3>
          <p className="text-sm text-gray" dir="ltr" style={{ margin: '0 0 4px' }}>From: {opened.sender} · To: {(opened.recipients || []).join(', ')} · {String(opened.created).slice(0, 16)} · {opened.status}</p>
          <p className="text-sm text-gray" style={{ marginTop: 0 }}>ری سیٹ لنک اور خفیہ ٹوکن چھپا دیے گئے ہیں۔</p>
          {opened.body_removed && <p className="text-sm">اس ای میل کا متن بھیجنے کے بعد سرور سے ہٹا دیا گیا تھا۔</p>}
          {opened.html ? <iframe title="Email body" sandbox="" srcDoc={opened.html} style={{ width: '100%', height: '60vh', border: '1px solid var(--border-color, #e5e7eb)', background: '#fff' }} />
            : opened.text ? <pre style={{ whiteSpace: 'pre-wrap', maxHeight: '60vh', overflow: 'auto' }}>{opened.text}</pre> : null}
          <div style={{ textAlign: 'end', marginTop: 10 }}><button type="button" className="btn btn-outline btn-sm" onClick={() => setOpened(null)}>بند کریں</button></div>
        </>}
      </div>
    </Modal>}

    {loading ? <p className="text-sm text-gray">لوڈ ہو رہا ہے…</p> : <div className="table-wrap">
      <table>
        <thead><tr><th>وقت</th><th>وصول کنندہ</th><th>موضوع</th><th>حالت</th><th>Query / حوالہ</th><th>خرابی</th></tr></thead>
        <tbody>
          {data.rows.map(row => <tr key={row.name}>
            <td dir="ltr">{String(row.created).slice(0, 16)}</td>
            <td dir="ltr">{row.recipients.map(r => r.recipient).join(', ') || '—'}</td>
            <td dir="auto"><button type="button" className="btn btn-ghost btn-sm" style={{ textAlign: 'start' }} onClick={() => openEmail(row.name)}>{row.subject || '—'}</button></td>
            <td><span style={{ color: STATUS_COLORS[row.status] || 'inherit', fontWeight: 600 }}>{STATUS_LABELS[row.status] || row.status}</span></td>
            <td>{row.reference_doctype === 'Query' && row.reference_name ? <Link to={`/queries/${encodeURIComponent(row.reference_name)}`}>{row.reference_name}</Link> : (row.reference_name || '—')}</td>
            <td dir="ltr" style={{ color: '#c53030', fontSize: '0.8rem' }}>{row.error || row.recipients.map(r => r.error).filter(Boolean).join('; ') || ''}</td>
          </tr>)}
          {data.rows.length === 0 && <tr><td colSpan={6} className="text-sm text-gray">کوئی ای میل نہیں ملی۔</td></tr>}
        </tbody>
      </table>
    </div>}
  </div>;
}
