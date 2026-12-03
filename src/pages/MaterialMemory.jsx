import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, XCircle, Save, RefreshCw } from 'lucide-react';
import { listMaterialMemory, saveMaterialMemory, generateMaterialMemory, getMaterialMemoryProgress, startMaterialMemoryBatch, redoMaterialMemory, redoAllMaterialMemoryDrafts } from '../api/frappe';

const STATUS_LABELS = { Draft: 'مسودہ', Approved: 'منظور شدہ', Rejected: 'مسترد' };
const STATUS_COLORS = { Draft: '#b45309', Approved: '#15803d', Rejected: '#6b7280' };

/* Material memory: what SANHA learned from its own decisions. The AI uses an entry only after an admin approves it. */
export default function MaterialMemory() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('Draft');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [queryName, setQueryName] = useState('');
  const [progress, setProgress] = useState(null);
  const editorRef = useRef(null);
  // Opening an entry brings the editor into view (the list can be long).
  useEffect(() => { if (editing?.name) editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [editing?.name]);

  const load = () => listMaterialMemory({ status, search }).then(setRows).catch(e => setError(e.message));
  useEffect(() => { load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadProgress = () => getMaterialMemoryProgress().then(setProgress).catch(() => {});
  useEffect(() => { loadProgress(); }, []);

  async function redo() {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await redoMaterialMemory(editing.name);
      setMessage(result.status === 'drafted' ? 'مسودہ نئے سرے سے بن گیا۔ دوبارہ کھول کر پڑھیں۔' : 'مسودہ نہیں بن سکا۔');
      setEditing(null); load();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function redoAll() {
    if (!window.confirm('تمام موجودہ مسودے نئے سرے سے بنیں گے (منظور شدہ نہیں بدلیں گے)۔ جاری رکھیں؟')) return;
    setBusy(true); setError(''); setMessage('');
    try { const result = await redoAllMaterialMemoryDrafts(); setMessage(`${result.queued} مسودے پس منظر میں نئے سرے سے بن رہے ہیں۔ چند منٹ بعد فہرست تازہ کریں۔`); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function batch() {
    setBusy(true); setError(''); setMessage('');
    try { const result = await startMaterialMemoryBatch(10); setMessage(`${result.queued} مزید مادوں کے مسودے پس منظر میں بن رہے ہیں۔ چند منٹ بعد "مسودہ" فہرست تازہ کریں۔`); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function save(nextStatus) {
    setBusy(true); setError(''); setMessage('');
    try {
      const { name, summary, halal_points, past_requests, material_type, notes } = editing;
      await saveMaterialMemory(name, { summary, halal_points, past_requests, material_type, notes, status: nextStatus });
      const at = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const noteLine = (notes || '').trim() ? ` ایڈمن نوٹ بھی محفوظ ہوا ("${notes.trim().slice(0, 60)}")؛ اسے مسودے پر لاگو کرنے کے لیے "دوبارہ بنائیں" دبائیں۔` : '';
      if (nextStatus === editing.status) {
        // Only saved: keep the entry open so the saved text and note stay in view.
        setEditing(current => ({ ...current, savedAt: at }));
        setMessage(`✓ ${editing.material} محفوظ ہو گیا (${at})۔${noteLine}`);
      } else {
        setMessage(`${nextStatus === 'Approved' ? `✓ ${editing.material} منظور ہو گیا؛ اب AI اسے استعمال کرے گا` : `${editing.material} مسترد کر دیا گیا`} (${at})۔ یہ اب "${nextStatus === 'Approved' ? 'منظور شدہ' : 'مسترد'}" فہرست میں ہے۔`);
        setEditing(null);
      }
      load();
      loadProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function generate(event) {
    event.preventDefault();
    if (!queryName.trim()) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await generateMaterialMemory(queryName.trim());
      setMessage(result.status === 'drafted' ? 'مسودہ بن گیا۔' : result.status === 'already_included' ? 'یہ Query پہلے سے اس مسودے میں شامل ہے۔' : 'اس Query کا حتمی فیصلہ نہیں ہوا، یا مادے کا نام خالی ہے۔');
      setStatus('Draft');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const set = (key, value) => setEditing(current => ({ ...current, [key]: value }));

  return <div className="page-body">
    <div className="page-header">
      <h1 style={{ margin: 0 }}>مادہ یادداشت</h1>
      <p className="text-sm text-gray" style={{ margin: 0 }}>SANHA کے اپنے فیصلوں سے سیکھی گئی معلومات۔ AI ہر فیصلہ شدہ Query کا پورا ریکارڈ پڑھتا ہے (خانے، workflow کی تاریخ، ٹیم تبصرے، پیغامات، ای میلز، اسسٹنٹ کے سوال) اور مسودہ بناتا ہے؛ کلائنٹ کا نام اور رابطہ معلومات شامل نہیں ہوتیں۔ AI اسے صرف ایڈمن کی منظوری کے بعد استعمال کرتا ہے۔</p>
    </div>

    {progress && <div className="card" style={{ margin: '12px 0', display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
      <span className="text-sm">فیصلہ شدہ مادے: <strong>{progress.decided_materials}</strong></span>
      <span className="text-sm">مسودے: <strong>{progress.counts?.Draft || 0}</strong> · منظور: <strong>{progress.counts?.Approved || 0}</strong> · مسترد: <strong>{progress.counts?.Rejected || 0}</strong></span>
      <span className="text-sm text-gray">پرانے فیصلوں سے روزانہ {progress.per_day} مادوں کے مسودے خود بنتے ہیں{progress.last_batch ? ` · آخری بار ${String(progress.last_batch.at).slice(0, 16)}: ${progress.last_batch.drafted ?? progress.last_batch.count}` : ''}</span>
      <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={batch}>ابھی 10 مزید بنائیں</button>
      {(progress.counts?.Draft || 0) > 0 && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={redoAll}>تمام مسودے دوبارہ بنائیں</button>}
    </div>}

    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '12px 0', alignItems: 'center' }}>
      {['Draft', 'Approved', 'Rejected', ''].map(value => <button key={value || 'all'} type="button" className={`btn btn-sm ${status === value ? 'btn-primary' : 'btn-outline'}`} onClick={() => setStatus(value)}>{value ? STATUS_LABELS[value] : 'سب'}</button>)}
      <form onSubmit={e => { e.preventDefault(); load(); }} style={{ display: 'flex', gap: 8, flex: '1 1 220px' }}>
        <input className="form-control" value={search} onChange={e => setSearch(e.target.value)} placeholder="مادہ تلاش کریں" />
        <button type="submit" className="btn btn-outline btn-sm"><RefreshCw size={14} /></button>
      </form>
      <form onSubmit={generate} style={{ display: 'flex', gap: 8, flex: '1 1 260px' }}>
        <input className="form-control" dir="ltr" value={queryName} onChange={e => setQueryName(e.target.value)} placeholder="Query-0000013503" />
        <button type="submit" className="btn btn-outline btn-sm" disabled={busy}>پرانے فیصلے سے مسودہ</button>
      </form>
    </div>

    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {message && <p role="status" style={{ color: 'var(--brand-700)' }}>{message}</p>}

    {editing && <div ref={editorRef} className="card" style={{ margin: '12px 0', scrollMarginTop: 70, border: '2px solid var(--brand-600, #2c9f98)' }}>
      <h3 style={{ marginTop: 0 }}>{editing.material}{editing.savedAt && <span className="text-sm" style={{ color: '#15803d', marginInlineStart: 10 }}>✓ محفوظ {editing.savedAt}</span>}</h3>
      <p className="text-sm text-gray" style={{ marginTop: 0 }}>سیکھا گیا: {(editing.source_queries || '').split(',').filter(Boolean).map(name => <Link key={name} to={`/queries/${encodeURIComponent(name)}`} style={{ marginInlineEnd: 8 }}>{name}</Link>)}</p>
      <label style={{ display: 'block', marginBottom: 10 }}><span className="text-sm">قسم یا گریڈ</span><input className="form-control" value={editing.material_type || ''} onChange={e => set('material_type', e.target.value)} /></label>
      <label style={{ display: 'block', marginBottom: 10 }}><span className="text-sm">خلاصہ</span><textarea className="form-control" dir="rtl" rows={12} style={{ fontSize: '1rem', lineHeight: 1.9, resize: 'vertical', minHeight: 260 }} value={editing.summary || ''} onChange={e => set('summary', e.target.value)} /></label>
      <label style={{ display: 'block', marginBottom: 10 }}><span className="text-sm">حلال کے لحاظ سے اہم نکات</span><textarea className="form-control" dir="rtl" rows={10} style={{ fontSize: '1rem', lineHeight: 1.9, resize: 'vertical', minHeight: 220 }} value={editing.halal_points || ''} onChange={e => set('halal_points', e.target.value)} /></label>
      <label style={{ display: 'block', marginBottom: 10 }}><span className="text-sm">کیا مانگا گیا، کس سے، اور کیا جواب ملا</span><textarea className="form-control" dir="rtl" rows={8} style={{ fontSize: '1rem', lineHeight: 1.9, resize: 'vertical', minHeight: 180 }} value={editing.past_requests || ''} onChange={e => set('past_requests', e.target.value)} /></label>
      <label style={{ display: 'block', marginBottom: 10 }}><span className="text-sm">ایڈمن نوٹ / درستی (AI اسے لازمی ہدایت مانتا ہے؛ لاگو کرنے کے لیے "دوبارہ بنائیں" دبائیں)</span><textarea className="form-control" dir="auto" rows={4} style={{ resize: 'vertical' }} value={editing.notes || ''} onChange={e => set('notes', e.target.value)} /></label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => save('Approved')}><CheckCircle size={14} /> منظور کریں</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => save(editing.status)}><Save size={14} /> صرف محفوظ کریں</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => save('Rejected')}><XCircle size={14} /> مسترد کریں</button>
        {editing.status === 'Draft' && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={redo}><RefreshCw size={14} /> دوبارہ بنائیں</button>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>بند کریں</button>
      </div>
    </div>}

    <div className="table-wrap">
      <table>
        <thead><tr><th>مادہ</th><th>قسم</th><th>حالت</th><th>خلاصہ</th><th>کتنی Queries</th><th>تاریخ</th></tr></thead>
        <tbody>
          {rows.map(row => <tr key={row.name}>
            <td><button type="button" className="btn btn-ghost btn-sm" style={{ textAlign: 'start' }} onClick={() => { setEditing({ ...row }); setMessage(''); }}>{row.material}</button>{(row.notes || '').trim() && <div className="text-sm" title={row.notes} style={{ color: '#b45309' }}>📝 نوٹ: {row.notes.slice(0, 50)}{row.notes.length > 50 ? '…' : ''}</div>}</td>
            <td dir="ltr">{row.material_type || '—'}</td>
            <td style={{ color: STATUS_COLORS[row.status], fontWeight: 600 }}>{STATUS_LABELS[row.status] || row.status}</td>
            <td dir="rtl" style={{ maxWidth: 420 }}>{(row.summary || '').slice(0, 140)}{(row.summary || '').length > 140 ? '…' : ''}</td>
            <td>{(row.source_queries || '').split(',').filter(Boolean).length}</td>
            <td dir="ltr">{String(row.approved_on || row.generated_on || row.modified || '').slice(0, 10)}</td>
          </tr>)}
          {rows.length === 0 && <tr><td colSpan={6} className="text-sm text-gray">کوئی اندراج نہیں۔ کسی Query کا حتمی فیصلہ ہونے پر مسودہ خود بنے گا۔</td></tr>}
        </tbody>
      </table>
    </div>
  </div>;
}
