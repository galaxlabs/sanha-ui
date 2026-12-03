import { useSearchParams } from 'react-router-dom';

/* Several existing pages shown as tabs on one page. `tabs`: [{ key, label, icon, show, Page }]; hidden tabs are not offered. */
export default function TabsHub({ tabs, ariaLabel }) {
  const [params, setParams] = useSearchParams();
  const allowed = tabs.filter(tab => tab.show !== false);
  const active = allowed.find(tab => tab.key === params.get('tab')) || allowed[0];
  if (!active) return <div className="page-body"><p>یہ حصہ آپ کے کردار کے لیے دستیاب نہیں۔</p></div>;
  const { Page } = active;

  return <div>
    <div role="tablist" aria-label={ariaLabel} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '12px 16px 0', borderBottom: '1px solid var(--border-color, #e5e7eb)', position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg, #f8fafa)' }}>
      {allowed.map(({ key, label, icon: Icon }) => <button key={key} type="button" role="tab" aria-selected={key === active.key}
        className={`btn btn-sm ${key === active.key ? 'btn-primary' : 'btn-ghost'}`} style={{ borderRadius: '8px 8px 0 0' }}
        onClick={() => setParams(new URLSearchParams({ tab: key }))}>
        {Icon && <Icon size={14} />} {label}
      </button>)}
    </div>
    <Page key={active.key} />
  </div>;
}
