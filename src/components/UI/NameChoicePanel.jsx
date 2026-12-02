import { useEffect, useState } from 'react';
import { Check, RotateCcw, Search } from 'lucide-react';
import { getNameGroups, chooseCompanyName, clearCompanyNameChoice } from '../../api/frappe';

/* Similar manufacturer/supplier spellings. An administrator ticks the names that mean the same company,
   picks (or types) the correct spelling, and saves. The daily cleanup then follows this human choice. */
function Group({ group, field, onDone }) {
  const [selected, setSelected] = useState(() => group.variants.map(v => v.name));
  const [canonical, setCanonical] = useState(group.chosen[0] || group.suggested);
  const [custom, setCustom] = useState('');
  const [applyExisting, setApplyExisting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = name => setSelected(current => current.includes(name) ? current.filter(n => n !== name) : [...current, name]);
  const finalName = (custom.trim() || canonical || '').trim();
  const affected = group.variants.filter(v => selected.includes(v.name) && v.name !== finalName).reduce((sum, v) => sum + v.count, 0);

  async function save() {
    if (selected.length < 1 || !finalName) return;
    if (applyExisting && affected > 0 && !window.confirm(`${affected} Queries میں ${field === 'manufacturer' ? 'Manufacturer' : 'Supplier'} کا نام "${finalName}" ہو جائے گا۔ ہر Query میں تبدیلی کا ریکارڈ رہے گا۔ جاری رکھیں؟`)) return;
    setBusy(true); setError('');
    try { onDone(await chooseCompanyName({ field, canonical: finalName, variants: selected, applyExisting })); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function undo() {
    setBusy(true); setError('');
    try { await clearCompanyNameChoice(group.variants.map(v => v.name)); onDone({ undone: true }); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return <div style={{ border: '1px solid var(--border-color, #e5e7eb)', borderRadius: 8, padding: 12, display: 'grid', gap: 8 }}>
    {group.chosen.length > 0 && <div className="text-sm" style={{ color: '#15803d' }}><Check size={14} /> منتخب نام: <strong>{group.chosen.join('، ')}</strong></div>}
    <div style={{ display: 'grid', gap: 4 }}>
      {group.variants.map(v => <div key={v.name} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="text-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} title="یہ نام اسی کمپنی کا ہے">
          <input type="checkbox" checked={selected.includes(v.name)} onChange={() => toggle(v.name)} /> ایک ہی کمپنی
        </label>
        <label className="text-sm" style={{ display: 'flex', gap: 6, alignItems: 'center', flex: '1 1 240px' }} title="یہی درست نام ہے">
          <input type="radio" name={`canonical-${field}-${group.key}`} checked={!custom && canonical === v.name} onChange={() => { setCanonical(v.name); setCustom(''); if (!selected.includes(v.name)) toggle(v.name); }} />
          <span dir="ltr" style={{ fontWeight: canonical === v.name && !custom ? 700 : 400 }}>{v.name}</span>
          <span className="text-gray">({v.count} Queries)</span>
        </label>
      </div>)}
    </div>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input className="form-control" dir="ltr" style={{ maxWidth: 320 }} value={custom} onChange={e => setCustom(e.target.value)} placeholder="یا درست نام خود لکھیں" />
      <label className="text-sm" style={{ display: 'flex', gap: 6 }}><input type="checkbox" checked={applyExisting} onChange={e => setApplyExisting(e.target.checked)} /> پرانی Queries میں بھی نام بدل دیں ({affected})</label>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy || selected.length < 1 || !finalName} onClick={save}>یہ نام درست ہے</button>
      {group.chosen.length > 0 && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={undo}><RotateCcw size={14} /> انتخاب واپس لیں</button>}
    </div>
    {error && <p role="alert" style={{ color: '#c53030', margin: 0 }}>{error}</p>}
  </div>;
}

export default function NameChoicePanel() {
  const [field, setField] = useState('manufacturer');
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [shown, setShown] = useState(20);

  const load = () => {
    setLoading(true); setError('');
    getNameGroups(field, search).then(result => { setData(result); setShown(20); }).catch(e => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [field]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = result => {
    setMessage(result.undone ? 'انتخاب واپس لے لیا گیا۔' : `"${result.canonical}" محفوظ ہو گیا؛ ${result.queries_updated} Queries میں نام بدلا۔`);
    load();
  };

  return <section className="card" style={{ marginBottom: 20, display: 'grid', gap: 10 }}>
    <h3 style={{ margin: 0 }}>ملتے جلتے نام: درست نام کا انتخاب</h3>
    <p className="text-sm text-gray" style={{ margin: 0 }}>
      ایک ہی کمپنی کے مختلف ہجے (مثلاً "Ventos" اور "Ventos.") یہاں اکٹھے دکھتے ہیں۔ جو نام اسی کمپنی کے ہیں ان پر "ایک ہی کمپنی" کا نشان رہنے دیں، جو الگ کمپنی ہے اس کا نشان ہٹا دیں، اور درست نام چنیں یا لکھیں۔
      محفوظ کرنے کے بعد روزانہ کی خودکار درستی بھی اسی انسانی انتخاب پر چلے گی۔ صرف Manufacturer/Supplier کا نام بدلتا ہے؛ فیصلہ، workflow اور دستاویزات نہیں بدلتیں۔
    </p>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {['manufacturer', 'supplier'].map(key => <button key={key} type="button" className={`btn btn-sm ${field === key ? 'btn-primary' : 'btn-outline'}`} onClick={() => setField(key)}>{key === 'manufacturer' ? 'Manufacturer' : 'Supplier'}</button>)}
      <form onSubmit={e => { e.preventDefault(); load(); }} style={{ display: 'flex', gap: 8, flex: '1 1 240px' }}>
        <input className="form-control" value={search} onChange={e => setSearch(e.target.value)} placeholder="نام تلاش کریں" />
        <button type="submit" className="btn btn-outline btn-sm"><Search size={14} /></button>
      </form>
    </div>
    {message && <p role="status" style={{ color: '#15803d', margin: 0 }}>{message}</p>}
    {error && <p role="alert" style={{ color: '#c53030', margin: 0 }}>{error}</p>}
    {loading ? <p className="text-sm text-gray">لوڈ ہو رہا ہے…</p> : data && <>
      <p className="text-sm text-gray" style={{ margin: 0 }}>{data.group_count} گروپ ملے (جن کا انتخاب ابھی نہیں ہوا وہ پہلے، زیادہ استعمال والے اوپر)۔</p>
      <div style={{ display: 'grid', gap: 10 }}>
        {data.groups.slice(0, shown).map(group => <Group key={`${field}-${group.key}-${group.chosen.join()}`} group={group} field={field} onDone={done} />)}
      </div>
      {shown < data.groups.length && <button type="button" className="btn btn-outline btn-sm" onClick={() => setShown(n => n + 20)}>مزید دکھائیں</button>}
    </>}
  </section>;
}
