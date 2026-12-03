import { useSearchParams } from 'react-router-dom';
import { Inbox, PenSquare, ScrollText, CalendarClock, FileText } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import Mailbox from './Mailbox';
import EmailCompose from './EmailCompose';
import EmailLog from './EmailLog';
import MonthlyEmail from './MonthlyEmail';
import PortalTemplates from './PortalTemplates';

/* All email tools in one place. Each tab is the same page as before; the tabs a person sees depend on their role. */
const TABS = [
  { key: 'mailbox', label: 'ای میل باکس', icon: Inbox, roles: ['admin', 'Evaluation'], Page: Mailbox },
  { key: 'compose', label: 'ای میل لکھیں', icon: PenSquare, roles: ['admin', 'Evaluation', 'SB User'], Page: EmailCompose },
  { key: 'log', label: 'ای میل لاگ', icon: ScrollText, roles: ['admin'], Page: EmailLog },
  { key: 'monthly', label: 'ماہانہ ای میل', icon: CalendarClock, roles: ['admin'], Page: MonthlyEmail },
  { key: 'templates', label: 'ٹیمپلیٹس', icon: FileText, roles: ['admin'], Page: PortalTemplates },
];

export default function EmailHub() {
  const { isAdmin, hasRole } = useAuth();
  const [params, setParams] = useSearchParams();
  const allowed = TABS.filter(tab => tab.roles.some(role => (role === 'admin' ? isAdmin() : hasRole(role))));
  const active = allowed.find(tab => tab.key === params.get('tab')) || allowed[0];
  if (!active) return <div className="page-body"><p>ای میل کے اوزار آپ کے کردار کے لیے دستیاب نہیں۔</p></div>;
  const { Page } = active;

  const open = key => {
    const next = new URLSearchParams();
    next.set('tab', key);
    setParams(next);
  };

  return <div>
    <div role="tablist" aria-label="Email" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '12px 16px 0', borderBottom: '1px solid var(--border-color, #e5e7eb)', position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg, #f8fafa)' }}>
      {allowed.map(({ key, label, icon: Icon }) => <button key={key} type="button" role="tab" aria-selected={key === active.key}
        className={`btn btn-sm ${key === active.key ? 'btn-primary' : 'btn-ghost'}`} style={{ borderRadius: '8px 8px 0 0' }} onClick={() => open(key)}>
        <Icon size={14} /> {label}
      </button>)}
    </div>
    <Page key={active.key} />
  </div>;
}
