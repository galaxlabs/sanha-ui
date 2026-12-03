import { useEffect, useState } from 'react';
import * as api from '../../api/frappe';
import SelectField from './SelectField';

/* AI connections (OpenAI, Claude, Gemini, DeepSeek, Qwen) and which agent uses which one.
   Keys are typed here by an administrator, saved on the server, and never shown again. */
const AGENTS = [
  ['review', 'جائزہ لینے والا', 'ہر Query کا AI جائزہ'],
  ['assistant', 'Query اسسٹنٹ', 'اسٹاف کے سوالوں کے جواب'],
  ['memory', 'استاد / مادہ یادداشت', 'پرانے فیصلوں سے سیکھ کر مسودے'],
  ['vision', 'دستاویز پڑھنے والا', 'PDF اور تصویر سے متن'],
  ['chat', 'عام چیٹ اور خلاصے', 'AI اسسٹنٹ صفحہ، حوالوں کے خلاصے'],
];
const AGENT_LABEL = Object.fromEntries(AGENTS.map(([key, label]) => [key, label]));
const PROVIDER_HINT = {
  OpenAI: 'platform.openai.com → API keys', Claude: 'console.anthropic.com → API Keys', Gemini: 'aistudio.google.com → Get API key',
  DeepSeek: 'platform.deepseek.com → API keys', Qwen: 'Alibaba Cloud Model Studio → API keys',
};
// Filled in automatically; the connection test replaces it with a model the key can use.
const DEFAULT_MODEL = { Claude: 'claude-sonnet-5-5', Gemini: 'gemini-2.5-flash', OpenAI: 'gpt-4o-mini', DeepSeek: 'deepseek-chat', Qwen: 'qwen-plus' };
const blank = () => ({ title: '', provider: 'Claude', provider_region: 'International', model: DEFAULT_MODEL.Claude, api_key: '', enabled: 0, use_for_text: 1, use_for_vision: 0, priority: 10, max_output_tokens: 2048, daily_token_budget: 1000000, agents: [] });
const agentList = value => (Array.isArray(value) ? value : String(value || '').split(',')).map(a => a.trim()).filter(Boolean);

export default function ProviderProfiles() {
  const [rows, setRows] = useState([]);
  const [usage, setUsage] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [models, setModels] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const load = () => Promise.all([api.getProviderProfiles().then(setRows), api.getAgentUsage().then(setUsage).catch(() => {})]);
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const set = (field, value) => setForm(previous => ({ ...previous, [field]: value }));
  const toggleAgent = key => setForm(previous => {
    const current = agentList(previous.agents);
    const agents = current.includes(key) ? current.filter(a => a !== key) : [...current, key];
    return { ...previous, agents, use_for_vision: agents.includes('vision') ? 1 : previous.use_for_vision };
  });

  async function save(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      await api.saveProviderProfile({ ...form, agents: agentList(form.agents) }, editing);
      setForm(blank()); setEditing(null); await load();
      setMessage('کنکشن محفوظ ہو گیا۔ اب "جانچیں / ماڈل" دبا کر چابی جانچیں اور ماڈل چنیں، پھر "ترمیم" سے فعال کریں۔');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function test(row) {
    setBusy(true); setError('');
    try {
      const result = await api.testProviderConnection(row.name);
      setModels(previous => ({ ...previous, [row.name]: result.models }));
      setMessage(`${row.title}: ${result.status === 'authenticated_model_selected' ? `چابی درست؛ ماڈل خود منتخب ہوا: ${result.model}` : result.status === 'authenticated_model_listed' ? `چابی درست؛ ماڈل ${result.model} دستیاب ہے` : result.status} — ${result.models.length} ماڈل ملے۔ (کوئی جواب نہیں منگوایا گیا، اس لیے ٹوکن خرچ نہیں ہوئے۔)`);
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function edit(row) {
    const next = blank();
    Object.keys(next).forEach(key => { if (key !== 'api_key' && row[key] !== undefined && row[key] !== null) next[key] = row[key]; });
    next.agents = agentList(row.agents);
    setForm(next); setEditing(row.name); setError(''); setMessage('');
    document.getElementById('provider-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return <section className="card" style={{ marginBottom: 20 }}>
    <h3 style={{ marginTop: 0 }}>AI کنکشن اور ایجنٹ</h3>
    <p className="text-sm text-gray">ہر AI کمپنی (OpenAI، Claude، Gemini…) کا ایک کنکشن بنائیں اور بتائیں کہ کون سا ایجنٹ اسے استعمال کرے۔ ہر ایجنٹ پہلے اپنے لیے چنا گیا کنکشن آزماتا ہے (چھوٹا Priority نمبر پہلے)؛ وہ ناکام ہو یا روزانہ حد پوری ہو جائے تو باقی کنکشن بیک اپ بنتے ہیں۔ سب کنکشن ایک ساتھ نہیں چلتے۔</p>
    {error && <p role="alert" style={{ color: '#c53030' }}>{error}</p>}{message && <p role="status" style={{ color: '#15803d' }}>{message}</p>}

    {usage.length > 0 && <>
      <h4 style={{ marginBottom: 6 }}>کون سا ایجنٹ کون سا AI استعمال کر رہا ہے</h4>
      <div className="table-wrap"><table><thead><tr><th>ایجنٹ</th><th>پہلا AI</th><th>بیک اپ</th><th>آج کے ٹوکن</th><th>درخواستیں</th></tr></thead><tbody>
        {usage.map(row => <tr key={row.agent}><td><strong>{AGENT_LABEL[row.agent] || row.label}</strong></td><td>{row.first_connection || <span style={{ color: '#c53030' }}>کوئی نہیں</span>}</td><td className="text-sm">{row.fallbacks?.join('، ') || '—'}</td><td dir="ltr">{Number(row.tokens).toLocaleString()}</td><td>{row.calls}</td></tr>)}
      </tbody></table></div>
    </>}

    <h4 style={{ marginBottom: 6 }}>کنکشن</h4>
    <div className="table-wrap"><table><thead><tr><th>نام</th><th>کمپنی / ماڈل</th><th>ایجنٹ</th><th>Priority</th><th>چابی / حالت</th><th>آج کا استعمال</th><th></th></tr></thead><tbody>
      {rows.map(row => <tr key={row.name}>
        <td>{row.title}{row.setup_note && <small style={{ display: 'block' }}>{row.setup_note}</small>}</td>
        <td dir="ltr">{row.provider}<br /><small>{row.model || 'ماڈل نہیں چنا'}</small></td>
        <td className="text-sm">{agentList(row.agents).length ? agentList(row.agents).map(a => AGENT_LABEL[a]).join('، ') : 'سب (بیک اپ سمیت)'}{row.use_for_vision ? <div>دستاویز پڑھ سکتا ہے</div> : null}</td>
        <td>{row.priority}</td>
        <td className="text-sm">{row.key_configured ? 'چابی محفوظ' : <span style={{ color: '#c53030' }}>چابی نہیں</span>} · {row.enabled ? <span style={{ color: '#15803d' }}>فعال</span> : 'بند'}<small style={{ display: 'block' }}>{row.last_test_status || 'ابھی جانچا نہیں'}</small></td>
        <td dir="ltr" className="text-sm">{Number(row.usage?.tokens || 0).toLocaleString()} / {Number(row.daily_token_budget).toLocaleString()}<small style={{ display: 'block' }}>{row.usage?.calls || 0} calls</small></td>
        <td style={{ whiteSpace: 'nowrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => edit(row)}>ترمیم</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !row.key_configured} onClick={() => test(row)}>جانچیں / ماڈل</button>
          {!!row.enabled && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { try { await api.disableProviderProfile(row.name); await load(); } catch (e) { setError(e.message); } }}>بند کریں</button>}
        </td>
      </tr>)}
    </tbody></table></div>
    {!rows.length && <p>ابھی کوئی کنکشن نہیں۔</p>}

    <form id="provider-form" onSubmit={save} style={{ marginTop: 20, display: 'grid', gap: 12, borderTop: '1px solid var(--border-color, #e5e7eb)', paddingTop: 14 }}>
      <h4 style={{ margin: 0 }}>{editing ? 'کنکشن میں ترمیم' : 'نیا کنکشن (Claude، Gemini یا کوئی اور)'}</h4>
      {!editing && <ol className="text-sm" style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.9 }}>
        <li>کمپنی چنیں اور اس کی ویب سائٹ سے چابی (API key) لیں: <span dir="ltr">{PROVIDER_HINT[form.provider]}</span></li>
        <li>نام لکھیں، چابی خانے میں خود ڈالیں (چیٹ یا نوٹس میں کبھی نہیں)، ایجنٹ چنیں، اور "فعال" کے بغیر محفوظ کریں۔</li>
        <li>فہرست میں "جانچیں / ماڈل" دبائیں؛ چابی درست ہو تو ماڈل آ جائیں گے۔</li>
        <li>"ترمیم" میں ماڈل چنیں، "فعال" پر نشان لگائیں اور محفوظ کریں۔</li>
      </ol>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 12 }}>
        <label>نام<input className="form-control" required value={form.title} onChange={e => set('title', e.target.value)} placeholder="مثلاً Claude – جائزہ" /></label>
        <label>کمپنی<SelectField className="form-control" value={form.provider} onChange={e => { set('provider', e.target.value); set('model', DEFAULT_MODEL[e.target.value] || ''); }}>{['Claude', 'Gemini', 'OpenAI', 'DeepSeek', 'Qwen'].map(provider => <option key={provider}>{provider}</option>)}</SelectField></label>
        <label>ماڈل<input className="form-control" dir="ltr" list="provider-model-options" placeholder="خود بھر جاتا ہے؛ چاہیں تو فہرست سے بدلیں" value={form.model} onChange={e => set('model', e.target.value)} /><datalist id="provider-model-options">{(models[editing] || []).map(model => <option key={model} value={model} />)}</datalist></label>
      </div>
      {form.provider === 'Qwen' && <label>Qwen علاقہ<SelectField className="form-control" value={form.provider_region} onChange={e => set('provider_region', e.target.value)}><option value="International">International / Singapore</option><option value="China">China / Beijing</option></SelectField></label>}
      <label>چابی (API key)<input className="form-control" dir="ltr" type="password" autoComplete="new-password" value={form.api_key} placeholder={editing ? 'خالی چھوڑیں تو پرانی چابی رہے گی' : 'یہاں چابی ڈالیں'} onChange={e => set('api_key', e.target.value)} /></label>

      <fieldset style={{ border: '1px solid var(--border-color, #e5e7eb)', borderRadius: 8, padding: 10 }}>
        <legend className="text-sm" style={{ padding: '0 6px' }}>یہ کنکشن کون سے ایجنٹ استعمال کریں؟ (کوئی نہ چنیں تو سب کے لیے بیک اپ)</legend>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 6 }}>
          {AGENTS.map(([key, label, hint]) => <label key={key} className="text-sm" style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
            <input type="checkbox" checked={agentList(form.agents).includes(key)} onChange={() => toggleAgent(key)} />
            <span><strong>{label}</strong><br /><span className="text-gray">{hint}</span></span>
          </label>)}
        </div>
      </fieldset>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <label><input type="checkbox" checked={!!form.enabled} onChange={e => set('enabled', e.target.checked ? 1 : 0)} /> فعال</label>
        <label><input type="checkbox" checked={!!form.use_for_text} onChange={e => set('use_for_text', e.target.checked ? 1 : 0)} /> متن کے کام</label>
        <label><input type="checkbox" checked={!!form.use_for_vision} onChange={e => set('use_for_vision', e.target.checked ? 1 : 0)} /> دستاویز / تصویر پڑھنا</label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
        {[['priority', 'Priority (چھوٹا نمبر پہلے)', 0, 999], ['max_output_tokens', 'ایک جواب کے زیادہ سے زیادہ ٹوکن', 128, 8192], ['daily_token_budget', 'روزانہ ٹوکن کی حد', 0, 100000000]].map(([field, label, min, max]) => <label key={field}>{label}<input className="form-control" type="number" min={min} max={max} required value={form[field]} onChange={e => set(field, Number(e.target.value))} /></label>)}
      </div>
      <small className="text-gray">فعال کرنے کے لیے درست ماڈل اور چابی ضروری ہیں۔ روزانہ حد 0 ہو تو یہ کنکشن نئی درخواستیں نہیں لے گا۔ یہ گنتی ہمارا اندازہ ہے، کمپنی کا بل نہیں۔</small>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'محفوظ ہو رہا ہے…' : 'کنکشن محفوظ کریں'}</button>
        {editing && <button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setForm(blank()); }}>ترمیم ختم کریں</button>}
      </div>
    </form>
  </section>;
}
