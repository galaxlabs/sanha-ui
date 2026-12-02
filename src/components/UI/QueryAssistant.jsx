import { useEffect, useRef, useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { askQueryAssistant, getQueryAssistantHistory, getWebSearchAvailable } from '../../api/frappe';

const SOURCE_LABELS = { policy: 'SANHA پالیسی', knowledge: 'منظور شدہ ذریعہ', e_number: 'E-Number', pubchem: 'PubChem', team_comment: 'ٹیم تبصرہ', material_memory: 'مادہ یادداشت', web: 'انٹرنیٹ' };

/* In-Query assistant for Evaluation, Shariah Board and Admin. It only answers about this Query's halal evaluation. */
export default function QueryAssistant({ query }) {
  const [rows, setRows] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [webAvailable, setWebAvailable] = useState(false);
  const [useWeb, setUseWeb] = useState(false);
  const bottom = useRef(null);

  useEffect(() => { getWebSearchAvailable().then(data => setWebAvailable(!!data?.available)).catch(() => {}); }, []);

  useEffect(() => {
    let active = true;
    getQueryAssistantHistory(query).then(data => { if (active) setRows(data || []); }).catch(() => {});
    return () => { active = false; };
  }, [query]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [rows.length]);

  async function send(event) {
    event.preventDefault();
    const question = text.trim();
    if (question.length < 2) return;
    setBusy(true);
    setError('');
    try {
      const reply = await askQueryAssistant(query, question, webAvailable && useWeb);
      setRows(current => [...current, { name: reply.name, question, answer: reply.answer, refused: reply.refused, sources: reply.sources, user_name: 'آپ', creation: reply.created }]);
      setText('');
    } catch (err) {
      setError(err.message || 'جواب نہیں مل سکا۔');
    } finally {
      setBusy(false);
    }
  }

  return <section className="card" style={{ marginBottom: 18 }} aria-label="Query assistant">
    <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 0 }}><Bot size={18} /> Query اسسٹنٹ</h3>
    <p dir="auto" className="text-sm text-gray" style={{ marginTop: 0 }}>صرف اسی Query کی حلال جانچ کے بارے میں پوچھیں: مادہ، اجزاء، دستاویزات، ماخذ، پالیسی۔ یہ فیصلہ نہیں کرتا، اور کوڈ، تصویر، ویڈیو یا آواز کا کوئی کام نہیں کرتا۔</p>
    <div style={{ maxHeight: 420, overflowY: 'auto', display: 'grid', gap: 12 }} role="log" aria-live="polite">
      {rows.length === 0 && <p className="text-sm text-gray">ابھی کوئی سوال نہیں پوچھا گیا۔</p>}
      {rows.map(row => <div key={row.name} style={{ borderBottom: '1px solid var(--border-color, #e5e7eb)', paddingBottom: 10 }}>
        <div className="text-sm" dir="auto"><strong>{row.user_name || 'سوال'}:</strong> {row.question}</div>
        <div dir="rtl" style={{ whiteSpace: 'pre-wrap', marginTop: 6, lineHeight: 1.8, color: row.refused ? '#b45309' : 'inherit' }}>{row.answer}</div>
        {!!row.sources?.length && <div className="text-sm text-gray" style={{ marginTop: 4 }}>ماخذ: {row.sources.map((source, index) => <span key={index} style={{ marginInlineEnd: 8 }}>{source.url ? <a href={source.url} target="_blank" rel="noreferrer">{SOURCE_LABELS[source.kind] || source.kind}: {source.title}</a> : `${SOURCE_LABELS[source.kind] || source.kind}: ${source.title}`}</span>)}</div>}
      </div>)}
      <div ref={bottom} />
    </div>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {webAvailable && <label className="text-sm" style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 10 }}><input type="checkbox" checked={useWeb} onChange={e => setUseWeb(e.target.checked)} /> انٹرنیٹ پر بھی تلاش کریں (ماخذ کے لنک کے ساتھ)</label>}
    <form onSubmit={send} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
      <textarea className="form-control" dir="auto" rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="مثال: اس پولیمر میں کون سے additives عام ہوتے ہیں اور ان کا ماخذ کیا ہے؟" maxLength={2000} />
      <button type="submit" className="btn btn-primary" disabled={busy || text.trim().length < 2} aria-label="Send question"><Send size={16} />{busy ? '…' : ''}</button>
    </form>
  </section>;
}
