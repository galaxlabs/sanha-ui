import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { getProviderProfiles, getWebSearchSettings } from '../../api/frappe';

/* Today's AI use against our own daily limits (administrators). Refreshes every minute.
   These are SANHA's own limits, not an OpenAI billing statement. */
function Meter({ label, used, limit, note }) {
  const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const color = percent >= 90 ? '#c53030' : percent >= 70 ? '#d97706' : 'var(--brand-600, #15803d)';
  return <div style={{ display: 'grid', gap: 4 }}>
    <div className="text-sm" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
      <strong>{label}</strong>
      <span dir="ltr">{Number(used).toLocaleString()} / {Number(limit).toLocaleString()} ({percent}%)</span>
    </div>
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
      style={{ height: 10, borderRadius: 6, background: 'var(--border-color, #e5e7eb)', overflow: 'hidden' }}>
      <div style={{ width: `${percent}%`, height: '100%', background: color, transition: 'width .3s' }} />
    </div>
    {note && <small className="text-gray">{note}</small>}
  </div>;
}

export default function AIUsageBar() {
  const [profiles, setProfiles] = useState(null);
  const [web, setWeb] = useState(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      getProviderProfiles().then(rows => { if (active) setProfiles(rows); }).catch(() => {});
      getWebSearchSettings().then(data => { if (active) setWeb(data); }).catch(() => {});
    };
    load();
    const timer = setInterval(load, 60000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  if (!profiles) return null;
  const enabled = profiles.filter(row => row.enabled);
  const used = enabled.reduce((sum, row) => sum + Number(row.usage?.tokens || 0), 0);
  const limit = enabled.reduce((sum, row) => sum + Number(row.daily_token_budget || 0), 0);
  const calls = enabled.reduce((sum, row) => sum + Number(row.usage?.calls || 0), 0);

  return <section className="card" style={{ marginBottom: 18, display: 'grid', gap: 12 }} aria-label="AI usage today">
    <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}><Gauge size={18} /> آج کا AI استعمال</h3>
    {enabled.length === 0
      ? <p className="text-sm text-gray" style={{ margin: 0 }}>کوئی AI کنکشن فعال نہیں۔</p>
      : <Meter label="ٹوکن (روزانہ حد)" used={used} limit={limit} note={`${calls} درخواستیں آج · ${enabled.map(row => row.title).join('، ')} · حد ہر رات 12 بجے نئی ہوتی ہے`} />}
    {web && web.key_saved && <Meter label="انٹرنیٹ تلاش (Tavily)" used={web.used_today || 0} limit={web.daily_limit || 0} note={web.enabled ? 'فعال' : 'بند'} />}
  </section>;
}
