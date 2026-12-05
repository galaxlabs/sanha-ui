import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, RefreshCw } from 'lucide-react';
import { FRAPPE_URL, getQuerySummary, ensureQuerySummary, getRelatedReviewDecisions, listTeamComments } from '../../api/frappe';
import { useAuth } from '../../contexts/AuthContext';
import { isFinalDecision } from '../../utils/materialEvidence';
import Bilingual from './Bilingual';

const ASSESSMENT_LABELS = {
  identity: 'شناخت اور متعلقہ شعبہ',
  origin_process: 'ممکنہ ماخذ اور تیاری',
  chemistry_uses: 'کیمسٹری، processing اور استعمال',
  halal_questions: 'حلال جانچ کے غور طلب سوالات',
  missing_evidence: 'مزید درکار معلومات اور documents',
};

/* English notices such as "No MSDS found" are shown in red, left to right, so they stay readable inside Urdu text. */
const ABSENCE_NOTICE = /((?:No\s+[A-Za-z0-9 .\-\/]{1,30}?\s+(?:found|available|provided|submitted|attached)\b)|(?:Not\s+found\b)|(?:(?:[A-Za-z0-9.\-\/]+\s+)?(?:نہیں\s+ملا|نہیں\s+ملی|نہیں\s+ملے|موجود\s+نہیں|دستیاب\s+نہیں)))/g;

function Highlight({ text }) {
  if (typeof text !== 'string') return text ?? null;
  // A sentence that contains an absence notice is shown entirely in red.
  if (new RegExp(ABSENCE_NOTICE.source).test(text)) {
    return <span dir="auto" style={{ color: '#c53030', fontWeight: 600 }}><Bilingual text={text} /></span>;
  }
  return <Bilingual text={text} />;
}

/* Team comments on this Query, shown as reference next to the AI review. Plain text only. */
function plainComment(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export default function StaffAIReview({ query }) {
  const [teamComments, setTeamComments] = useState([]);
  const { isAdmin, hasRole } = useAuth();
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [language, setLanguage] = useState('ur');
  const textDir = language === 'ur' ? 'rtl' : 'ltr';
  const [refresh, setRefresh] = useState(0);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [related, setRelated] = useState(null);
  const [relatedBusy, setRelatedBusy] = useState(false);

  useEffect(() => {
    if (!query) return undefined;
    let active = true;
    listTeamComments(query)
      .then(rows => { if (active) setTeamComments(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (active) setTeamComments([]); });
    return () => { active = false; };
  }, [query]);
  const currentQuery = useRef(query);
  currentQuery.current = query;
  useEffect(() => {
    let active = true, timer;
    const requested = new Set();
    setSnapshot(null); setError(''); setRelated(null);
    setRelatedBusy(true);
    getRelatedReviewDecisions(query).then(result => { if (active) setRelated(result); })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setRelatedBusy(false); });
    const poll = async () => {
      try {
        const result = await getQuerySummary(query, language);
        if (!active) return;
        const requestKey = result.request_key || result.fingerprint;
        if (['missing', 'retry_available'].includes(result.status) && result.auto_enabled && result.providers_ready) {
          if (!requested.has(requestKey)) {
            requested.add(requestKey);
            const queued = await ensureQuerySummary(query, false, language);
            if (!active) return;
            result.status = queued.status;
          } else result.status = 'queued';
        }
        setSnapshot(result); setError('');
        timer = setTimeout(poll, ['queued', 'working'].includes(result.status) ? 2500 : 15000);
      } catch (e) {
        if (active) { setSnapshot(null); setError(e.message); timer = setTimeout(poll, 30000); }
      }
    };
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, [query, refresh, language]);
  async function retry() {
    try { setError(''); await ensureQuerySummary(query, true, language); setRefresh(value => value + 1); }
    catch (e) { setError(e.message); }
  }
  async function loadRelated() {
    const requestedQuery = query;
    setRelatedBusy(true);
    try { const result = await getRelatedReviewDecisions(requestedQuery); if (currentQuery.current === requestedQuery) setRelated(result); }
    catch (e) { if (currentQuery.current === requestedQuery) setError(e.message); }
    finally { if (currentQuery.current === requestedQuery) setRelatedBusy(false); }
  }
  const review = snapshot?.review;
  const summary = review?.summaries?.[0];
  const rtl = language === 'ur';
  const department = hasRole('SB User') ? 'SBM' : hasRole('Evaluation') ? 'Evaluation' : hasRole('Certificate Manager') ? 'CM' : null;
  const note = review?.department_notes?.[department];
  const NOTE_LABELS = { Evaluation: 'ایویلیوایشن کے لیے سائنسی نکات', SBM: 'شریعہ بورڈ کے لیے نکات (حتمی فیصلہ بورڈ کا)', CM: 'سرٹیفکیٹ منیجر کے لیے نکات' };
  const notesToShow = department ? (note ? [[department, note]] : []) : Object.entries(review?.department_notes || {});
  function reference(id) {
    const source = review?.sources?.find(item => item.id === id);
    if (source) return <a key={id} href={`${FRAPPE_URL}${source.url}${source.page ? `#page=${source.page}` : ''}`} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>{id} · {source.locator || (source.page ? `p.${source.page}` : 'document section')}</a>;
    const research = review?.research_sources?.find(item => item.id === id);
    if (research?.kind === 'historical_decision') return <Link key={id} to={`/queries/${encodeURIComponent(research.query)}`} style={{ marginRight: 8 }}>{id} · {research.query}</Link>;
    if (research?.kind === 'public_chemistry' && research.url?.startsWith('https://')) return <a key={id} href={research.url} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>{id} · {research.title || 'Public chemistry'}</a>;
    if (research?.kind === 'document_metadata' && (research.url?.startsWith('/files/') || research.url?.startsWith('/private/files/'))) return <a key={id} href={`${FRAPPE_URL}${research.url}`} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>{id} · declared document metadata only</a>;
    const knowledge = review?.research_sources?.find(item => item.id === id && item.kind === 'knowledge_source');
    if (knowledge) {
      const badgeLabel = knowledge.badge === 'Authentic' ? 'مستند' : 'منظور شدہ';
      const label = `${id} · ${knowledge.title} (${badgeLabel}${knowledge.last_checked_on ? `، آخری تصدیق ${knowledge.last_checked_on}` : ''})`;
      return knowledge.url?.startsWith('https://')
        ? <a key={id} href={knowledge.url} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>{label}</a>
        : <span key={id} style={{ marginRight: 8 }}>{label}</span>;
    }
    if (id === 'Q0') return <span key={id} style={{ marginRight: 8 }}>Q0 · entered Query information</span>;
    const clause = review?.clauses?.find(item => item.id === id);
    return <span key={id} title={clause?.text || ''} style={{ marginRight: 8 }}>{id}</span>;
  }
  // Copies the whole review as plain text, including every question and its details.
  async function copyReview() {
    if (!review) return;
    const NEWLINE = String.fromCharCode(10);
    const lines = [];
    const add = (title, items) => { if (items.length) { lines.push(title); items.forEach(item => lines.push('• ' + item)); lines.push(''); } };
    const refs = item => (item.sources?.length ? ` [${item.sources.join(', ')}]` : '');
    add('دستاویزات سے حاصل شدہ معلومات', (review.document_facts || []).map(item => item.text + refs(item)));
    add('خلاصہ', (review.summaries || []).map(item => item.text + refs(item)));
    add('کردار کے نکات', Object.entries(review.department_notes || {}).map(([key, item]) => `${NOTE_LABELS[key] || key}: ${item.text}${refs(item)}`));
    add('جائزہ', Object.entries(ASSESSMENT_LABELS).filter(([key]) => review.assessment?.[key]).map(([key, label]) => `${typeof label === 'string' ? label : key}: ${review.assessment[key].text}${refs(review.assessment[key])}`));
    add('سپلائر / مینوفیکچرر سے سوالات', (review.follow_up_questions || []).map(item => [item.text + refs(item), item.reason && `وجہ: ${item.reason}`, item.purpose && `مقصد: ${item.purpose}`, item.background && `پس منظر: ${item.background}`, item.other_uses && `دیگر استعمال: ${item.other_uses}`].filter(Boolean).join(NEWLINE + '   ')));
    add('اہم نکات', (review.findings || []).map(item => item.text + refs(item)));
    try {
      await navigator.clipboard.writeText(`${snapshot?.query || ''} · ${snapshot?.current_material || ''}${NEWLINE}${NEWLINE}${lines.join(NEWLINE)}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('جائزہ نقل نہیں ہو سکا۔');
    }
  }

  // Asks the server to build a new AI review for this Query (saved reviews are reused otherwise).
  async function regenerate() {
    setRegenerating(true); setError('');
    try { await ensureQuerySummary(query, true, language, true); setRefresh(value => value + 1); }
    catch (err) { setError(err.message || 'AI جائزہ نہیں بن سکا۔'); }
    finally { setRegenerating(false); }
  }

  return <section className="card" dir={rtl ? 'rtl' : 'ltr'} style={{ marginBottom: 18 }}><div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><Bot size={22} /><h3 style={{ margin: 0, flex: 1 }}>AI Query Analysis</h3><div role="group" aria-label="Response language" style={{ display: 'inline-flex', border: '1px solid var(--border-input)', borderRadius: 999, padding: 3 }}>{[['ur', 'اردو'], ['en', 'English']].map(([code, label]) => <button key={code} type="button" onClick={() => setLanguage(code)} aria-pressed={language === code} className="btn btn-sm" style={{ borderRadius: 999, background: language === code ? '#2c9f98' : 'transparent', color: language === code ? '#fff' : 'var(--text-secondary)', border: 'none', height: 30 }}>{label}</button>)}</div><button type="button" className="btn btn-outline btn-sm" disabled={!review} onClick={copyReview}>{copied ? 'نقل ہو گیا' : 'جائزہ نقل کریں'}</button><button type="button" className="btn btn-primary btn-sm" disabled={regenerating} onClick={regenerate}><RefreshCw size={14} /> {regenerating ? 'AI جائزہ بن رہا ہے…' : 'AI جائزہ دوبارہ بنائیں'}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setRefresh(value => value + 1)}>Check status</button></div>
    <p className="text-sm text-gray">Current Query documents, decided database references, public chemistry from PubChem, and approved knowledge sources (with their badge). No historical document files are read. Final decisions remain with staff.</p>
    <section><h4><Bilingual text={"پہلے سے فیصلہ شدہ database references"} /></h4><button type="button" className="btn btn-ghost btn-sm" disabled={relatedBusy} onClick={loadRelated}>{relatedBusy ? 'Loading decisions…' : 'Refresh decided references'}</button>
      {related && <><p>{related.total} related final decisions; Draft and pending records excluded. Historical files are not read.</p>
        <div className="table-wrap" style={{ maxHeight: 290, overflowY: 'auto' }}><table><thead><tr><th>Query</th><th>Material</th><th>Manufacturer / Supplier</th><th>Decision</th><th>Match</th></tr></thead><tbody>{related.rows.filter(isFinalDecision).map(row => <tr key={row.name}><td><Link to={`/queries/${encodeURIComponent(row.name)}`}>{row.name}</Link></td><td>{row.raw_material}</td><td>{row.manufacturer} / {row.supplier}</td><td>{row.workflow_state}</td><td>{row.same_material && row.same_manufacturer ? 'Same material + manufacturer' : 'Material reference only; identity not established'}</td></tr>)}</tbody></table></div></>}
    </section>
    {!!teamComments.length && <div><h4>ٹیم کے تبصرے (حوالہ کے طور پر)</h4>{teamComments.map(item => <p key={item.name} dir={textDir} style={{ whiteSpace: 'pre-wrap' }}><strong>{item.comment_by || item.comment_email}:</strong> {plainComment(item.content)}</p>)}</div>}
    {error && <p role="alert">{error}</p>}
    {!snapshot && !error && <p>Checking saved summary…</p>}
    {snapshot && <p className="text-sm text-gray">{snapshot.query} · {snapshot.current_material} · {snapshot.current_state}</p>}
    {snapshot?.status === 'needs_configuration' && <p role="status">No enabled compatible text provider is ready. Saved keys alone do not activate a connection. {isAdmin() ? <Link to="/settings/ai-agent">Configure Provider Profiles</Link> : 'Ask an administrator to configure the provider.'}</p>}
    {snapshot?.status === 'not_applicable' && <p>Automatic review does not run for delisted Queries.</p>}
    {snapshot && !snapshot.auto_enabled && snapshot.status !== 'complete' && <p>Automatic summaries are disabled in Agent Policy.</p>}
    {['queued', 'working'].includes(snapshot?.status) && <p role="status">Preparing a concise summary in the background… You can continue working.</p>}
    {['unavailable', 'failed'].includes(snapshot?.status) && <div role="status"><p>{snapshot.error || 'No valid cited summary is available. Check connection, budget and readable attachments.'}</p><button type="button" className="btn btn-outline btn-sm" onClick={retry}>Retry after correcting the issue</button></div>}
    {/* What the portal AI told the client before submitting (internal staff only; only after submission). */}
    {review?.client_told && <article style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 8, padding: 12 }}>
      <h4 style={{ marginTop: 0 }}>کلائنٹ کو پورٹل کے AI نے کیا بتایا تھا <span className="text-sm text-gray">(جمع کرانے سے پہلے · {review.client_told.checked_at})</span></h4>
      <p style={{ margin: '4px 0' }}><strong>نتیجہ:</strong> <span dir="ltr">{review.client_told.outlook_label}</span>{review.client_told.submitted_after_warning && <span style={{ color: '#b45309' }}> — کلائنٹ نے اس تنبیہ کے بعد Save and Submit سے بھیجی۔</span>}</p>
      {review.client_told.summary && <p dir="ltr" style={{ margin: '4px 0' }}>{review.client_told.summary}</p>}
      {!!review.client_told.problems?.length && <><strong>بتائی گئی کمیاں:</strong><ul dir="ltr" style={{ margin: '2px 0 6px' }}>{review.client_told.problems.map((text, index) => <li key={index}>{text}</li>)}</ul></>}
      {!!review.client_told.documents_needed?.length && <p style={{ margin: '4px 0' }}><strong>جن دستاویزات کا کہا گیا:</strong> <span dir="ltr">{review.client_told.documents_needed.join('; ')}</span></p>}
      {!!review.client_told.asked_to_obtain?.length && <p style={{ margin: '4px 0' }}><strong>منگوانے کا مشورہ:</strong> <span dir="ltr">{review.client_told.asked_to_obtain.join('; ')}</span></p>}
    </article>}
    {!!review?.document_checks?.length && <article><h4>دستاویزات کی خودکار جانچ</h4><ul dir={textDir}>{review.document_checks.map((item, index) => <li key={index} style={{ marginBottom: 6, color: item.status === 'warning' ? '#c53030' : 'inherit' }}>{item.message} <small>{(item.sources || []).map(reference)}</small></li>)}</ul></article>}
    {!!review?.components?.length && <article><h4>دستاویز میں درج اجزاء</h4><div className="table-wrap"><table><thead><tr><th>جز</th><th>CAS</th><th>مقدار</th><th>معلومات</th></tr></thead><tbody>{review.components.map((item, index) => { const ref = (review.research_sources || []).find(source => source.kind === 'component_chemistry' && source.title?.includes(item.cas)); return <tr key={item.cas}><td>{item.name || '—'}</td><td dir="ltr">{item.cas}</td><td dir="ltr">{item.percent || '—'}</td><td>{ref ? <a href={ref.url} target="_blank" rel="noreferrer">PubChem</a> : '—'}</td></tr>; })}</tbody></table></div></article>}
    {!!review?.document_facts?.length && <article><h4>دستاویزات سے حاصل شدہ معلومات</h4><ul dir={textDir}>{review.document_facts.map((item, index) => <li key={index} style={{ marginBottom: 6 }}><Highlight text={item.text} /> <small>{item.sources.map(reference)}</small></li>)}</ul></article>}
    {summary && <article><p dir={textDir} style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}><Highlight text={summary.text} /></p><small>{summary.sources.map(reference)}</small>{notesToShow.map(([key, item]) => <div key={key} style={{ marginTop: 10 }}><strong>{NOTE_LABELS[key] || key}</strong><p dir={textDir}><Highlight text={item.text} /></p><small>{(item.sources || []).map(reference)}</small></div>)}<p className="text-sm text-gray">Saved {review.reviewed_at}{review.provider_used ? ` · ${review.provider_used.provider} / ${review.provider_used.model}${review.provider_used.cache_hit ? ' · model response reused' : ''}` : ''}</p></article>}
    {review && !review.sources?.length && <p role="status">No document text was readable. General guidance and database/public references do not establish this product's actual composition or process.</p>}
    {review?.assessment && Object.entries(ASSESSMENT_LABELS).map(([key, label]) => review.assessment[key] ? <article key={key}><h4>{label}</h4><p dir={textDir} style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}><Highlight text={review.assessment[key].text} /></p><small>{review.assessment[key].sources.map(reference)}</small></article> : null)}
    {(() => {
      // The model often restates a question already shown in an assessment section (wording differs slightly).
      // A follow-up is hidden when most of its words already appear in one sentence of the sections above.
      const words = value => new Set(String(value || '').toLowerCase().replace(/[\p{P}\p{S}]/gu, ' ').split(/\s+/).filter(w => w.length >= 2));
      const sentences = Object.values(review?.assessment || {})
        .flatMap(item => String(item?.text || '').split(/[\n۔?.!]+/))
        .map(words)
        .filter(set => set.size >= 3);
      const overlap = (a, b) => {
        const shared = [...a].filter(w => b.has(w)).length;
        return a.size && b.size ? shared / Math.min(a.size, b.size) : 0;
      };
      const seen = [];
      const questions = (review?.follow_up_questions || []).filter(item => {
        const set = words(item.text);
        if (set.size < 3) return true;
        const repeatsSection = sentences.some(sentence => overlap(set, sentence) >= 0.5);
        const repeatsEarlier = seen.some(prev => overlap(set, prev) >= 0.6);
        seen.push(set);
        return !repeatsSection && !repeatsEarlier;
      });
      return questions.length > 0 && <article><h4><Bilingual text={"Supplier / Manufacturer سے اگلے سوالات"} /></h4><ol dir={textDir}>{questions.map((item, index) => <li dir={textDir} key={index} style={{ marginBottom: 10 }}>{item.text} <small>{item.sources.map(reference)}</small>{[['reason', 'وجہ'], ['purpose', 'مقصد'], ['background', 'پس منظر'], ['other_uses', 'دیگر استعمال']].map(([key, label]) => item[key] ? <div key={key} style={{ marginTop: 4, color: 'var(--text-secondary)', fontSize: '0.85rem' }}><strong>{label}: </strong>{item[key]}</div> : null)}</li>)}</ol></article>;
    })()}
    {!!review?.document_observations?.length && <details><summary>Document gaps — information for staff, not a submission block</summary>{review.document_observations.map((item, index) => <p key={index} dir={textDir}>{item.document}: <Highlight text={item.message} /> {(item.sources || []).map(reference)}</p>)}</details>}
    {!!review?.findings?.length && <div><h4>Important findings</h4>{review.findings.map((item, index) => <p key={index} dir={textDir}><Highlight text={item.text} /> <small>{item.sources.map(reference)}</small></p>)}</div>}
    {!!review?.alerts?.length && <div><h4>Configured term warnings</h4>{review.alerts.map((item, index) => <p key={index} dir={textDir}><strong>{item.term}</strong> {reference(item.source)}</p>)}</div>}
    {review && <details><summary>References, limits and unreadable-document notices</summary><p className="text-sm text-gray">{review.limits}</p>{review.documents?.filter(item => item.warning).map(item => <p key={item.id}>{item.id} ({item.type}): {item.warning}</p>)}{review.entity_warnings?.map((item, index) => <p key={index} dir={textDir}>{item}</p>)}{!review.clauses?.length && <p>No institutional clauses configured yet.</p>}{isAdmin() && review.department_notes && Object.entries(review.department_notes).map(([name, item]) => <p key={name} dir={textDir}><strong>{name}:</strong> {item.text} {item.sources.map(reference)}</p>)}</details>}
  </section>;
}
