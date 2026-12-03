import { useEffect, useState } from 'react';
import { Globe, Save } from 'lucide-react';
import { getWebSearchSettings, saveWebSearchSettings } from '../../api/frappe';

/* Internet search (Tavily) for the in-Query assistant. The key is saved on the server and never shown again. */
export default function WebSearchSettings() {
  const [state, setState] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [limit, setLimit] = useState(50);
  const [domains, setDomains] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const apply = data => { setState(data); setEnabled(!!data.enabled); setLimit(data.daily_limit || 50); setDomains(data.domains || ''); };
  useEffect(() => { getWebSearchSettings().then(apply).catch(e => setError(e.message)); }, []);

  async function save(event) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      apply(await saveWebSearchSettings({ enabled: enabled ? 1 : 0, daily_limit: limit, api_key: key, domains }));
      setKey('');
      setMessage('محفوظ ہو گیا۔');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="card" style={{ marginBottom: 18 }}>
    <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 0 }}><Globe size={18} /> انٹرنیٹ تلاش (Tavily)</h3>
    <p dir="auto" className="text-sm text-gray" style={{ marginTop: 0 }}>
      Query اسسٹنٹ میں اسٹاف کی درخواست پر انٹرنیٹ سے معلومات، ہر نتیجے کا لنک ماخذ کے طور پر۔ تلاش سے پہلے کلائنٹ، مینوفیکچرر اور سپلائر کے نام ہٹا دیے جاتے ہیں۔ key کے بغیر یہ بند رہتی ہے، اور باقی AI کام اس کے بغیر بھی چلتے ہیں۔
    </p>
    {state && <p className="text-sm">حالت: {state.enabled ? 'فعال' : 'بند'} · Key: {state.key_saved ? 'محفوظ ہے' : 'ابھی نہیں'} · آج کی تلاشیں: {state.used_today} / {state.daily_limit}</p>}
    <form onSubmit={save} style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
      <label><span className="text-sm">Tavily API key (نئی key ڈالنے پر ہی بدلے گی)</span>
        <input className="form-control" type="password" autoComplete="new-password" dir="ltr" value={key} onChange={e => setKey(e.target.value)} placeholder={state?.key_saved ? '•••••••• (محفوظ ہے)' : 'tvly-...'} />
      </label>
      <label><span className="text-sm">صرف ان سائٹس پر تلاش (ہر سطر میں ایک؛ تحقیق، ریگولیٹر، حلال اور OIC ذرائع)</span>
        <textarea className="form-control" dir="ltr" rows={8} style={{ fontFamily: 'monospace', fontSize: '0.85rem' }} value={domains} onChange={e => setDomains(e.target.value)} />
        <small className="text-gray">ان کے علاوہ کسی سائٹ کا نتیجہ نہیں آئے گا۔ خالی چھوڑ کر محفوظ کریں تو پہلے سے طے شدہ فہرست لاگو ہوگی۔</small>
      </label>
      <label><span className="text-sm">روزانہ زیادہ سے زیادہ تلاشیں</span>
        <input className="form-control" type="number" min={0} max={1000} value={limit} onChange={e => setLimit(Number(e.target.value))} />
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> انٹرنیٹ تلاش فعال کریں
      </label>
      <div><button type="submit" className="btn btn-primary btn-sm" disabled={busy}><Save size={14} /> محفوظ کریں</button></div>
    </form>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}
    {message && <p role="status" style={{ color: 'var(--brand-700)' }}>{message}</p>}
  </section>;
}
