import { useEffect, useState } from 'react';
import { Plus, Trash2, Lightbulb, Save, X } from 'lucide-react';
import { getDocumentTypes, getQueryTypeRules, suggestQueryTypeDocuments, saveQueryTypeRules } from '../../api/frappe';

/* Administrators: which documents a Query Type needs. Clients see these as a checklist on their query. */
export default function QueryTypeRules({ queryType, onClose }) {
  const [rows, setRows] = useState([]);
  const [guidance, setGuidance] = useState('');
  const [types, setTypes] = useState([]);
  const [suggestion, setSuggestion] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    getDocumentTypes().then(list => setTypes(list.map(row => row.name))).catch(() => {});
    getQueryTypeRules(queryType).then(rules => { setRows(rules?.documents || []); setGuidance(rules?.guidance || ''); }).catch(e => setError(e.message));
  }, [queryType]);

  const change = (index, key, value) => setRows(list => list.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const addRow = name => setRows(list => (name && list.some(row => row.document_type === name) ? list : [...list, { document_type: name || '', requirement: 'Required', note: '' }]));

  const suggest = async () => {
    setBusy(true); setError('');
    try { setSuggestion(await suggestQueryTypeDocuments(queryType)); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const save = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const saved = await saveQueryTypeRules(queryType, rows.filter(row => row.document_type), guidance);
      setRows(saved.documents); setGuidance(saved.guidance);
      setMessage('محفوظ ہو گیا۔ اب کلائنٹ کو اس قسم کی Query پر یہی فہرست نظر آئے گی۔');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return <div className="card mb-4" style={{ borderLeft: '4px solid #2c9f98', display: 'grid', gap: 10 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <h4 style={{ margin: 0 }}>Documents needed — {queryType}</h4>
      <button type="button" className="btn btn-ghost btn-sm btn-icon" aria-label="Close" onClick={onClose}><X size={16} /></button>
    </div>
    <p className="text-sm text-gray" style={{ margin: 0 }}>یہاں طے کریں کہ اس قسم کی Query کے لیے کون سی دستاویزات لازمی ہیں اور کون سی تجویز کردہ۔ کلائنٹ کو اپنی Query پر یہی فہرست ✓/✗ کے ساتھ نظر آئے گی۔ نوٹ انگریزی میں لکھیں، کیونکہ کلائنٹ کو یہی دکھے گا۔</p>

    <label className="text-sm" style={{ display: 'grid', gap: 4 }}>Guidance for clients (optional)
      <textarea className="form-control" rows={2} value={guidance} onChange={e => setGuidance(e.target.value)} placeholder="e.g. Packaging that touches food: the halal certificate must name this exact product." />
    </label>

    {rows.length === 0 && <p className="text-sm text-gray" style={{ margin: 0 }}>ابھی کوئی دستاویز طے نہیں۔ نیچے سے شامل کریں، یا پرانی منظور شدہ Queries سے تجویز دیکھیں۔</p>}
    {rows.map((row, index) => <div key={index} style={{ display: 'grid', gridTemplateColumns: 'minmax(160px,1fr) 150px minmax(200px,2fr) auto', gap: 8, alignItems: 'center' }}>
      <select className="form-control" value={row.document_type} onChange={e => change(index, 'document_type', e.target.value)} aria-label="Document type">
        <option value="">Choose document…</option>
        {types.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
      <select className="form-control" value={row.requirement} onChange={e => change(index, 'requirement', e.target.value)} aria-label="Requirement">
        <option value="Required">Required</option>
        <option value="Recommended">Recommended</option>
      </select>
      <input className="form-control" value={row.note} onChange={e => change(index, 'note', e.target.value)} placeholder="Note for the client (optional)" aria-label="Note" />
      <button type="button" className="btn btn-danger btn-sm btn-icon" aria-label="Remove" onClick={() => setRows(list => list.filter((_, i) => i !== index))}><Trash2 size={13} /></button>
    </div>)}

    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => addRow('')}><Plus size={14} /> Add document</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={suggest}><Lightbulb size={14} /> پرانی منظوریوں سے تجویز</button>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}><Save size={14} /> Save</button>
    </div>

    {suggestion && <div className="text-sm" style={{ background: '#f8fafa', border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, display: 'grid', gap: 6 }}>
      <span>{suggestion.approved} منظور شدہ Queries میں یہ دستاویزات لگی تھیں (صرف تجویز؛ فیصلہ آپ کا):</span>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{suggestion.documents.map(row => <button key={row.document_type} type="button" className="btn btn-outline btn-sm" disabled={rows.some(r => r.document_type === row.document_type)} onClick={() => addRow(row.document_type)}>
        + {row.document_type} · {row.share}%
      </button>)}</div>
    </div>}
    {message && <p className="text-sm" style={{ margin: 0, color: '#15803d' }}>{message}</p>}
    {error && <p className="text-sm" role="alert" style={{ margin: 0, color: '#c53030' }}>{error}</p>}
  </div>;
}
