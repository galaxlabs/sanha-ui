import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getClients, downloadBulkTemplate, bulkImportPreview, bulkImportCreate } from '../api/frappe';

const readAsDataUrl = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('The file could not be read.'));
  reader.readAsDataURL(file);
});

/* Clients (and SANHA staff for a chosen client) create many Draft queries at once from the Excel template. */
export default function BulkImport() {
  const { isAdmin, hasRole } = useAuth();
  const staff = isAdmin() || hasRole('Evaluation') || hasRole('SB User');
  const [clients, setClients] = useState([]);
  const [client, setClient] = useState('');
  const [file, setFile] = useState(null);
  const [check, setCheck] = useState(null);
  const [skipExisting, setSkipExisting] = useState(true);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { if (staff) getClients().then(setClients).catch(() => {}); }, [staff]);

  const run = async (label, work) => {
    setBusy(label); setError('');
    try { return await work(); } catch (e) { setError(e.message); return null; } finally { setBusy(''); }
  };

  const choose = async picked => {
    setResult(null); setCheck(null);
    if (!picked) { setFile(null); return; }
    const data = await readAsDataUrl(picked);
    const next = { name: picked.name, data };
    setFile(next);
    const checked = await run('check', () => bulkImportPreview(next.name, next.data, client));
    if (checked) setCheck(checked);
  };

  const recheck = async () => {
    if (!file) return;
    const checked = await run('check', () => bulkImportPreview(file.name, file.data, client));
    if (checked) setCheck(checked);
  };

  const create = async () => {
    const done = await run('create', () => bulkImportCreate(file.name, file.data, client, skipExisting));
    if (done) { setResult(done); setCheck(null); setFile(null); }
  };

  const warned = check ? check.rows.filter(row => !row.errors.length && row.warnings.length).length : 0;
  const willCreate = check ? check.ok - (skipExisting ? warned : 0) : 0;

  return <div className="page-body" style={{ maxWidth: 1200, margin: '0 auto' }}>
    <div className="page-header">
      <h1 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><FileSpreadsheet size={22} /> Bulk Import</h1>
      <p className="text-sm text-gray" style={{ margin: 0 }}>Create many queries at once from an Excel file. Each row becomes a Draft query; attach its documents and submit it.</p>
      <p className="text-sm text-gray" dir="rtl" style={{ margin: 0 }}>ایکسل فائل سے ایک ساتھ کئی Queries بنائیں۔ ہر سطر ایک Draft بنے گی؛ پھر اس میں دستاویزات لگا کر جمع کرائیں۔</p>
    </div>

    {error && <div className="card" role="alert" style={{ borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c', marginTop: 12 }}>{error}</div>}

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 14 }}>
      <section className="card" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
        <h3 style={{ margin: 0 }}>1. Download the template</h3>
        <p className="text-sm text-gray" style={{ margin: 0 }}>The Excel file has a Query Type drop-down, an Instructions sheet and an example. Do not rename the columns.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => run('template', () => downloadBulkTemplate('xlsx'))}><Download size={14} /> Excel template (.xlsx)</button>
          <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => run('template', () => downloadBulkTemplate('csv'))}><Download size={14} /> CSV</button>
        </div>
      </section>

      <section className="card" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
        <h3 style={{ margin: 0 }}>2. Fill one row per raw material</h3>
        <ul className="text-sm" style={{ margin: 0, paddingInlineStart: 18, lineHeight: 1.7 }}>
          <li><b>Raw Material</b> and <b>Query Type</b> are required.</li>
          <li>Write manufacturer and supplier names exactly as on their certificates.</li>
          <li>If you buy directly from the manufacturer, write the manufacturer's name as Supplier too.</li>
          <li>Up to 300 rows per file.</li>
        </ul>
      </section>

      <section className="card" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
        <h3 style={{ margin: 0 }}>3. Upload and check</h3>
        {staff && <label className="text-sm" style={{ display: 'grid', gap: 4 }}>Client (or give a Client Code in each row)
          <input className="form-control" list="bulk-clients" value={client} placeholder="Client name" onChange={e => { setClient(e.target.value); setCheck(null); }} onBlur={recheck} />
          <datalist id="bulk-clients">{clients.map(row => <option key={row.name} value={row.name}>{row.client_code}</option>)}</datalist>
        </label>}
        <label className="btn btn-outline btn-sm" style={{ justifySelf: 'start', cursor: busy ? 'wait' : 'pointer' }}>
          <Upload size={14} /> {file ? file.name : 'Choose .xlsx or .csv file'}
          <input type="file" accept=".xlsx,.csv" hidden disabled={!!busy} onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {busy === 'check' && <p className="text-sm text-gray" style={{ margin: 0 }}>Checking rows…</p>}
      </section>
    </div>

    {check && <section className="card" style={{ marginTop: 14, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <strong>{check.rows.length} rows</strong>
        <span style={{ color: '#15803d' }}><CheckCircle2 size={14} /> {check.ok} ready</span>
        {warned > 0 && <span style={{ color: '#b45309' }}><AlertTriangle size={14} /> {warned} already exist</span>}
        {check.bad > 0 && <span style={{ color: '#c53030' }}><XCircle size={14} /> {check.bad} with problems (will be skipped)</span>}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="table" style={{ width: '100%', fontSize: 13 }}>
          <thead><tr><th>Row</th><th>Raw Material</th><th>Query Type</th><th>Manufacturer</th><th>Supplier</th>{staff && <th>Client</th>}<th>Check</th></tr></thead>
          <tbody>{check.rows.map(row => <tr key={row.row} style={{ background: row.errors.length ? '#fef2f2' : row.warnings.length ? '#fffbeb' : undefined }}>
            <td>{row.row}</td><td>{row.raw_material || '—'}</td><td>{row.query_types || '—'}</td><td>{row.manufacturer || '—'}</td><td>{row.supplier || '—'}</td>
            {staff && <td>{row.client || '—'}</td>}
            <td style={{ color: row.errors.length ? '#c53030' : row.warnings.length ? '#b45309' : '#15803d' }}>{[...row.errors, ...row.warnings].join(' ') || 'Ready'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {warned > 0 && <label className="text-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input type="checkbox" checked={skipExisting} onChange={e => setSkipExisting(e.target.checked)} /> Skip rows whose material already has a query
      </label>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" disabled={!!busy || willCreate < 1} onClick={create}>{busy === 'create' ? 'Creating…' : `Create ${willCreate} draft ${willCreate === 1 ? 'query' : 'queries'}`}</button>
        <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => { setCheck(null); setFile(null); }}>Cancel</button>
      </div>
    </section>}

    {result && <section className="card" style={{ marginTop: 14, display: 'grid', gap: 8 }}>
      <h3 style={{ margin: 0, color: '#15803d' }}><CheckCircle2 size={18} /> {result.created.length} draft {result.created.length === 1 ? 'query' : 'queries'} created</h3>
      <p className="text-sm" style={{ margin: 0 }}><b>Next step:</b> open each draft, attach its documents (halal certificate, specification, etc.) and submit it.</p>
      {result.skipped.length > 0 && <p className="text-sm text-gray" style={{ margin: 0 }}>Skipped rows: {result.skipped.join(', ')}</p>}
      <ul style={{ margin: 0, paddingInlineStart: 18, lineHeight: 1.8 }}>{result.created.map(row => <li key={row.name}><Link to={`/queries/${row.name}`}>{row.name}</Link> — {row.raw_material}</li>)}</ul>
    </section>}
  </div>;
}
