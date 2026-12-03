import { useEffect, useState } from 'react';
import { BookA, Save, RotateCcw } from 'lucide-react';
import { getAiGlossary, saveAiGlossary } from '../../api/frappe';

/* Administrators: the Urdu terms every AI text must use (review, in-Query assistant, material memory). */
export default function AiGlossarySettings() {
  const [data, setData] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const apply = value => { setData(value); setText(value.glossary); };
  useEffect(() => { getAiGlossary().then(apply).catch(e => setError(e.message)); }, []);

  async function save(reset = false) {
    setBusy(true); setError(''); setMessage('');
    try { apply(await saveAiGlossary(text, reset)); setMessage(reset ? 'پہلے سے طے شدہ فہرست واپس آ گئی۔' : 'محفوظ ہو گیا؛ اگلے تمام AI جوابات انہی الفاظ سے ہوں گے۔'); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return <section className="card" style={{ marginBottom: 18, display: 'grid', gap: 8 }}>
    <h3 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><BookA size={18} /> SANHA کی اصطلاحات</h3>
    <p className="text-sm text-gray" style={{ margin: 0 }}>AI جائزہ، Query اسسٹنٹ اور مادہ یادداشت یہی الفاظ استعمال کریں گے۔ ہر سطر میں ایک: انگریزی لفظ = درست اردو لفظ (غلط لفظ بریکٹ میں)۔ مثال: milk fat = دودھ کی چکنائی (چربی نہیں)۔</p>
    <textarea className="form-control" dir="auto" rows={10} style={{ fontSize: '1rem', lineHeight: 1.8 }} value={text} onChange={e => setText(e.target.value)} />
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || !data || text === data.glossary} onClick={() => save(false)}><Save size={14} /> محفوظ کریں</button>
      {data?.customised && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => save(true)}><RotateCcw size={14} /> پہلے سے طے شدہ فہرست</button>}
    </div>
    {error && <p role="alert" style={{ color: '#c53030', margin: 0 }}>{error}</p>}
    {message && <p role="status" style={{ color: '#15803d', margin: 0 }}>{message}</p>}
  </section>;
}
