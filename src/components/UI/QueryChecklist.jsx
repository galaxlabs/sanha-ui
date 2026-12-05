import { useEffect, useState } from 'react';
import { ClipboardCheck, CheckCircle2, XCircle, AlertTriangle, Info } from 'lucide-react';
import { checkQueryGuidance } from '../../api/frappe';

const LOOK = {
  missing: { icon: XCircle, color: '#c53030' },
  warn: { icon: AlertTriangle, color: '#b45309' },
  info: { icon: Info, color: '#2563eb' },
};

/* Live checklist for the Query on screen: documents its Query Type needs, what is missing, expiry problems.
   Rule-based (set by SANHA in Settings > Query Types), so it is free and never gives a halal opinion. */
export default function QueryChecklist({ doc, onUseName = null, aiOutlook = '' }) {
  const [result, setResult] = useState(null);
  const values = {
    query_types: doc.query_types || '', raw_material: doc.raw_material || '', manufacturer: doc.manufacturer || '',
    supplier: doc.supplier || '', manufacturer_contact: doc.manufacturer_contact || '', supplier_contact: doc.supplier_contact || '', workflow_state: doc.workflow_state || 'Draft',
    documents: (doc.documents || []).map(row => ({ documents: row.documents || '', attachment: row.attachment || '', issue_date: row.issue_date || '', expiry_date: row.expiry_date || '' })),
  };
  const key = JSON.stringify(values);

  useEffect(() => {
    const timer = setTimeout(() => checkQueryGuidance(values).then(setResult).catch(() => {}), 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!result) return null;
  const aiWarns = ['may_need_more', 'likely_return'].includes(aiOutlook);
  return <section className="card" style={{ margin: '12px 0', borderLeft: `4px solid ${result.ready ? '#15803d' : '#b45309'}`, display: 'grid', gap: 8 }} aria-live="polite">
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <h3 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center', fontSize: 16 }}><ClipboardCheck size={18} /> Checklist{result.query_type ? ` — ${result.query_type}` : ''}</h3>
      <strong style={{ color: result.ready && !aiWarns ? '#15803d' : '#b45309', fontSize: 14 }}>{result.ready && aiWarns ? 'Can be submitted — but see the AI check below: the documents may not be enough.' : result.next_step}</strong>
    </div>
    {result.guidance && <p className="text-sm" style={{ margin: 0 }}>{result.guidance}</p>}
    {result.documents.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {result.documents.map(row => <span key={row.document_type} title={row.note || undefined} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', padding: '3px 10px', borderRadius: 999, fontSize: 13,
        background: row.attached ? '#ecfdf5' : row.requirement === 'Required' ? '#fef2f2' : '#f1f5f9', color: row.attached ? '#15803d' : row.requirement === 'Required' ? '#c53030' : '#475569' }}>
        {row.attached ? <CheckCircle2 size={13} /> : <XCircle size={13} />} {row.document_type}{row.requirement === 'Recommended' ? ' (recommended)' : ''}
      </span>)}
    </div>}
    {result.items.length > 0 && <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
      {result.items.map((item, index) => { const { icon: Icon, color } = LOOK[item.kind] || LOOK.info; return <li key={index} className="text-sm" style={{ display: 'flex', gap: 6, alignItems: 'flex-start', color }}><Icon size={14} style={{ flex: 'none', marginTop: 3 }} /> <span>{item.text}</span></li>; })}
    </ul>}
    {onUseName && (result.names || []).filter(n => n.suggestion).map(n => <div key={n.field} className="text-sm" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => onUseName(n.field, n.suggestion)}>Use “{n.suggestion}”</button>
      <span className="text-gray">as the {{ raw_material: 'raw material name', manufacturer: 'manufacturer name', supplier: 'supplier name', manufacturer_contact: 'manufacturer email / phone', supplier_contact: 'supplier email / phone' }[n.field] || n.field}</span>
    </div>)}
    {result.ready && result.items.length === 0 && <p className="text-sm" style={{ margin: 0, color: '#15803d' }}><CheckCircle2 size={14} /> Everything needed is in place.</p>}
  </section>;
}
