import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageCircle, Search, Send, Smile, AtSign, X, ShieldCheck, History, FileText, Bell, Check, CheckCheck } from 'lucide-react';

// System notices (copies of automated emails) arrive in this read-only conversation.
const SYSTEM = '__system__';
import { messageApi, markMessagesRead, listPortalTemplates, renderPortalTemplate } from '../api/frappe';
import { useAuth } from '../contexts/AuthContext';
import QueryTimeline from '../components/UI/QueryTimeline';
import SelectField from '../components/UI/SelectField';
import { roleTitle } from '../utils/roleTitles';
import DraftMessage from '../components/UI/DraftMessage';

const EMOJIS = {
  Faces: ['😀', '😊', '🙂', '😄', '😂', '😍', '🤔', '😌', '😎', '🙁', '😮', '🥳'],
  Gestures: ['👍', '👎', '👏', '🙌', '🤝', '🙏', '👋', '👌', '💪', '✋', '🫶', '✍️'],
  Work: ['✅', '❌', '❓', '⚠️', '📌', '📎', '📄', '📋', '📅', '⏰', '💡', '🔍'],
  Appreciation: ['❤️', '💚', '💙', '✨', '🌟', '🎉', '💯', '🌹', '☀️', '☕', '🌙', '🕊️'],
};
const initials = name => (name || '?').split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
// WhatsApp-style ticks for messages I sent: one grey tick sent, two grey delivered, two blue read.
const receiptState = row => {
  if (row.read_at) return { double: true, label: 'پڑھ لیا', color: '#0ea5e9' };
  if (row.delivered_at) return { double: true, label: 'وصول ہو گیا', color: '#8696a0' };
  return { double: false, label: 'بھیج دیا گیا', color: '#8696a0' };
};
const time = value => new Date(value.replace(' ', 'T')).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
// Conversation list time, as in WhatsApp: today -> time, yesterday -> "Yesterday", older -> date.
const listTime = value => {
  const then = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(then.getTime())) return '';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(then); day.setHours(0, 0, 0, 0);
  const diff = Math.round((today - day) / 86400000);
  if (diff === 0) return then.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diff === 1) return 'Yesterday';
  return then.toLocaleDateString();
};
// "How long ago" label, e.g. "ابھی", "5 منٹ پہلے", "2 گھنٹے پہلے", "3 دن پہلے"; older items show the date.
const timeAgo = value => {
  const then = new Date(String(value).replace(' ', 'T')).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (minutes < 1) return 'ابھی';
  if (minutes < 60) return `${minutes} منٹ پہلے`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} گھنٹے پہلے`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} دن پہلے`;
  return new Date(then).toLocaleDateString();
};

export default function Inbox() {
  const { user } = useAuth();
  const isClientUser = !!user?.roles?.includes('Client');
  const [contacts, setContacts] = useState([]);
  const [contact, setContact] = useState('');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [rows, setRows] = useState([]);
  const [text, setText] = useState('');
  const [showDraft, setShowDraft] = useState(false);
  const [query, setQuery] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [options, setOptions] = useState([]);
  const [queryOffset, setQueryOffset] = useState(0);
  const [moreQueries, setMoreQueries] = useState(false);
  const [timeline, setTimeline] = useState(null);
  const [picker, setPicker] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiGroup, setEmojiGroup] = useState('Faces');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const textarea = useRef(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [messageTemplates, setMessageTemplates] = useState([]);
  const bottom = useRef(null);

  // Member list with unread counts; refreshed so badges drop when messages are read.
  useEffect(() => {
    let active = true;
    const load = () => messageApi('contacts').then(data => { if (active) setContacts(data); }).catch(e => { if (active) setError(e.message); });
    load();
    const timer = setInterval(load, 6000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const [listFilter, setListFilter] = useState('all');
  useEffect(() => {
    if (!contact) return;
    let active = true;
    setRows([]); setQuery(''); setText(''); setPicker(false); setEmojiOpen(false); setLoading(true); setOptions([]); setQueryOffset(0); setQuerySearch(''); setTimeline(null);
    const load = () => messageApi('conversation', { contact })
      .then(data => {
        if (!active) return;
        setRows(data);
        setError('');
        // Opening the conversation marks what they sent me as read.
        if (data.some(row => row.recipient === user.name && !row.read_at)) {
          markMessagesRead(contact).then(() => {
            if (active) setRows(prev => prev.map(row => (row.recipient === user.name && !row.read_at ? { ...row, read_at: new Date().toISOString(), delivered_at: row.delivered_at || new Date().toISOString() } : row)));
          }).catch(() => {});
        }
      })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    load(); const timer = setInterval(load, 4000);
    return () => { active = false; clearInterval(timer); };
  }, [contact]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [rows.length, contact]);
  useEffect(() => {
    if (!picker) return;
    let active = true;
    const timer = setTimeout(() => messageApi('query_options', { contact, search: querySearch, start: queryOffset })
      .then(data => { if (active) { setOptions(previous => queryOffset === 0 ? data : [...previous, ...data]); setMoreQueries(data.length === 30); } })
      .catch(e => { if (active) setError(e.message); }), 250);
    return () => { active = false; clearTimeout(timer); };
  }, [picker, querySearch, contact, queryOffset]);

  const departments = [...new Set(contacts.flatMap(item => item.departments))];
  const totals = contacts.reduce((sum, item) => ({ total: sum.total + (item.total_messages || 0), new: sum.new + (item.new_messages || 0), unread: sum.unread + (item.unread || 0) }), { total: 0, new: 0, unread: 0 });
  const member = contacts.find(item => item.name === contact);
  // Team comments belong to one Query. Show them only when that Query is selected; otherwise show plain messages.
  const visibleRows = query ? rows.filter(row => row.query_reference === query) : rows.filter(row => !row.is_comment);
  const isRecent = value => value && Date.now() - new Date(String(value).replace(' ', 'T')).getTime() < 24 * 60 * 60 * 1000;
const visible = contacts.filter(item => (listFilter === 'all' || (listFilter === 'unread' && item.unread > 0) || (listFilter === 'recent' && isRecent(item.last_received_at))) && (!department || item.departments.includes(department)) && `${item.full_name} ${item.name}`.toLowerCase().includes(search.toLowerCase()));
  function openQueryPicker() {
    setQueryOffset(0);
    if (!picker) setOptions([]);
    setPicker(true); setEmojiOpen(false);
  }
  function insertEmoji(emoji) {
    const input = textarea.current;
    const start = input?.selectionStart ?? text.length;
    const end = input?.selectionEnd ?? text.length;
    if (text.length - (end - start) + emoji.length > 10000) return;
    setText(text.slice(0, start) + emoji + text.slice(end));
    requestAnimationFrame(() => { input?.focus(); input?.setSelectionRange(start + emoji.length, start + emoji.length); });
  }
  async function openTemplates() {
    setTemplatesOpen(open => !open); setPicker(false); setEmojiOpen(false);
    if (!messageTemplates.length) listPortalTemplates('Message').then(data => setMessageTemplates(data.templates)).catch(e => setError(e.message));
  }
  async function applyTemplate(name) {
    try {
      const filled = await renderPortalTemplate(name, query || '');
      setText(filled.body); setTemplatesOpen(false);
      requestAnimationFrame(() => textarea.current?.focus());
    } catch (e) { setError(e.message); }
  }
  async function send(event) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true); setError('');
    try {
      await messageApi('send', { contact, message: text, query_reference: query }, true);
      setText(''); setQuery(''); setPicker(false); setEmojiOpen(false);
      setRows(await messageApi('conversation', { contact }));
    } catch (e) { setError(e.message); } finally { setSending(false); }
  }

  return <div className="messenger-page">
    <div className="messenger-heading"><div><p className="page-kicker">SANHA CONNECT</p><h1>Messages</h1></div><span><ShieldCheck size={15} /> Role-protected conversations</span>{isClientUser ? <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowDraft(value => !value)} aria-expanded={showDraft}>{showDraft ? 'بند کریں' : 'پیغام تیار کریں'}</button> : null}</div>
    {error && <div className="messenger-error" role="alert">{error}</div>}
    {showDraft && <DraftMessage onUseText={contact ? (body => setText(body)) : undefined} />}
    <div className={`messenger ${contact ? 'messenger--conversation' : ''}`}>
      <aside className="messenger-members">
        <header className="messenger-list-header"><div className="messenger-avatar messenger-avatar--brand"><MessageCircle size={22} /></div><div><strong>Conversations</strong><small>{contacts.length} available members · کل {totals.total} · نئے {totals.new} · نہ پڑھے {totals.unread}</small></div></header>
        <div role="group" aria-label="Filter conversations" style={{ display: 'flex', gap: 6, padding: '0 12px 8px', flexWrap: 'wrap' }}>{[['all', 'سارے'], ['unread', 'نہ پڑھے ہوئے'], ['recent', 'نئے (24 گھنٹے)']].map(([value, text]) => <button key={value} type="button" className={`btn btn-sm ${listFilter === value ? 'btn-primary' : 'btn-outline'}`} aria-pressed={listFilter === value} onClick={() => setListFilter(value)}>{text}</button>)}</div>
        <div className="messenger-search"><Search size={16} /><input aria-label="Search available members" placeholder="Search members" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <SelectField aria-label="Filter members by department" className="messenger-department" value={department} onChange={e => setDepartment(e.target.value)}><option value="">All departments</option>{departments.map(value => <option key={value} value={value}>{roleTitle(value)}</option>)}</SelectField>
        <div className="messenger-member-list">{visible.length === 0 && <p className="messenger-muted">No available members match.</p>}{[...visible].sort((a, b) => (a.name === SYSTEM ? -1 : b.name === SYSTEM ? 1 : String(b.last_at || '').localeCompare(String(a.last_at || '')))).map(item => <button type="button" disabled={sending} className={`messenger-member ${contact === item.name ? 'is-selected' : ''}`} key={item.name} onClick={() => { setContact(item.name); setError(''); }}>
          <span className="messenger-avatar" style={item.name === SYSTEM ? { background: 'var(--brand-600, #2c9f98)', color: '#fff' } : undefined}>{item.name === SYSTEM ? <Bell size={18} /> : initials(item.full_name || item.name)}</span>
          <span className="messenger-member-text">
            <span className="messenger-member-row"><strong>{item.full_name || item.name}</strong>{item.last_at && <small className={item.unread > 0 ? 'is-unread' : ''} dir="ltr">{listTime(item.last_at)}</small>}</span>
            <span className="messenger-member-row">
              <small className="messenger-preview" dir="auto">{item.name === SYSTEM ? 'سسٹم کی اطلاعات (ای میل کی نقل)' : item.last_message ? <>{item.last_mine && (() => { const receipt = receiptState({ read_at: item.last_read, delivered_at: item.last_delivered }); const Tick = receipt.double ? CheckCheck : Check; return <Tick size={15} strokeWidth={2.5} aria-label={receipt.label} style={{ verticalAlign: '-3px', marginInlineEnd: 3, color: receipt.color }} />; })()}{item.last_message}</> : item.departments.map(roleTitle).join(' · ')}</small>
              {item.unread > 0 && <span className="messenger-unread" aria-label={`${item.unread} unread`}>{item.unread > 99 ? '99+' : item.unread}</span>}
            </span>
          </span>
        </button>)}</div>
        <footer className="messenger-list-footer">karachi@sanha.org.pk</footer>
      </aside>
      <section className="messenger-chat" aria-label="Conversation">
        {!contact ? <div className="messenger-empty"><div className="messenger-empty-icon"><MessageCircle size={42} /></div><h2>Your SANHA conversations</h2><p>Select a member to discuss a Query or contact your team.</p><small>Clients can contact staff only. Staff can contact colleagues and Clients.</small></div> : <>
          <header className="messenger-chat-header"><button type="button" disabled={sending} className="messenger-icon messenger-back" aria-label="Back to members" onClick={() => setContact('')}><ArrowLeft size={20} /></button><div className="messenger-avatar">{contact === SYSTEM ? <Bell size={18} /> : initials(member?.full_name || contact)}</div><div style={{ flex: 1 }}><strong>{member?.full_name || contact}</strong><small>{contact === SYSTEM ? 'ای میل سے بھیجی گئی سسٹم کی اطلاعات · صرف پڑھنے کے لیے' : `${member?.departments.map(roleTitle).join(' · ')} · Refreshes every 10 seconds`}</small></div>{contact !== SYSTEM && <button type="button" className="messenger-icon" title="Query Timeline" aria-label="Open Query timeline" onClick={() => setTimeline({ query: query || '' })}><History size={22} /></button>}</header>
          {timeline && <QueryTimeline key={`${contact}:${timeline.query}`} contact={contact} initialQuery={timeline.query} onClose={() => setTimeline(null)} />}
          <div className="messenger-history" role="log" aria-label="Messages">
            <div className="messenger-note">Only participants can access this conversation through the portal.</div>
            {loading ? <p className="messenger-muted">Loading messages…</p> : visibleRows.length === 0 ? <p className="messenger-muted">No messages yet. Say hello 👋</p> : visibleRows.map((row, index) => {
              const date = row.creation.split(' ')[0];
              const previousDate = visibleRows[index - 1]?.creation.split(' ')[0];
              return <div key={row.name}>{date !== previousDate && <div className="messenger-date">{date}</div>}<article className={`messenger-bubble ${row.sender === user.name && !row.is_comment ? 'messenger-bubble--sent' : ''}`}>{row.is_comment && <small style={{ display: 'block', fontWeight: 600, color: 'var(--brand-700)', marginBottom: 4 }}>ٹیم کا کمنٹ{row.query_reference ? ` · ${row.query_reference}` : ''}</small>}<p dir="auto">{row.message}</p>{row.query_reference && <><Link className="messenger-query" to={`/queries/${encodeURIComponent(row.query_reference)}`}><AtSign size={13} /> {row.query_reference}</Link>{contact !== SYSTEM && <button type="button" className="messenger-icon" title="Query Timeline" onClick={() => setTimeline({ query: row.query_reference })}><History size={14} /> Timeline</button>}</>}<time className="messenger-time" dir="ltr" title={`${timeAgo(row.creation)} · ${time(row.creation)}`}>{time(row.creation)}{row.sender === user.name && !row.is_comment && (() => { const receipt = receiptState(row); const Tick = receipt.double ? CheckCheck : Check; return <Tick size={16} strokeWidth={2.5} className="messenger-tick" style={{ color: receipt.color }} aria-label={receipt.label} />; })()}</time></article></div>;
            })}<div ref={bottom} />
          </div>
          {contact === SYSTEM ? <div className="messenger-note">یہ سسٹم کی خودکار اطلاعات ہیں (جو ای میل سے بھی گئیں)۔ ان کا جواب یہاں نہیں دیا جا سکتا؛ سوال کے لیے متعلقہ ٹیم سے بات کریں۔</div> : <form className="messenger-compose" onSubmit={send}>
            {query && <div className="messenger-query-chip"><AtSign size={15} /> {query}<button type="button" className="messenger-icon" aria-label="Remove Query" onClick={() => setQuery('')}><X size={15} /></button></div>}
            {picker && <div className="messenger-popover"><div className="messenger-popover-heading"><strong>Attach a Query</strong><button type="button" className="messenger-icon" aria-label="Close Query picker" onClick={() => setPicker(false)}><X size={18} /></button></div><p className="messenger-muted">Only Queries available to this conversation's participants.</p><input aria-label="Search accessible Queries" className="form-control" placeholder="Search Query ID or raw material…" value={querySearch} onChange={e => { setQuerySearch(e.target.value); setQueryOffset(0); setOptions([]); }} />{options.map(option => <button type="button" className="messenger-query-option" key={option.name} onClick={() => { setQuery(option.name); setPicker(false); }}>{option.name}<small>{option.raw_material}</small></button>)}{moreQueries && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQueryOffset(options.length)}>Load more Queries</button>}</div>}
            {templatesOpen && <div className="messenger-popover"><div className="messenger-popover-heading"><strong>پیغام کا ٹیمپلیٹ</strong><button type="button" className="messenger-icon" aria-label="Close templates" onClick={() => setTemplatesOpen(false)}><X size={18} /></button></div><p className="messenger-muted">{query ? `خانے ${query} سے بھریں گے۔` : 'پہلے @ سے Query لگائیں تاکہ خانے خود بھر جائیں۔'}</p>{messageTemplates.map(row => <button type="button" className="messenger-query-option" key={row.name} onClick={() => applyTemplate(row.name)}>{row.title}<small dir="auto">{(row.body || '').slice(0, 90)}</small></button>)}{messageTemplates.length === 0 && <p className="messenger-muted">کوئی ٹیمپلیٹ نہیں۔</p>}</div>}
            {emojiOpen && <div className="messenger-popover messenger-emojis"><div className="messenger-popover-heading"><strong>Emoji</strong><button type="button" className="messenger-icon" aria-label="Close emoji picker" onClick={() => setEmojiOpen(false)}><X size={18} /></button></div><div className="messenger-emoji-tabs">{Object.keys(EMOJIS).map(group => <button type="button" className={emojiGroup === group ? 'is-selected' : ''} key={group} onClick={() => setEmojiGroup(group)}>{group}</button>)}</div><div className="messenger-emoji-grid">{EMOJIS[emojiGroup].map(emoji => <button type="button" aria-label={`Insert ${emoji}`} key={emoji} onMouseDown={e => e.preventDefault()} onClick={() => insertEmoji(emoji)}>{emoji}</button>)}</div></div>}
            <div className="messenger-compose-row"><button type="button" className="messenger-icon" aria-label="Emoji picker" aria-expanded={emojiOpen} onClick={() => { setEmojiOpen(!emojiOpen); setPicker(false); }}><Smile size={23} /></button><button type="button" className="messenger-icon" aria-label="Attach Query" aria-expanded={picker} onClick={() => picker ? setPicker(false) : openQueryPicker()}><AtSign size={22} /></button>{!isClientUser && <button type="button" className="messenger-icon" aria-label="Message templates" title="ٹیمپلیٹ" aria-expanded={templatesOpen} onClick={openTemplates}><FileText size={21} /></button>}<textarea ref={textarea} required maxLength={10000} rows={1} aria-label="Message" value={text} placeholder="Type a message… (@ for Queries)" onChange={e => { setText(e.target.value); if (e.target.value.endsWith('@')) openQueryPicker(); }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(e); } }} /><button className="messenger-send" aria-label="Send message" disabled={sending || !text.trim()}><Send size={20} /></button></div>
          </form>}
        </>}
      </section>
    </div>
  </div>;
}
