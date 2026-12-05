import { useState, useEffect, useRef, useCallback } from 'react';
import { renderAsync } from 'docx-preview';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Save, Trash2, Plus, X, Paperclip, Printer, AlertTriangle, AlertCircle, Info, CheckCircle, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import * as frappe from '../api/frappe';
import StatusBadge from '../components/UI/StatusBadge';
import WorkflowActions from '../components/UI/WorkflowActions';
import { Spinner } from '../components/UI/Loaders';
import Modal from '../components/UI/Modal';
import SuggestionDropdown from '../components/UI/SuggestionDropdown';
import StaffAIReview from '../components/UI/StaffAIReview';
import { useLiveRecord } from '../hooks/useLiveData';
import { peekLiveDataset } from '../api/liveData';
import { isFinalDecision, materialFieldStyle } from '../utils/materialEvidence';
import SelectField from '../components/UI/SelectField';
import DraftMessage from '../components/UI/DraftMessage';
import TeamComments from '../components/UI/TeamComments';
import PrecheckDialog from '../components/UI/PrecheckDialog';
import QueryAssistant from '../components/UI/QueryAssistant';
import QueryChecklist from '../components/UI/QueryChecklist';
import ClientAICheck from '../components/UI/ClientAICheck';

const editableSignature = doc => JSON.stringify({ fields: ['raw_material', 'query_types', 'supplier', 'supplier_contact', 'manufacturer', 'manufacturer_contact', 'client_name'].map(field => doc[field] || ''), documents: (doc.documents || []).map(row => [row.name || '', row.documents || '', row.issue_date || '', row.expiry_date || '', row.attachment || '']) });
const childStamp = doc => `${(doc.documents || []).length}:${(doc.documents || []).map(row => String(row.modified || '')).sort().at(-1) || ''}`;

const DRAFT_KEY = 'sanha_query_draft';

function saveDraft(doc) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(doc)); } catch {}
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
}

/* ─── Document types requiring issue_date ─── */
const DOCS_NEED_ISSUE = new Set([
  'MSDS','Halal Declaration','TDS','SDS','Product Spec','PDS',
  'Lab Sample Report','Halal Questionnaire','Declaration','Halal Certificate',
]);

/* ─── Validate documents (mirrors backend validate_documents_on_state_change) ─── */
function validateDocuments(documents) {
  const errs = [];
  if (!documents || documents.length === 0) {
    return ['At least one document row is required before submitting.'];
  }
  documents.forEach((row, i) => {
    const n = i + 1;
    if (!row.attachment) errs.push(`Row #${n}: Please attach a file.`);
    if (DOCS_NEED_ISSUE.has(row.documents) && !row.issue_date)
      errs.push(`Row #${n}: Issue Date is required for ${row.documents}.`);
    if (row.documents === 'Halal Certificate' && !row.expiry_date)
      errs.push(`Row #${n}: Expiry Date is required for Halal Certificate.`);
  });
  return errs;
}

const BLANK_DOC = {
  doctype: 'Query',
  raw_material: '',
  query_types: '',
  supplier: '',
  supplier_contact: '',
  manufacturer: '',
  manufacturer_contact: '',
  client_name: '',
  documents: [],
  workflow_state: 'Draft',
};

export default function QueryForm() {
  const { name } = useParams();   // undefined → new
  const isNew = !name || name === 'new';
  const navigate = useNavigate();
  const { user, hasRole, isAdmin } = useAuth();
  const { success, error: showError } = useToast();

  const [doc, setDoc] = useState({ ...BLANK_DOC });
  const savedSignature = useRef(null);
  const savedChildren = useRef(null);
  const liveRecord = useLiveRecord('Query', name);
  const [remoteChanged, setRemoteChanged] = useState(false);
  const docRef = useRef(doc);
  const seenLiveRecord = useRef(null);
  docRef.current = doc;
  const [queryTypes, setQueryTypes] = useState([]);
  const [docTypes, setDocTypes] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [wfLoading, setWfLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [dupWarning, setDupWarning] = useState([]); // similar queries
  const [docWarnings, setDocWarnings] = useState([]); // document validation warnings
  const [previewFile, setPreviewFile] = useState(null); // inline file preview
  const [materialStatus, setMaterialStatus] = useState(null); // E-NUMBERS result
  const [materialLookupLoading, setMaterialLookupLoading] = useState(false);
  const [similarBanner, setSimilarBanner] = useState(null); // previous final-state query
  const [entityCandidates, setEntityCandidates] = useState({ suppliers: [], manufacturers: [], rawMaterials: [] });
  const dupTimer = useRef(null);
  const duplicateRequest = useRef(0);

  const isClient = hasRole('Client') && !isAdmin() && !hasRole('Evaluation') && !hasRole('SB User') && !hasRole('Certificate Manager');
  const isEvaluation = hasRole('Evaluation');
  const isSBUser = hasRole('SB User');
  const canSeeSimilar = isAdmin() || isEvaluation || isSBUser || hasRole('Certificate Manager');
  const materialStatusCode = String(materialStatus?.status || '').trim().toLowerCase();
  const negativePreviousDecision = ['Rejected', 'Haram'].includes(similarBanner?.workflow_state);
  const isDraft = doc.workflow_state === 'Draft';
  const canEdit = isNew || isAdmin() ||
    (isClient && ['Draft', 'Returned'].includes(doc.workflow_state)) ||
    (hasRole('Evaluation') && ['Submitted'].includes(doc.workflow_state)) ||
    (hasRole('SB User') && ['Submitted to SB', 'Under Review', 'Hold'].includes(doc.workflow_state));
  const canAppendDocuments = false;
  const canEditDocuments = canEdit || canAppendDocuments;

  useEffect(() => {
    async function loadMeta() {
      const [qt, dt, cl, entities] = await Promise.all([
        frappe.getQueryTypes(),
        frappe.getDocumentTypes(),
        isAdmin() ? frappe.getClients() : Promise.resolve([]),
        frappe.getAllEntities().catch(() => ({ suppliers: [], manufacturers: [], rawMaterials: [] })),
      ]);
      setQueryTypes(qt);
      setDocTypes(dt);
      setClients(cl);
      setEntityCandidates(entities);
    }
    loadMeta().catch(console.error);
  }, []);

  useEffect(() => {
    if (!isNew) {
      setLoading(true);
      frappe.getDoc('Query', name)
        .then(d => {
          // Check if current user has permission to view this query
          if (!isAdmin() && isClient) {
            const isOwner = d.owner === user?.name;
            const isClientQuery = d.client_name === user?.clientName;
            if (!isOwner && !isClientQuery) {
              showError('You do not have permission to view this query');
              navigate('/queries');
              return;
            }
          }
          setDoc(d);
          savedSignature.current = editableSignature(d); savedChildren.current = childStamp(d); setRemoteChanged(false);
        })
        .catch(e => { showError(e.message); navigate('/queries'); })
        .finally(() => setLoading(false));
    }
  }, [name]);

  useEffect(() => {
    if (isNew || !doc.name || !savedSignature.current) return;
    if (!liveRecord) {
      if (seenLiveRecord.current === name && peekLiveDataset('Query')?.ready) { showError('This Query was deleted or is no longer available.'); navigate('/queries'); }
      return;
    }
    seenLiveRecord.current = name;
    if (liveRecord.modified === doc.modified && liveRecord.__child_stamp === savedChildren.current) return;
    if (editableSignature(doc) !== savedSignature.current) { setRemoteChanged(true); return; }
    let active = true;
    frappe.getDoc('Query', name, { fresh: true }).then(updated => {
      if (!active) return;
      if (editableSignature(docRef.current) !== savedSignature.current) { setRemoteChanged(true); return; }
      if (String(updated.modified || '') < String(docRef.current.modified || '')) return;
      setDoc(updated); savedSignature.current = editableSignature(updated); savedChildren.current = childStamp(updated); setRemoteChanged(false);
    }).catch(error => { if (active) showError(error.message); });
    return () => { active = false; };
  }, [liveRecord, name, doc.name]);

  /* Duplicate check: call after raw_material / manufacturer changes */
  const checkDuplicates = useCallback(async (rawMaterial, manufacturer, docName, supplier = '') => {
    const generation = ++duplicateRequest.current;
    if (!rawMaterial?.trim()) { setDupWarning([]); return; }
    clearTimeout(dupTimer.current);
    dupTimer.current = setTimeout(async () => {
      try {
        const similar = await frappe.findSimilarQuery(rawMaterial.trim(), manufacturer?.trim() || '', docName || '', supplier?.trim() || '');
        if (generation === duplicateRequest.current) setDupWarning(similar.filter(isFinalDecision));
      } catch { if (generation === duplicateRequest.current) setDupWarning([]); }
    }, 600);
  }, []);
  useEffect(() => () => { duplicateRequest.current++; clearTimeout(dupTimer.current); }, []);

  /* E-NUMBERS + similar query lookups (debounced) */
  const lookupTimer = useRef(null);
  useEffect(() => {
    let active = true;
    const rm = (doc.raw_material || '').trim().toLowerCase();
    setMaterialStatus(null); setSimilarBanner(null);
    if (!rm) { setMaterialLookupLoading(false); return; }
    const mf = (doc.manufacturer || '').trim();

    clearTimeout(lookupTimer.current);
    lookupTimer.current = setTimeout(async () => {
      setMaterialLookupLoading(true);
      try {
        const [enumbers, similar] = await Promise.allSettled([
          frappe.eNumbersLookup(rm),
          canSeeSimilar && rm && mf
            ? frappe.findSimilarQuery(rm, mf, doc.name || '', doc.supplier || '')
            : Promise.resolve([]),
        ]);
        if (!active) return;
        setMaterialStatus(enumbers.status === 'fulfilled' ? enumbers.value[0] || null : null);
        setSimilarBanner(similar.status === 'fulfilled' ? similar.value.find(isFinalDecision) || null : null);
      } catch {
        if (active) { setMaterialStatus(null); setSimilarBanner(null); }
      } finally {
        if (active) setMaterialLookupLoading(false);
      }
    }, 400);
    return () => { active = false; clearTimeout(lookupTimer.current); };
  }, [doc.raw_material, doc.manufacturer, doc.supplier, doc.name, canSeeSimilar]);

  /* Field update helpers */
  const set = (field, val) => {
    setDoc(prev => {
      const next = { ...prev, [field]: val };
      if (field === 'raw_material' || field === 'manufacturer' || field === 'supplier') {
        checkDuplicates(
          field === 'raw_material' ? val : prev.raw_material,
          field === 'manufacturer' ? val : prev.manufacturer,
          prev.name,
          field === 'supplier' ? val : prev.supplier
        );
      }
      return next;
    });
    setErrors(prev => ({ ...prev, [field]: '' }));
  };

  /* Documents table */
  const addDocRow = () => setDoc(prev => ({
    ...prev,
    documents: [...(prev.documents || []), { doctype: 'Documents', documents: '', issue_date: '', expiry_date: '', attachment: '', __new: true }]
  }));
  const setDocRow = (idx, field, val) => setDoc(prev => {
    const rows = [...(prev.documents || [])];
    rows[idx] = { ...rows[idx], [field]: val };
    return { ...prev, documents: rows };
  });
  const removeDocRow = (idx) => setDoc(prev => ({
    ...prev,
    documents: prev.documents.filter((_, i) => i !== idx)
  }));

  /* Validate — mirrors backend validate_query logic */
  const validate = (checkDocs = false) => {
    const e = {};
    if (!doc.raw_material?.trim()) e.raw_material = 'Raw Material is required.';
    if (!doc.query_types) e.query_types = 'Query Type is required.';
    setErrors(e);
    if (Object.keys(e).length) return false;

    // Mirror validate_documents_on_state_change: block transitions out of Draft without docs
    if (checkDocs) {
      const docErrs = validateDocuments(doc.documents);
      setDocWarnings(docErrs);
      if (docErrs.length) return false;
    }
    return true;
  };

  /* Document warnings live check */
  useEffect(() => {
    if (doc.workflow_state !== 'Draft') return; // only warn on Draft
    const w = [];
    (doc.documents || []).forEach((row, i) => {
      const n = i + 1;
      if (row.documents && !row.attachment) w.push(`Row #${n}: Missing attachment for ${row.documents}.`);
      if (DOCS_NEED_ISSUE.has(row.documents) && !row.issue_date) w.push(`Row #${n}: ${row.documents} needs Issue Date.`);
      if (row.documents === 'Halal Certificate' && !row.expiry_date) w.push(`Row #${n}: Halal Certificate needs Expiry Date.`);
    });
    setDocWarnings(w);
  }, [doc.documents, doc.workflow_state]);

  /* Save */
  const handleSave = async (e) => {
    e?.preventDefault();
    await saveQuery(false);
  };

  /* Save and Submit: saves the Query, then submits it. Replaces automatic submission. */
  const handleSaveAndSubmit = async () => {
    await saveQuery(true);
  };

  // Client pre-submit check: { name, action, findings } while the dialog is open.
  const [precheck, setPrecheck] = useState(null);
  const [precheckBusy, setPrecheckBusy] = useState(false);

  const submitAnyway = async () => {
    if (!precheck) return;
    setPrecheckBusy(true);
    try {
      await frappe.applyWorkflow('Query', precheck.name, precheck.action);
      await frappe.recordPrecheckAdvice(precheck.name).catch(() => {});
      success('Query submitted. SANHA will review the notes.');
      const updated = await frappe.getDoc('Query', precheck.name);
      setDoc(updated);
      savedSignature.current = editableSignature(updated); savedChildren.current = childStamp(updated); setRemoteChanged(false);
      setPrecheck(null);
    } catch (ex) {
      showError(ex.message || 'Submission failed.');
    } finally {
      setPrecheckBusy(false);
    }
  };

  const saveQuery = async (submitAfter) => {
    // Drafts intentionally allow incomplete data; required fields apply on submission.
    if ((doc.workflow_state !== 'Draft' || submitAfter) && !validate(true)) return;
    setSaving(true);
    try {
      let saved;
      const payload = {
        raw_material: doc.raw_material,
        query_types: doc.query_types,
        supplier: doc.supplier || '',
        supplier_contact: doc.supplier_contact || '',
        manufacturer: doc.manufacturer || '',
        manufacturer_contact: doc.manufacturer_contact || '',
        documents: (doc.documents || []).map(r => ({
          name: r.name,
          doctype: 'Documents',
          documents: r.documents,
          issue_date: r.issue_date || null,
          expiry_date: r.expiry_date || null,
          attachment: r.attachment || '',
        })),
      };
      // Admin can set client_name; for non-admin it's auto-set server-side
      if (isAdmin() && doc.client_name) payload.client_name = doc.client_name;

      if (isNew) {
        saved = await frappe.createDoc('Query', payload);
      } else {
        saved = await frappe.updateDoc('Query', name, payload);
      }
      if (submitAfter && isClient) {
        const result = await frappe.precheckQuery(saved.name).catch(() => ({ findings: [] }));
        if (result.findings?.length) {
          setPrecheck({ name: saved.name, action: 'Submit', findings: result.findings });
          success('Query saved. Please review the notes before submitting.');
        } else {
          await frappe.applyWorkflow('Query', saved.name, 'Submit');
          success('Query saved and submitted.');
        }
      } else if (submitAfter) {
        await frappe.applyWorkflow('Query', saved.name, 'Submit');
        success('Query saved and submitted.');
      } else {
        success('Query saved successfully!');
      }
      setDoc(saved);
      savedSignature.current = editableSignature(saved); savedChildren.current = childStamp(saved); setRemoteChanged(false);
      navigate(`/queries/${saved.name}`);
    } catch (ex) {
      showError(ex.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  /* Real-time collaboration indicator — BroadcastChannel for same-browser tabs */
  const [otherViewers, setOtherViewers] = useState([]);
  useEffect(() => {
    if (!doc.name) return;
    const channel = new BroadcastChannel('sanha-collab');
    const msg = { type: 'viewing', doc: doc.name, user: user?.name, ts: Date.now() };
    channel.postMessage(msg);
    const handler = (e) => {
      if (e.data.type === 'viewing' && e.data.doc === doc.name && e.data.user !== user?.name) {
        setOtherViewers(prev => {
          const filtered = prev.filter(v => v.user !== e.data.user);
          return [...filtered, { user: e.data.user, ts: e.data.ts }];
        });
      }
    };
    channel.addEventListener('message', handler);
    // Clean stale viewers every 10s
    const cleanup = setInterval(() => {
      setOtherViewers(prev => prev.filter(v => Date.now() - v.ts < 10000));
    }, 10000);
    return () => {
      channel.postMessage({ type: 'leave', doc: doc.name, user: user?.name });
      channel.removeEventListener('message', handler);
      channel.close();
      clearInterval(cleanup);
    };
  }, [doc.name, user?.name]);

  /* Auto-save draft to localStorage for new queries */
  const [recoveredDraft, setRecoveredDraft] = useState(null);
  const [showAssist, setShowAssist] = useState(false);
  useEffect(() => {
    if (!isNew) return;
    const saved = loadDraft();
    if (saved) setRecoveredDraft(saved);
  }, []);

  /* Accept recovered draft */
  const restoreDraft = () => {
    if (recoveredDraft) {
      setDoc(prev => ({ ...prev, ...recoveredDraft }));
      setRecoveredDraft(null);
    }
  };
  const dismissRecovery = () => { clearDraft(); setRecoveredDraft(null); };

  /* Periodic auto-save (every 5s while form has content) */
  useEffect(() => {
    if (!isNew) return;
    const hasContent = doc.raw_material || doc.manufacturer || (doc.documents?.length > 0);
    if (!hasContent) return;
    const timer = setInterval(() => saveDraft({ raw_material: doc.raw_material, manufacturer: doc.manufacturer, query_types: doc.query_types, supplier: doc.supplier, supplier_contact: doc.supplier_contact, manufacturer_contact: doc.manufacturer_contact, documents: doc.documents }), 5000);
    return () => clearInterval(timer);
  }, [isNew, doc.raw_material, doc.manufacturer, doc.query_types, doc.supplier, doc.supplier_contact, doc.manufacturer_contact, doc.documents]);

  /* Clear draft on successful save */
  useEffect(() => {
    if (!isNew) clearDraft();
  }, [isNew]);

  /* Workflow action — validates docs before non-Draft transitions */
  const handleAction = async (action) => {
    // If submitting (moving out of Draft), run full doc validation
    const movingFromDraft = doc.workflow_state === 'Draft';
    if (movingFromDraft || doc.workflow_state === 'Returned') {
      if (!validate(true)) return;
      const docErrs = validateDocuments(doc.documents);
      if (docErrs.length) {
        setDocWarnings(docErrs);
        showError('Please fix document issues before submitting: ' + docErrs[0]);
        return;
      }
    }
    if (isClient && (movingFromDraft || doc.workflow_state === 'Returned')) {
      const result = await frappe.precheckQuery(doc.name).catch(() => ({ findings: [] }));
      if (result.findings?.length) {
        setPrecheck({ name: doc.name, action, findings: result.findings });
        return;
      }
    }
    setWfLoading(true);
    try {
      await frappe.applyWorkflow('Query', doc.name, action);
      success(`Action "${action}" applied.`);
      const updated = await frappe.getDoc('Query', doc.name);
      setDoc(updated);
      savedSignature.current = editableSignature(updated); savedChildren.current = childStamp(updated); setRemoteChanged(false);
      setDocWarnings([]);
    } catch (ex) {
      showError(ex.message || 'Workflow action failed.');
    } finally {
      setWfLoading(false);
    }
  };

  if (loading) return <Spinner />;

  const showDupWarning = dupWarning.length > 0 && !doc.name;  // only for new docs

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      {/* Back + title */}
      <div className="flex items-center gap-3 mb-4">
        <button className="btn btn-ghost btn-icon" onClick={() => navigate(-1)}>
          <ArrowLeft size={18} />
        </button>
        <div style={{ flex: 1 }}>
          <h2>{isNew ? 'New Query' : doc.name}</h2>
          {!isNew && <p className="text-sm text-gray">Raw Material: {doc.raw_material}</p>}
        </div>
        {!isNew && <StatusBadge state={doc.workflow_state} />}
        {otherViewers.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', background: '#f0f9ff', borderRadius: 999, fontSize: '0.72rem', color: '#0369a1', fontWeight: 500 }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#4fd1c5', animation: 'pulse 1.5s ease infinite' }} />
            {otherViewers.map(v => v.user?.split('@')[0]).join(', ')} viewing
          </div>
        )}
        {!isNew && (
          <Link to={`/queries/${doc.name}/print`} className="btn btn-outline btn-sm">
            <Printer size={14} /> Print
          </Link>
        )}
      </div>

      {remoteChanged && <div className="card" role="status" style={{ marginBottom: 16 }}><strong>This Query has newer backend changes.</strong><p>Your unsaved edits have been preserved. Review the latest record before saving; use Reload to replace your local edits.</p><button type="button" className="btn btn-outline" onClick={async () => { const latest = await frappe.getDoc('Query', name, { fresh: true }); setDoc(latest); savedSignature.current = editableSignature(latest); savedChildren.current = childStamp(latest); setRemoteChanged(false); }}>Reload latest record</button></div>}
      {isClient && (isNew || isDraft) && <div className="card" style={{ marginBottom: 16, lineHeight: 1.9 }}>
        <div dir="rtl" style={{ textAlign: 'right' }}>
          <strong>Query کیسے بھریں</strong>
          <ul style={{ margin: '6px 0', paddingInlineStart: 20 }}>
            <li>نامکمل Query "محفوظ کریں" سے رکھ لیں اور بعد میں مکمل کریں۔ تمام ضروری خانے اور دستاویزات مکمل ہونے پر Query جانچ کے لیے آگے بھیج دی جاتی ہے۔</li>
            <li><strong>Manufacturer:</strong> اس کمپنی کا پورا نام لکھیں جو یہ خام مال <strong>بناتی</strong> ہے، بالکل ویسا جیسا اس کے حلال سرٹیفیکیٹ یا MSDS پر لکھا ہے۔</li>
            <li><strong>Supplier:</strong> اس کمپنی کا پورا نام لکھیں جس سے آپ یہ خام مال <strong>خریدتے</strong> ہیں۔ اگر آپ براہِ راست Manufacturer سے خریدتے ہیں تو یہاں بھی وہی نام لکھیں۔</li>
            <li>مختصر نام، صرف شہر، یا "N/A" نہ لکھیں؛ ایک کمپنی کا نام ہر Query میں ایک ہی ہجے سے لکھیں۔</li>
          </ul>
        </div>
        <div dir="ltr" style={{ textAlign: 'left', borderTop: '1px dashed var(--border-color, #cbd5e1)', paddingTop: 8 }}>
          <strong>How to fill in a Query</strong>
          <ul style={{ margin: '6px 0', paddingInlineStart: 20 }}>
            <li>Save an incomplete Query and finish it later. Once all required fields and documents are complete, the Query is sent on for evaluation.</li>
            <li><strong>Manufacturer:</strong> the full name of the company that <strong>makes</strong> the material, exactly as written on its halal certificate or MSDS.</li>
            <li><strong>Supplier:</strong> the full name of the company you <strong>buy</strong> it from. If you buy directly from the manufacturer, write the same name here.</li>
            <li>Do not use short names, a city only, or "N/A"; spell a company the same way in every Query.</li>
          </ul>
        </div>
      </div>}
      {isClient && (isNew || isDraft) && (() => {
        // Shows what is still missing. Submission rules are enforced by the server, not by this card.
        const missing = [
          !doc.raw_material?.trim() && 'Raw Material',
          !doc.query_types && 'Query Type',
          ...validateDocuments(doc.documents),
        ].filter(Boolean);
        return (
          <div className="card" style={{ marginBottom: 16 }} aria-live="polite">
            <strong>{missing.length === 0 ? 'تمام ضروری معلومات مکمل ہیں' : 'یہ معلومات باقی ہیں'}</strong>
            {missing.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingInlineStart: 18, fontSize: '0.875rem' }}>
                {missing.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
              </ul>
            )}
            <p className="text-sm" style={{ marginTop: 8 }}>
              {missing.length === 0
                ? 'محفوظ کرنے کے پانچ منٹ بعد سسٹم اس ڈرافٹ کو خود سبمٹ کرے گا۔ سرور یہی شرائط دوبارہ جانچتا ہے۔'
                : 'جب تک یہ معلومات مکمل نہیں ہوں گی، یہ Query خود بخود سبمٹ نہیں ہوگی۔'}
            </p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowAssist(value => !value)}>
              {showAssist ? 'بند کریں' : 'پیغام تیار کریں'}
            </button>
            {showAssist && <div style={{ marginTop: 12 }}><DraftMessage /></div>}
          </div>
        );
      })()}
      {!isNew && doc.name && !isClient && <TeamComments query={doc.name} />}
      {!isNew && doc.name && (isAdmin() || hasRole('Evaluation') || hasRole('SB User')) && <div style={{ margin: '0 0 12px' }}><Link className="btn btn-outline btn-sm" to={`/email?tab=compose&query=${encodeURIComponent(doc.name)}`}>اس Query کے بارے میں ای میل لکھیں</Link></div>}
      {!isNew && doc.name && isClient && <div style={{ margin: '0 0 12px' }}><Link className="btn btn-outline btn-sm" to={`/messages?tab=assistant&ask=${encodeURIComponent(`Tell me the status of ${doc.name} and what I need to do next.`)}`}>Ask AI about this query</Link></div>}
      {!isNew && doc.name && (isAdmin() || hasRole('Evaluation') || hasRole('SB User')) && <QueryAssistant query={doc.name} />}
      {precheck && <PrecheckDialog findings={precheck.findings} busy={precheckBusy} onClose={() => setPrecheck(null)} onSubmitAnyway={submitAnyway} />}
      {!isNew && doc.name && doc.workflow_state !== 'Draft' && (isAdmin() || hasRole('Evaluation') || hasRole('SB User') || hasRole('Certificate Manager')) && <StaffAIReview key={`${doc.name}:${doc.modified}`} query={doc.name} />}
      {/* Recovered draft banner */}
      {recoveredDraft && (
        <div style={{ background:'#f0f9ff', border:'1px solid #bae6fd', borderRadius:8, padding:'10px 14px', marginBottom:16, display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' }}>
          <Info size={15} color="#0284c7" />
          <span style={{ flex:1, fontSize:'0.85rem', color:'#0369a1' }}>You have an unsaved draft from a previous session.</span>
          <button className="btn btn-primary btn-sm" onClick={restoreDraft}>Restore Draft</button>
          <button className="btn btn-ghost btn-sm" onClick={dismissRecovery}>Discard</button>
        </div>
      )}

      {/* Duplicate warning */}
      {showDupWarning && (
        <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'10px 14px', marginBottom:16 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, fontWeight:600, color:'#92400e', marginBottom:6, fontSize:'0.875rem' }}>
            <AlertTriangle size={15} /> Possible duplicate detected
          </div>
          {dupWarning.map(r => <SimilarQueryCard key={r.name} match={r} compact />)}
          <div style={{ fontSize:'0.75rem', color:'#92400e', marginTop:8 }}>You may proceed, but the server will block if a true duplicate exists in the same scope.</div>
        </div>
      )}

      {/* Document validation warnings */}
      {docWarnings.length > 0 && (
        <div style={{ background:'#fff7ed', border:'1px solid #fed7aa', borderRadius:8, padding:'10px 14px', marginBottom:16 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, fontWeight:600, color:'#c2410c', marginBottom:6, fontSize:'0.875rem' }}>
            <AlertCircle size={15} /> Document validation issues
          </div>
          {docWarnings.map((w, i) => (
            <div key={i} style={{ fontSize:'0.8rem', color:'#9a3412', marginTop:3 }}>• {w}</div>
          ))}
          <div style={{ fontSize:'0.75rem', color:'#c2410c', marginTop:6 }}>These issues must be resolved before the query can leave Draft state.</div>
        </div>
      )}

      {/* Workflow actions */}
      {!isNew && (
        <WorkflowActions
          workflowState={doc.workflow_state}
          roles={user?.roles || []}
          onAction={handleAction}
          loading={wfLoading}
        />
      )}

      {isClient && !isNew && !isDraft && (
        <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#9a3412', fontSize: '0.85rem' }}>
          This query has been submitted. Query details are locked, but you can add new supporting documents.
        </div>
      )}

      {/* Form card */}
      <form onSubmit={handleSave}>
        {/* Section 1: Query Details */}
        <div className="card mb-4">
          <div className="section-title">Query Details</div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Raw Material <span className="required">*</span></label>
              <div style={{ position: 'relative' }}>
                <input
                  className={`form-control ${errors.raw_material ? 'error' : ''}`}
                  value={doc.raw_material}
                  onChange={e => set('raw_material', e.target.value)}
                  placeholder="e.g. Soy Lecithin"
                  disabled={!canEdit}
                  style={materialFieldStyle(doc.raw_material, materialStatus)}
                />
                {materialLookupLoading && (
                  <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: '0.7rem', color: '#94a3b8' }}>...</span>
                )}
                {materialStatus && (
                  <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)' }}>
                    {materialStatusCode === 'halal' ? <CheckCircle size={16} color="#2c9f98" /> :
                     materialStatusCode === 'haram' ? <XCircle size={16} color="#dc2626" /> :
                     <AlertTriangle size={16} color="#d97706" />}
                  </span>
                )}
              </div>
              {errors.raw_material && <div className="form-error">{errors.raw_material}</div>}

              {/* E-NUMBERS status banner */}
              {materialStatus && (
                <div style={{
                  marginTop: 6, padding: '6px 10px', borderRadius: 6, fontSize: '0.75rem',
                  backgroundColor: materialFieldStyle(doc.raw_material, materialStatus).backgroundColor,
                  color: materialStatusCode === 'halal' ? '#155724' : materialStatusCode === 'haram' ? '#721c24' : '#856404',
                }}>
                  <b>{materialStatus.status || 'Unknown'}</b> —
                  matched via <b>{materialStatus.match_type}</b>
                  {materialStatus.source ? ` | Source: ${materialStatus.source}` : ''}
                </div>
              )}
              {!!doc.raw_material?.trim() && !materialLookupLoading && !materialStatus && <small>No E-NUMBERS match confirmed. Yellow is an information gap, not a halal decision.</small>}

              {/* Similar previous query banner (Evaluation/SB User only) */}
              {canSeeSimilar && similarBanner && (
                <div style={{
                  marginTop: 8, padding: '10px 12px', borderRadius: 8, fontSize: '0.78rem',
                  backgroundColor: negativePreviousDecision ? '#f8d7da' : '#ecfdf5', color: negativePreviousDecision ? '#721c24' : '#14532d',
                  border: `1px solid ${negativePreviousDecision ? '#f5c6cb' : '#c3e6cb'}`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, marginBottom: 6 }}>
                    <CheckCircle size={14} /> Existing material history may help your review
                  </div>
                  <SimilarQueryCard match={similarBanner} />
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Query Type <span className="required">*</span></label>
              <SelectField
                className={`form-control form-select ${errors.query_types ? 'error' : ''}`}
                value={doc.query_types}
                onChange={e => set('query_types', e.target.value)}
                disabled={!canEdit}
              >
                <option value="">— Select Type —</option>
                {queryTypes.map(qt => (
                  <option key={qt.name} value={qt.name}>{qt.query_type_name || qt.name}</option>
                ))}
              </SelectField>
              {errors.query_types && <div className="form-error">{errors.query_types}</div>}
            </div>
            {/* Clients do not see this box; their account is still recorded on the query by the server. */}
            {!isClient && <div className="form-group">
              <label className="form-label">Client</label>
              <input
                className="form-control"
                value={doc.client_name || '—'}
                readOnly
                disabled
                style={{ background: '#f8fafc', color: '#64748b', cursor: 'default' }}
              />
            </div>}
          </div>
        </div>

        {/* Section 2: Supplier */}
        <div className="card mb-4">
          <div className="section-title">Supplier Information</div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Supplier Name</label>
              <SuggestionDropdown
                value={doc.supplier}
                onChange={v => set('supplier', v)}
                candidates={entityCandidates.suppliers}
                entityType="supplier"
                placeholder="Supplier company name"
                disabled={!canEdit}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Supplier Email</label>
              <input className="form-control" type="email" value={doc.supplier_contact || ''} onChange={e => set('supplier_contact', e.target.value)} placeholder="supplier@company.com" disabled={!canEdit} />
            </div>
          </div>
        </div>

        {/* Section 3: Manufacturer */}
        <div className="card mb-4">
          <div className="section-title">Manufacturer Information</div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Manufacturer Name</label>
              <SuggestionDropdown
                value={doc.manufacturer}
                onChange={v => set('manufacturer', v)}
                candidates={entityCandidates.manufacturers}
                entityType="manufacturer"
                placeholder="Manufacturer company name"
                disabled={!canEdit}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Manufacturer Email</label>
              <input className="form-control" type="email" value={doc.manufacturer_contact || ''} onChange={e => set('manufacturer_contact', e.target.value)} placeholder="mfr@company.com" disabled={!canEdit} />
            </div>
          </div>
        </div>

        {/* What this Query Type needs and what is still missing (while the client can still change the query). */}
        {(canEdit || canAppendDocuments) && <QueryChecklist doc={doc} onUseName={canEdit ? (field, value) => set(field, value) : null} />}
        {/* Client-level AI reading of the client's own documents (never staff notes or halal opinions). */}
        {!isNew && doc.name && isClient && <ClientAICheck key={`${doc.name}:${doc.modified}`} doc={doc} />}

        {/* Section 4: Documents */}
        <div className="card mb-4">
          <div className="section-title">Supporting Documents</div>
          <div className="doc-table-wrap">
            <div className="doc-table-header cols-5">
              <span>Document Type</span>
              <span>Issue Date</span>
              <span>Expiry Date</span>
              <span>Attachment</span>
              <span></span>
            </div>
            {(doc.documents || []).map((row, idx) => {
              const isNewDocumentRow = !!row.__new || !row.name;
              const rowCanEdit = canEdit || (canAppendDocuments && isNewDocumentRow);
              return (
              <div key={idx} className="doc-table-row cols-5">
                <SelectField
                  className="form-control form-select"
                  style={{ fontSize: '0.8125rem', padding: '6px 30px 6px 8px' }}
                  value={row.documents}
                  onChange={e => setDocRow(idx, 'documents', e.target.value)}
                  disabled={!rowCanEdit}
                >
                  <option value="">— Select —</option>
                  {docTypes.map(dt => <option key={dt.name} value={dt.name}>{dt.name}</option>)}
                </SelectField>
                <input
                  type="date" className="form-control"
                  style={{ fontSize: '0.8125rem', padding: '6px 8px' }}
                  value={row.issue_date || ''}
                  onChange={e => setDocRow(idx, 'issue_date', e.target.value)}
                  disabled={!rowCanEdit}
                />
                <input
                  type="date" className="form-control"
                  style={{ fontSize: '0.8125rem', padding: '6px 8px' }}
                  value={row.expiry_date || ''}
                  onChange={e => setDocRow(idx, 'expiry_date', e.target.value)}
                  disabled={!rowCanEdit}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {row.attachment ? (
                    <button type="button" className="btn btn-outline btn-sm" style={{ fontSize: '0.75rem' }} onClick={() => setPreviewFile(row.attachment)}>
                      <Paperclip size={11} /> View
                    </button>
                  ) : rowCanEdit ? (
                    <FileUploadCell
                      onUploaded={(url) => setDocRow(idx, 'attachment', url)}
                      docname={doc.name}
                      onError={showError}
                    />
                  ) : <span className="text-xs text-gray">No file</span>}
                </div>
                {rowCanEdit && (
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => removeDocRow(idx)} style={{ color: '#dc2626' }}>
                    <X size={14} />
                  </button>
                )}
              </div>
            );})}
            {canEditDocuments && (
              <div style={{ padding: '10px 14px', borderTop: (doc.documents || []).length ? '1px solid #f1f5f9' : 'none' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={addDocRow}>
                  <Plus size={14} /> Add Document
                </button>
              </div>
            )}
            {(doc.documents || []).length === 0 && !canEditDocuments && (
              <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.875rem' }}>
                No documents attached
              </div>
            )}
          </div>
        </div>

        {/* Meta info (non-new) */}
        {!isNew && (
          <div className="card mb-4">
            <div className="section-title">Record Information</div>
            <div className="grid-3">
              <div>
                <div className="text-xs text-gray mb-1">Created by</div>
                <div className="text-sm font-semibold">{doc.owner || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-gray mb-1">Created on</div>
                <div className="text-sm font-semibold">{doc.creation ? new Date(doc.creation).toLocaleString() : '—'}</div>
              </div>
              <div>
                <div className="text-xs text-gray mb-1">Last modified</div>
                <div className="text-sm font-semibold">{doc.modified ? new Date(doc.modified).toLocaleString() : '—'}</div>
              </div>
              {doc.client_name && !isClient && <div>
                <div className="text-xs text-gray mb-1">Client</div>
                <div className="text-sm font-semibold">{doc.client_name}</div>
              </div>}
              {doc.client_code && !isClient && <div>
                <div className="text-xs text-gray mb-1">Client Code</div>
                <div className="text-sm font-semibold">{doc.client_code}</div>
              </div>}
            </div>
          </div>
        )}

        {/* Footer actions */}
        {(canEdit || canAppendDocuments) && (
          <div className="flex gap-3" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={() => navigate(-1)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving...' : isNew ? 'Save Query' : canAppendDocuments ? 'Save Documents' : 'Save Changes'}
            </button>
            {hasRole('Client') && (isNew || doc.workflow_state === 'Draft') && (
              <button type="button" className="btn btn-primary" disabled={saving} onClick={handleSaveAndSubmit}>
                {saving ? 'Saving...' : 'Save and Submit'}
              </button>
            )}
          </div>
        )}
      </form>

      {/* Inline file preview modal */}
      {previewFile && (
        <FilePreviewModal fileUrl={previewFile} onClose={() => setPreviewFile(null)} />
      )}
    </div>
  );
}

function SimilarQueryCard({ match, compact = false }) {
  const docs = match.documents || [];
  return (
    <div style={{ marginTop: compact ? 6 : 0, padding: compact ? '6px 0' : 0, fontSize: '0.78rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <a href={`/queries/${match.name}`} target="_blank" rel="noopener noreferrer" style={{ color: compact ? '#b45309' : '#047857', fontWeight: 800, fontFamily: 'monospace' }}>
          {match.name}
        </a>
        <StatusBadge state={match.workflow_state} />
        <span><b>Client:</b> {match.client_name || match.owner || 'Unknown'}</span>
      </div>
      <div style={{ marginTop: 4, color: compact ? '#78350f' : '#166534' }}>
        <b>{match.raw_material}</b>
        {match.manufacturer ? <> | Mfr: {match.manufacturer}</> : null}
        {match.supplier ? <> | Supplier: {match.supplier}</> : null}
      </div>
      {docs.length > 0 && (
        <div style={{ marginTop: 6, display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {docs.slice(0, 5).map((doc, idx) => (
            <span key={`${doc.documents || 'doc'}-${idx}`} style={{ padding: '2px 8px', borderRadius: 999, background: compact ? '#fef3c7' : '#d2f1ed', border: '1px solid rgba(0,0,0,.08)', fontSize: '0.72rem' }}>
              {doc.documents || 'Document'}{doc.expiry_date ? ` exp ${new Date(doc.expiry_date).toLocaleDateString('en-GB')}` : ''}
            </span>
          ))}
          {docs.length > 5 && <span style={{ fontSize: '0.72rem', color: '#64748b' }}>+{docs.length - 5} more</span>}
        </div>
      )}
    </div>
  );
}

/* Inline file preview modal */
/* Renders a Word (.docx) file inside the viewer. The file is fetched and converted in the browser. */
function DocxViewer({ url }) {
  const holder = useRef(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);
    fetch(url, { credentials: 'include' })
      .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.blob(); })
      .then(blob => (holder.current ? renderAsync(blob, holder.current, undefined, { inWrapper: true, ignoreWidth: false }) : null))
      .then(() => { if (active) setLoading(false); })
      .catch(err => { if (active) { setError(err.message || 'Unknown error'); setLoading(false); } });
    return () => { active = false; };
  }, [url]);

  return (
    <div style={{ height: '100%', overflow: 'auto', background: '#e5e7eb' }}>
      {loading && !error && <p style={{ padding: 16, color: '#374151' }}>فائل لوڈ ہو رہی ہے…</p>}
      {error && <p role="alert" style={{ padding: 16, color: '#b91c1c' }}>فائل دکھائی نہیں جا سکی: {error}۔ نیچے Download سے کھولیں۔</p>}
      <div ref={holder} />
    </div>
  );
}

function FilePreviewModal({ fileUrl, onClose }) {
  const ext = fileUrl.split('?')[0].split('.').pop()?.toLowerCase();
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext);
  const isDocx = ext === 'docx';
  const fileName = decodeURIComponent(fileUrl.split('/').pop().split('?')[0]);

  return (
    <Modal
      onClose={onClose}
      style={{ background: 'rgba(0,0,0,0.75)', zIndex: 9999, display: 'flex', flexDirection: 'column' }}
    >
      {/* Header bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', background: '#1e293b', flexShrink: 0 }}>
        <button onClick={onClose} style={{ color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: 4 }}>
          <X size={14} /> Close
        </button>
        <span style={{ color: '#e2e8f0', fontSize: '0.8rem', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fileName}</span>
        <a href={fileUrl} download={fileName} style={{ color: '#4fd1c5', fontSize: '0.8rem', textDecoration: 'none' }}>⬇ Download</a>
      </div>
      {/* Preview area */}
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', background: '#0f172a' }}>
        {isImage ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', padding: 16 }}>
            <img src={fileUrl} alt={fileName} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 4 }} />
          </div>
        ) : isDocx ? (
          <DocxViewer url={fileUrl} />
        ) : (
          <iframe
            src={fileUrl}
            title={fileName}
            style={{ width: '100%', height: '100%', border: 'none' }}
          />
        )}
      </div>
    </Modal>
  );
}

/* Inline file upload button */
function FileUploadCell({ onUploaded, docname, onError }) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const result = await frappe.uploadFile(file, 'Query', docname || 'New Query', 'attachment');
      onUploaded(result.file_url || result.file_name);
    } catch (ex) {
      console.error(ex);
      onError?.('Upload failed: ' + ex.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <label className="btn btn-outline btn-sm" style={{ fontSize: '0.75rem', cursor: 'pointer' }}>
      <Paperclip size={11} />
      {uploading ? 'Uploading…' : 'Upload'}
      <input type="file" style={{ display: 'none' }} onChange={handleFile} />
    </label>
  );
}
