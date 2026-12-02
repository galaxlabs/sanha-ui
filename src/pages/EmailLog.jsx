import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Search, X } from 'lucide-react';
import { getEmailLog, getEmailMessage } from '../api/frappe';
import Modal from '../components/UI/Modal';

const STATUS_COLORS = { Sent: '#15803d', 'Not Sent': '#b45309', Sending: '#2563eb', Error: '#c53030', Expired: '#6b7280', 'Partially Sent': '#b45309' };
const STATUS_LABELS = { Sent: 'گئی', 'Not Sent': 'ابھی نہیں گئی', Sending: 'جا رہی ہے', Error: 'خرابی', Expired: 'ختم', 'Partially Sent': 'کچھ کو گئی' };
const KIND_LABELS = { query: 'Query', account: 'اکاؤنٹ / پاس ورڈ', reminder: 'ماہانہ ای میل', other: 'دیگر' };
const PAGE = 100;

const formatTime = value => {
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
  return date.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const pill = (color, active) => ({
  border: `1px solid ${active ? color : 'var(--border-color, #e5e7eb)'}`, background: active ? color : 'transparent',
  color: active ? '#fff' : 'inherit', borderRadius: 999, padding: '4px 12px', cursor: 'pointer', fontSize: '0.85rem',
});

/* Outgoing email log for administrators: who, which subject, which client, sent or not. */
export default function EmailLog() {
  const [data, setData] = useState({ rows: [], counts: {}, kinds: {}, has_more: false });
  const [filters, setFilters] = useState({ status: '', kind: '', from_date: '', to_date: '' });
  const [search, setSearch] = useState('');
  const [start, setStart] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(null);
  const [openError, setOpenError] = useState('');

  const openEmail = name => {
    setOpened({ name, loading: true });
    setOpenError('');
    getEmailMessage(name).then(setOpened).catch(e => { setOpened(null); setOpenError(e.message); });
  };

  const load = (offset = 0) => {
    setLoading(true);
    setError('');
    getEmailLog({ ...filters, search, start: offset, limit: PAGE })
      .then(result => { setData(result); setStart(offset); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(0); }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (field, value) => setFilters(current => ({ ...current, [field]: current[field] === value && (field === 'status' || field === 'kind') ? '' : value }));
  const anyFilter = filters.status || filters.kind || filters.from_date || filters.to_date || search;
  const total = Object.values(data.counts || {}).reduce((sum, count) => sum + count, 0);

  return <div className="page-body">
    <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div>
        <h1 style={{ margin: 0 }}>ای میل لاگ</h1>
        <p className="text-sm text-gray" style={{ margin: 0 }}>کس کو، کس موضوع پر، کس کلائنٹ کے لیے، اور ای میل گئی یا نہیں۔ موضوع پر کلک کر کے ای میل پڑھیں۔ صرف ایڈمن کے لیے۔</p>
      </div>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => load(start)} disabled={loading}><RefreshCw size={14} /> تازہ کریں</button>
    </div>

    <div className="card" style={{ display: 'grid', gap: 10, margin: '12px 0', padding: 14 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="text-sm text-gray" style={{ minWidth: 48 }}>حالت:</span>
        {Object.keys(STATUS_LABELS).map(key => <button key={key} type="button" style={pill(STATUS_COLORS[key], filters.status === key)} onClick={() => set('status', key)}>
          {STATUS_LABELS[key]}{data.counts?.[key] ? ` (${data.counts[key]})` : ''}
        </button>)}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="text-sm text-gray" style={{ minWidth: 48 }}>قسم:</span>
        {Object.keys(KIND_LABELS).map(key => <button key={key} type="button" style={pill('var(--brand-600, #15803d)', filters.kind === key)} onClick={() => set('kind', key)}>
          {KIND_LABELS[key]}{data.kinds?.[key] ? ` (${data.kinds[key]})` : ''}
        </button>)}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
        <label className="text-sm">سے<input type="date" className="form-control" value={filters.from_date} onChange={e => set('from_date', e.target.value)} /></label>
        <label className="text-sm">تک<input type="date" className="form-control" value={filters.to_date} onChange={e => set('to_date', e.target.value)} /></label>
        <form onSubmit={e => { e.preventDefault(); load(0); }} style={{ display: 'flex', gap: 8, flex: '1 1 260px' }}>
          <input className="form-control" value={search} onChange={e => setSearch(e.target.value)} placeholder="موضوع، ای میل، کلائنٹ یا Query" />
          <button type="submit" className="btn btn-primary btn-sm"><Search size={14} /> تلاش</button>
        </form>
        {anyFilter && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSearch(''); setFilters({ status: '', kind: '', from_date: '', to_date: '' }); }}><X size={14} /> فلٹر ہٹائیں</button>}
      </div>
    </div>

    <p className="text-sm text-gray">اس صفحے پر {total} ای میلز{start ? ` (${start + 1} سے آگے)` : ''}</p>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {openError && <p role="alert" style={{ color: '#c53030' }}>{openError}</p>}
    {opened && <Modal onClose={() => setOpened(null)}>
      <div style={{ width: 'min(900px, 92vw)' }}>
        {opened.loading ? <p className="text-sm text-gray">ای میل کھل رہی ہے…</p> : <>
          <h3 dir="auto" style={{ marginTop: 0 }}>{opened.subject || '—'}</h3>
          <p className="text-sm text-gray" dir="ltr" style={{ margin: '0 0 4px' }}>From: {opened.sender} · To: {(opened.recipients || []).join(', ')} · {formatTime(opened.created)} · {opened.status}</p>
          <p className="text-sm text-gray" style={{ marginTop: 0 }}>ری سیٹ لنک اور خفیہ ٹوکن چھپا دیے گئے ہیں۔</p>
          {opened.body_removed && <p className="text-sm">اس ای میل کا متن بھیجنے کے بعد سرور سے ہٹا دیا گیا تھا۔</p>}
          {opened.html ? <iframe title="Email body" sandbox="" srcDoc={opened.html} style={{ width: '100%', height: '60vh', border: '1px solid var(--border-color, #e5e7eb)', background: '#fff' }} />
            : opened.text ? <pre style={{ whiteSpace: 'pre-wrap', maxHeight: '60vh', overflow: 'auto' }}>{opened.text}</pre> : null}
          <div style={{ textAlign: 'end', marginTop: 10 }}><button type="button" className="btn btn-outline btn-sm" onClick={() => setOpened(null)}>بند کریں</button></div>
        </>}
      </div>
    </Modal>}

    {loading ? <p className="text-sm text-gray">لوڈ ہو رہا ہے…</p> : <div className="table-wrap" style={{ maxHeight: '70vh', overflow: 'auto' }}>
      <table>
        <thead style={{ position: 'sticky', top: 0, zIndex: 1, background: 'var(--card-bg, #fff)' }}>
          <tr><th>وقت</th><th>موضوع</th><th>وصول کنندہ</th><th>کلائنٹ</th><th>قسم</th><th>حالت</th><th>Query</th></tr>
        </thead>
        <tbody>
          {data.rows.map(row => {
            const emails = row.recipients.map(r => r.recipient);
            const problem = row.error || row.recipients.map(r => r.error).filter(Boolean).join('; ');
            return <tr key={row.name}>
              <td dir="ltr" style={{ whiteSpace: 'nowrap' }}>{formatTime(row.created)}</td>
              <td dir="auto" style={{ maxWidth: 360 }}>
                <button type="button" className="btn btn-ghost btn-sm" style={{ textAlign: 'start', whiteSpace: 'normal', fontWeight: 600 }} onClick={() => openEmail(row.name)} title="ای میل پڑھیں">{row.subject || '—'}</button>
                {problem && <div dir="ltr" title={problem} style={{ color: '#c53030', fontSize: '0.75rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 340 }}>{problem}</div>}
              </td>
              <td dir="ltr" title={emails.join(', ')}>{emails[0] || '—'}{emails.length > 1 && <span className="text-gray"> +{emails.length - 1}</span>}</td>
              <td dir="auto">{row.client_name || '—'}</td>
              <td><span className="text-sm">{KIND_LABELS[row.kind] || row.kind}</span></td>
              <td><span style={{ color: STATUS_COLORS[row.status] || 'inherit', fontWeight: 600, whiteSpace: 'nowrap' }}>● {STATUS_LABELS[row.status] || row.status}</span></td>
              <td>{row.reference_doctype === 'Query' && row.reference_name ? <Link to={`/queries/${encodeURIComponent(row.reference_name)}`}>{row.reference_name}</Link> : '—'}</td>
            </tr>;
          })}
          {data.rows.length === 0 && <tr><td colSpan={7} className="text-sm text-gray">کوئی ای میل نہیں ملی۔</td></tr>}
        </tbody>
      </table>
    </div>}
    <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
      <button type="button" className="btn btn-outline btn-sm" disabled={loading || start === 0} onClick={() => load(Math.max(0, start - PAGE))}>پچھلی</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={loading || !data.has_more} onClick={() => load(start + PAGE)}>اگلی</button>
    </div>
  </div>;
}
