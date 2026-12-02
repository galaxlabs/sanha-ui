import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { getInactiveClients } from '../../api/frappe';

const BUCKET_LABELS = { '0-3': '0–3 ماہ', '3-6': '3–6 ماہ', '6-12': '6–12 ماہ', '12+': 'ایک سال سے زیادہ', never: 'کبھی Query نہیں' };
const BUCKET_COLORS = { '0-3': '#2c9f98', '3-6': '#84cc16', '6-12': '#f59e0b', '12+': '#ef4444', never: '#6b7280' };

/* Dashboard card: how long each client has gone without submitting a Query (drafts excluded). */
export default function InactiveClients() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => { getInactiveClients().then(setData).catch(e => setError(e.message)); }, []);

  if (error) return <div className="card"><p role="alert" style={{ color: '#c53030' }}>{error}</p></div>;
  if (!data) return <div className="card"><p className="text-sm text-gray">غیر فعال کلائنٹس لوڈ ہو رہے ہیں…</p></div>;

  const keys = Object.keys(BUCKET_LABELS);
  const chart = {
    labels: keys.map(key => BUCKET_LABELS[key]),
    datasets: [{ label: 'کلائنٹس', data: keys.map(key => data.buckets?.[key] || 0), backgroundColor: keys.map(key => BUCKET_COLORS[key]) }],
  };
  const inactive = data.clients.filter(item => item.bucket !== '0-3');
  const list = showAll ? inactive : inactive.slice(0, 12);

  return <div className="card" style={{ marginBottom: 18 }}>
    <h3 style={{ marginTop: 0 }}>غیر فعال کلائنٹس: آخری Query کب جمع ہوئی</h3>
    <p className="text-sm text-gray" style={{ marginTop: 0 }}>ڈرافٹ شامل نہیں۔ تین ماہ سے زیادہ پرانے کلائنٹس نیچے فہرست میں ہیں۔</p>
    <div style={{ height: 220 }}><Bar data={chart} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }} /></div>
    <div className="table-wrap" style={{ marginTop: 12 }}>
      <table>
        <thead><tr><th>کلائنٹ</th><th>آخری Query</th><th>دن</th><th>کل Queries</th></tr></thead>
        <tbody>
          {list.map(item => <tr key={item.client}>
            <td dir="auto">{item.client_name}</td>
            <td dir="ltr">{item.last_query || '—'}</td>
            <td style={{ color: BUCKET_COLORS[item.bucket], fontWeight: 600 }}>{item.days ?? BUCKET_LABELS.never}</td>
            <td>{item.total_queries}</td>
          </tr>)}
          {list.length === 0 && <tr><td colSpan={4} className="text-sm text-gray">تمام کلائنٹس پچھلے تین ماہ میں فعال رہے۔</td></tr>}
        </tbody>
      </table>
    </div>
    {inactive.length > 12 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAll(v => !v)}>{showAll ? 'کم دکھائیں' : `سب دکھائیں (${inactive.length})`}</button>}
  </div>;
}
