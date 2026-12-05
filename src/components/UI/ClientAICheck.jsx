import { useEffect, useRef, useState } from 'react';
import { Sparkles, RefreshCw, CheckCircle2, XCircle, AlertTriangle, Info, Copy, Mail } from 'lucide-react';
import { clientCheckLatest, clientCheckStart, clientCheckStatus, clientCheckEmail } from '../../api/frappe';

const OUTLOOK = {
  looks_complete: { label: 'Looks complete', color: '#15803d', bg: '#ecfdf5' },
  may_need_more: { label: 'May need more', color: '#b45309', bg: '#fffbeb' },
  likely_return: { label: 'Likely to be returned', color: '#c53030', bg: '#fef2f2' },
};
const KIND = { ok: [CheckCircle2, '#15803d'], problem: [XCircle, '#c53030'], date: [AlertTriangle, '#b45309'], info: [Info, '#2563eb'] };

/* Reads the client's own saved documents with AI and says, at the client's level, what is missing or wrong,
   whether the query may come back, and offers a ready request email to the manufacturer or supplier. */
export default function ClientAICheck({ doc, onOutlook = null }) {
  const [result, setResult] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading | working | done | idle | failed
  const [note, setNote] = useState('');
  const [askEmail, setAskEmail] = useState(null); // null = not answered, false = no, true = yes
  const [email, setEmail] = useState(null);
  const [copied, setCopied] = useState('');
  const timer = useRef(null);

  // Tell the form what the AI concluded, so the checklist does not say "Ready" while the AI warns.
  useEffect(() => { onOutlook?.(phase === 'done' ? result?.outlook || '' : ''); }, [phase, result, onOutlook]);

  const poll = token => {
    timer.current = setTimeout(async () => {
      try {
        const state = await clientCheckStatus(token);
        if (state.status === 'complete' || state.status === 'failed') {
          setResult(state.result); setPhase(state.status === 'complete' ? 'done' : 'failed');
        } else poll(token);
      } catch (e) { setNote(e.message); setPhase('failed'); }
    }, 3000);
  };

  const start = async force => {
    setPhase('working'); setNote(''); setEmail(null); setAskEmail(null);
    try {
      const reply = await clientCheckStart(doc.name, force);
      if (reply.result) { setResult(reply.result); setPhase('done'); }
      else if (reply.token) poll(reply.token);
      else { setNote(reply.message || ''); setPhase('idle'); }
    } catch (e) { setNote(e.message); setPhase('failed'); }
  };

  useEffect(() => {
    let live = true;
    clientCheckLatest(doc.name).then(reply => {
      if (!live) return;
      if (reply?.result) { setResult(reply.result); setPhase('done'); }
      // Read new or changed documents automatically only while the client is still preparing the query.
      else if (['Draft', 'Returned', ''].includes(doc.workflow_state || '') && doc.raw_material && doc.query_types) start(false);
      else setPhase('idle');
    }).catch(() => live && setPhase('idle'));
    return () => { live = false; clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const writeEmail = async recipient => {
    try { setEmail(await clientCheckEmail(doc.name, recipient)); } catch (e) { setNote(e.message); }
  };

  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000); } catch { setNote('Copy failed; select the text and copy it.'); }
  };

  const outlook = OUTLOOK[result?.outlook] || null;
  const items = result?.request_items || [];
  const neededMissing = (result?.documents_needed || []).filter(d => !d.attached);
  const canEmail = items.length > 0 || neededMissing.length > 0;

  return <section className="card" style={{ margin: '12px 0', display: 'grid', gap: 10, borderLeft: '4px solid #7c3aed' }} aria-live="polite">
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <h3 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center', fontSize: 16 }}><Sparkles size={18} /> AI document check</h3>
      <button type="button" className="btn btn-ghost btn-sm" disabled={phase === 'working'} onClick={() => start(true)}><RefreshCw size={14} /> Check again</button>
    </div>
    <p className="text-sm text-gray" style={{ margin: 0 }}>AI guidance on your attached documents — not a SANHA decision. Save the query after adding documents to check them.</p>

    {phase === 'loading' && <p className="text-sm text-gray" style={{ margin: 0 }}>Loading…</p>}
    {phase === 'working' && <p className="text-sm" style={{ margin: 0 }}>Reading your documents… this can take up to a minute.</p>}
    {phase === 'idle' && <p className="text-sm text-gray" style={{ margin: 0 }}>{note || 'Enter the raw material and Query Type and save; the AI will say which documents it needs and read the ones you attach.'}</p>}
    {phase === 'failed' && <p className="text-sm" role="alert" style={{ margin: 0, color: '#c53030' }}>{result?.error || note || 'The AI check could not be completed.'}</p>}

    {phase === 'done' && result && <>
      {outlook && <div style={{ background: outlook.bg, color: outlook.color, borderRadius: 8, padding: '8px 12px' }}>
        <strong>{outlook.label}</strong>{result.outlook_text ? ` — ${result.outlook_text}` : ''}
      </div>}
      {result.summary && <p className="text-sm" style={{ margin: 0 }}>{result.summary}</p>}
      {(result.findings || []).length > 0 && <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
        {result.findings.map((f, i) => { const [Icon, color] = KIND[f.kind] || KIND.info; return <li key={i} className="text-sm" style={{ display: 'flex', gap: 6, color }}><Icon size={14} style={{ flex: 'none', marginTop: 3 }} /><span>{f.document ? <b>{f.document}: </b> : null}{f.text}</span></li>; })}
      </ul>}
      {(result.date_facts || []).length > 0 && <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
        {result.date_facts.map((text, i) => <li key={i} className="text-sm" style={{ display: 'flex', gap: 6, color: '#b45309' }}><AlertTriangle size={14} style={{ flex: 'none', marginTop: 3 }} /><span>{text}</span></li>)}
      </ul>}
      {(result.documents_needed || []).length > 0 && <div className="text-sm" style={{ display: 'grid', gap: 4 }}>
        <strong>Documents this raw material may need:</strong>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 3 }}>{result.documents_needed.map((d, i) => <li key={i} style={{ display: 'flex', gap: 6 }}>
          {d.attached ? <CheckCircle2 size={14} color="#15803d" style={{ flex: 'none', marginTop: 3 }} /> : <XCircle size={14} color="#c53030" style={{ flex: 'none', marginTop: 3 }} />}
          <span><b>{d.document}</b>{d.reason ? ` — ${d.reason}` : ''}</span>
        </li>)}</ul>
      </div>}
      {['may_need_more', 'likely_return'].includes(result.outlook) && ['Draft', 'Returned', ''].includes(doc.workflow_state || '') && <div className="text-sm" style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 12px' }}>
        The attached documents may not be enough, and SANHA may return this query to ask for more information.
        You can add the documents above first, or, if you still want to send it now, use <b>Save and Submit</b>.
      </div>}
      {items.length > 0 && <div className="text-sm" style={{ display: 'grid', gap: 4 }}>
        <strong>You may need to obtain:</strong>
        <ul style={{ margin: 0, paddingInlineStart: 18 }}>{items.map((r, i) => <li key={i}>{r.item} <span className="text-gray">(from the {r.ask_from})</span></li>)}</ul>
      </div>}
      <p className="text-xs text-gray" style={{ margin: 0 }}>Documents read: {result.documents_read}/{result.documents_total} · checked {String(result.checked_at || '').slice(0, 16)}</p>

      {canEmail && askEmail === null && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', background: '#f5f3ff', borderRadius: 8, padding: '8px 12px' }}>
        <span className="text-sm">Shall I write an email to request this information?</span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setAskEmail(true)}>Yes</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setAskEmail(false)}>No</button>
      </div>}

      {askEmail && !email && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="text-sm">Send it to:</span>
        <button type="button" className="btn btn-outline btn-sm" disabled={!doc.manufacturer} onClick={() => writeEmail('manufacturer')}><Mail size={14} /> Manufacturer{doc.manufacturer ? ` — ${doc.manufacturer}` : ' (name not entered)'}</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={!doc.supplier} onClick={() => writeEmail('supplier')}><Mail size={14} /> Supplier{doc.supplier ? ` — ${doc.supplier}` : ' (name not entered)'}</button>
      </div>}

      {email && <div style={{ display: 'grid', gap: 6 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="text-sm"><b>Subject:</b> {email.subject}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => copy(email.subject, 'subject')}><Copy size={13} /> {copied === 'subject' ? 'Copied' : 'Copy subject'}</button>
        </div>
        <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 14, lineHeight: 1.6, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: 14, maxHeight: 360, overflow: 'auto' }}>{email.body}</pre>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => copy(email.body, 'body')}><Copy size={13} /> {copied === 'body' ? 'Copied' : 'Copy email text'}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEmail(null)}>Choose another recipient</button>
        </div>
      </div>}
      {note && phase === 'done' && <p className="text-sm" style={{ margin: 0, color: '#c53030' }}>{note}</p>}
    </>}
  </section>;
}
