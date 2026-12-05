import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Plus, Edit3, Save, X, Users, RefreshCw,
  Clock, AlertTriangle, ShieldCheck, ChevronDown, ChevronUp, Search
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLiveRecord, useLiveRevision } from '../hooks/useLiveData';
import { useToast } from '../contexts/ToastContext';
import * as frappe from '../api/frappe';
import { Spinner, EmptyState } from '../components/UI/Loaders';
import StatusBadge from '../components/UI/StatusBadge';
import Modal from '../components/UI/Modal';
import SelectField from '../components/UI/SelectField';
import ClientAccount from '../components/UI/ClientAccount';

/* ─── Validation ─── */
function validateClient(form) {
  const errors = {};
  if (!form.client_name?.trim()) errors.client_name = 'Client Name is required';
  if (!form.business_name?.trim()) errors.business_name = 'Business Name is required';
  if (!form.client_code?.trim()) errors.client_code = 'Client Code is required';
  if (!form.email?.trim()) errors.email = 'Email is required';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
    errors.email = 'Enter a valid email address';
  if (form.certified_since && form.certified_expiry) {
    if (new Date(form.certified_expiry) < new Date(form.certified_since))
      errors.certified_expiry = 'Expiry must be after Certified Since';
  }
  return errors;
}

const BLANK_CLIENT = {
  client_name: '', contact_no: '', telephone: '', email: '',
  business_name: '', client_code: '', contact_person: '',
  certified_since: '', certified_expiry: '', standards: '',
  is_active: 1, scope: '', products: '', region: '', city: '',
  category: '', address_type: '', address: '', ext: '', emails: [], phone_nos: [], records_hub: [],
};

/* ─── Status badge ─── */
function ClientStatusBadge({ client }) {
  const expiry = client.certified_expiry;
  if (!expiry) return <span style={{ padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', background: '#f1f5f9', color: '#64748b', fontWeight: 600 }}>No Expiry</span>;
  const days = Math.floor((new Date(expiry) - new Date()) / 86400000);
  if (days < 0)  return <span style={{ padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', background: '#fee2e2', color: '#b91c1c', fontWeight: 600 }}>Expired</span>;
  if (days < 30) return <span style={{ padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', background: '#fef3c7', color: '#92400e', fontWeight: 600 }}>Expiring ({days}d)</span>;
  if (days < 65) return <span style={{ padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', background: '#e0f7f5', color: '#1d6f6b', fontWeight: 600 }}>Soon ({days}d)</span>;
  return <span style={{ padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', background: '#d2f1ed', color: '#1d6f6b', fontWeight: 600 }}>Valid</span>;
}

/* ─── Field input helper ─── */
function Field({ label, name, type = 'text', required, form, setForm, errors }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 4, color: '#64748b' }}>
        {label}{required && <span style={{ color: '#ef4444' }}> *</span>}
      </label>
      <input
        className="form-control"
        type={type}
        list={['city', 'address', 'address_type'].includes(name) ? `client-${name === 'city' ? 'city' : 'address'}-options` : undefined}
        value={form[name] || ''}
        onChange={e => setForm(f => ({ ...f, [name]: e.target.value }))}
        style={{ borderColor: errors[name] ? '#ef4444' : undefined }}
      />
      {errors[name] && <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: 2 }}>{errors[name]}</div>}
    </div>
  );
}

/* ─── Client Form Modal ─── */
function ClientFormModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState({ ...BLANK_CLIENT, ...initial });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!!initial?.name);
  const [loadFailed, setLoadFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [links, setLinks] = useState({ city: [], address: [], audit: [] });
  const { success, error: showError } = useToast();

  useEffect(() => {
    Promise.all(['Cities', 'Address', 'Audit Documents'].map(doctype => frappe.getList(doctype, { fields: ['name'], orderBy: 'name asc', limit: 1000 })))
      .then(([city, address, audit]) => setLinks({ city, address, audit }))
      .catch(err => showError(`Linked field choices could not load: ${err.message}`));
  }, []);

  useEffect(() => {
    if (!initial?.name) return;
    let active = true;
    frappe.getClientDetail(initial.name).then(data => {
      if (active) setForm({ ...BLANK_CLIENT, ...data });
    }).catch(err => { if (active) { setLoadFailed(true); showError(err.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initial?.name]);

  const changeRow = (table, index, field, value) => setForm(prev => ({ ...prev,
    [table]: (prev[table] || []).map((row, i) => ({ ...row,
      ...(i === index ? { [field]: value } : (value === 1 && field.startsWith('is_primary') ? { [field]: 0 } : {})),
    })),
  }));

  const uploadRecord = async (index, file) => {
    if (!file || !initial?.name) return;
    setUploading(true);
    try {
      const result = await frappe.uploadFile(file, 'Client', initial.name, 'records_hub', true);
      changeRow('records_hub', index, 'attach_ilxb', result.file_url);
    } catch (err) { showError(err.message); } finally { setUploading(false); }
  };

  async function handleSave() {
    if (loading || loadFailed || uploading) return;
    const errs = validateClient(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSaving(true);
    try {
      let saved;
      if (initial?.name) {
        saved = await frappe.updateClient(initial.name, Object.fromEntries(Object.keys(BLANK_CLIENT).map(key => [key, form[key]])));
      } else {
        saved = await frappe.createClient(form);
      }
      success(initial?.name ? 'Client updated' : 'کلائنٹ اور اس کا یوزر بن گیا۔ یوزر نیم "Username" والے خانے میں دیکھیں؛ اب نیچے پاس ورڈ سیٹ کریں');
      onSave(saved);
    } catch (e) {
      showError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const fp = { form, setForm, errors };
  return (
    <Modal onClose={onClose}>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>{initial?.name ? 'Edit Client' : 'New Client'}</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose}><X size={18} /></button>
        </div>
        <div style={{ padding: '20px 24px' }}>
          {Object.entries(links).map(([key, rows]) => <datalist key={key} id={`client-${key}-options`}>{rows.map(row => <option key={row.name} value={row.name} />)}</datalist>)}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
            <Field label="Client Name" name="client_name" required {...fp} />
            <Field label="Email" name="email" type="email" required {...fp} />
            <div className="form-group">
              <label className="form-label">Username</label>
              <input className="form-control" dir="ltr" readOnly value={initial?.username || ''} placeholder="Created automatically when saved" style={{ background: '#f8fafc', color: '#475569' }} />
            </div>
            <Field label="Business Name" name="business_name" required {...fp} />
            <Field label="Client Code" name="client_code" required {...fp} />
            <Field label="Contact Person" name="contact_person" {...fp} />
            <Field label="Contact No" name="contact_no" {...fp} />
            <Field label="Telephone" name="telephone" {...fp} />
            <Field label="Category" name="category" {...fp} />
          </div>
          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 16, marginTop: 4 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Certification</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 20px' }}>
              <Field label="Certified Since" name="certified_since" type="date" {...fp} />
              <Field label="Certified Expiry" name="certified_expiry" type="date" {...fp} />
              <Field label="Ext." name="ext" type="date" {...fp} />
            </div>
            <Field label="Standards" name="standards" {...fp} />
          </div>
          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 16, marginTop: 4 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Location & Scope</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
              <div><label>Region</label><SelectField className="form-control" value={form.region || ''} onChange={e => setForm(prev => ({ ...prev, region: e.target.value }))}><option value="">Select region</option>{['Punjab', 'Sindh', 'KPK'].map(region => <option key={region}>{region}</option>)}</SelectField></div>
              <Field label="City" name="city" {...fp} />
              <Field label="Address Type" name="address_type" {...fp} />
              <Field label="Address" name="address" {...fp} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
              <Field label="Scope" name="scope" {...fp} />
              <Field label="Products" name="products" {...fp} />
            </div>
          </div>
          {loading && <Spinner />}
          {loadFailed && <p role="alert">Client details could not load. Close and reopen this form before editing.</p>}
          <p style={{ fontSize: '.8rem' }}>Status: {form.status || 'Not calculated'} (calculated from certification expiry)</p>
          {[
            { key: 'emails', label: 'Email Contacts', doctype: 'Contact Email', fields: [['email_id', 'Email', 'email'], ['is_primary', 'Primary', 'checkbox']] },
            { key: 'phone_nos', label: 'Phone Contacts', doctype: 'Contact Phone', fields: [['phone', 'Phone', 'text'], ['is_primary_phone', 'Primary Phone', 'checkbox'], ['is_primary_mobile_no', 'Primary Mobile', 'checkbox']] },
            { key: 'records_hub', label: 'Records Hub', doctype: 'Records Hub', fields: [['doc_type', 'Audit Document Type', 'text'], ['date', 'Date', 'date'], ['attach_ilxb', 'Attachment URL', 'text']] },
          ].map(table => <section key={table.key} style={{ borderTop: '1px solid #e2e8f0', paddingTop: 16, marginTop: 16 }}>
            <h4>{table.label}</h4>
            {(form[table.key] || []).map((row, index) => <div key={row.name || index} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              {table.fields.map(([field, label, type]) => <label key={field} style={{ flex: '1 1 140px', fontSize: '.75rem' }}>{label}<input className={type === 'checkbox' ? '' : 'form-control'} type={type} list={field === 'doc_type' ? 'client-audit-options' : undefined} checked={type === 'checkbox' ? !!row[field] : undefined} value={type === 'checkbox' ? undefined : row[field] || ''} onChange={e => changeRow(table.key, index, field, type === 'checkbox' ? Number(e.target.checked) : e.target.value)} /></label>)}
              {table.key === 'records_hub' && <label style={{ fontSize: '.75rem' }}>Upload attachment<input type="file" disabled={!initial?.name || uploading} onChange={e => uploadRecord(index, e.target.files?.[0])} />{!initial?.name && <small>Save Client first to upload files.</small>}</label>}
              <button type="button" className="btn btn-outline btn-sm" disabled={uploading} onClick={() => setForm(prev => ({ ...prev, [table.key]: prev[table.key].filter((_, i) => i !== index) }))}>Remove row</button>
            </div>)}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm(prev => ({ ...prev, [table.key]: [...(prev[table.key] || []), { doctype: table.doctype }] }))}>Add row</button>
          </section>)}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.875rem', marginTop: 8 }}>
            <input type="checkbox" checked={!!form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked ? 1 : 0 }))} />
            Is Active
          </label>
          <div style={{ background: '#e6f7f5', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 14px', marginTop: 16, fontSize: '0.8rem', color: '#166534' }}>
            <ShieldCheck size={14} style={{ marginRight: 6, display: 'inline' }} />
            Saving will automatically create or update the linked Frappe User with the Client role and assign document permissions.
          </div>
        </div>
        <div style={{ padding: '16px 24px', borderTop: '1px solid #f1f5f9', display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button className="btn btn-outline" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving || loading || loadFailed || uploading} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {saving ? <Spinner size={14} /> : <Save size={14} />}
            {initial?.name ? 'Save Changes' : 'Create Client'}
          </button>
        </div>
    </Modal>
  );
}

/* ─── Stat Card ─── */
function StatCard({ label, value, color = '#247f7b' }) {
  return (
    <div style={{
      background: 'var(--surface-card)',
      borderRadius: 14,
      padding: '16px 20px',
      border: '1px solid var(--border-base)',
      borderLeft: `4px solid ${color}`,
      boxShadow: 'var(--shadow-md)',
    }}>
      <div style={{ fontWeight: 800, fontSize: '1.5rem', color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, fontWeight: 500 }}>{label}</div>
    </div>
  );
}

/* ─── Permission block ─── */
function PermissionsBlock({ email }) {
  const [perms, setPerms] = useState(null);
  const [open, setOpen] = useState(false);
  const { error: showError } = useToast();

  const toggle = async () => {
    if (perms) { setOpen(!open); return; }
    try {
      const data = await frappe.getUserPermissions(email);
      setPerms(data);
      setOpen(true);
    } catch (e) { showError(e.message); }
  };

  return (
    <div style={{ marginTop: 16, marginBottom: 8 }}>
      <button className="btn btn-outline btn-sm" onClick={toggle} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ShieldCheck size={14} />User Permissions
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && perms && (
        <div style={{ marginTop: 8, border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
          <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
            <thead style={{ background: '#f8fafc' }}>
              <tr>
                <th style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b' }}>Allow</th>
                <th style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b' }}>For Value</th>
                <th style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b' }}>Default</th>
              </tr>
            </thead>
            <tbody>
              {perms.length === 0 && <tr><td colSpan={3} style={{ padding: '12px', color: '#94a3b8', textAlign: 'center' }}>No permissions found</td></tr>}
              {perms.map((p, i) => (
                <tr key={i} style={{ borderTop: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '8px 12px', fontWeight: 600 }}>{p.allow}</td>
                  <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: '#247f7b' }}>{p.for_value}</td>
                  <td style={{ padding: '8px 12px' }}>{p.is_default ? '✓' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ─── Client Detail ─── */
function ClientDetail({ client: initClient, onBack, onEdit }) {
  const queryRevision = useLiveRevision('Query');
  const liveClient = useLiveRecord('Client', initClient.name);
  const fullyLoaded = useRef(false);
  const [client, setClient] = useState(initClient);
  const [queries, setQueries] = useState([]);
  const [stateCounts, setStateCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    async function load() {
      try {
        const [full, qs, sc] = await Promise.all([
          (!fullyLoaded.current || liveClient?.modified !== client.modified ? frappe.getClientDetail(client.name).catch(() => client) : Promise.resolve(client)),
          frappe.getAllQueries([['client_name', '=', client.name]]),
          frappe.getStateCounts([['client_name', '=', client.name]]),
        ]);
        setClient(full);
        fullyLoaded.current = true;
        setQueries(qs);
        const map = {};
        sc.forEach(r => { map[r.state] = r.count; });
        setStateCounts(map);
      } finally { setLoading(false); }
    }
    load();
  }, [client.name, queryRevision, liveClient]);

  const fmt = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  /* Pivot: query_type × workflow_state */
  const typeSet = [...new Set(queries.map(q => q.query_types || 'Unknown'))];
  const stateSet = [...new Set(queries.map(q => q.workflow_state || 'Draft'))];
  const pivot = {};
  queries.forEach(q => {
    const t = q.query_types || 'Unknown', s = q.workflow_state || 'Draft';
    if (!pivot[t]) pivot[t] = {};
    pivot[t][s] = (pivot[t][s] || 0) + 1;
  });

  /* Manufacturer distribution */
  const mfCounts = {};
  queries.forEach(q => { if (q.manufacturer) mfCounts[q.manufacturer] = (mfCounts[q.manufacturer] || 0) + 1; });
  const topMf = Object.entries(mfCounts).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const maxMf = Math.max(1, ...topMf.map(([,v])=>v));

  if (loading) return <Spinner />;

  const STAT_CARDS = [
    ['Submitted','#4fd1c5'],['Approved','#2c9f98'],['Halal','#1d6f6b'],
    ['Haram','#b91c1c'],['Doubtful','#d97706'],['Rejected','#64748b'],
  ];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <button className="btn btn-ghost btn-icon" onClick={onBack}><ArrowLeft size={18} /></button>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0 }}>{client.client_name || client.name}</h2>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
            <span style={{ fontSize: '0.78rem', color: '#64748b', fontFamily: 'monospace' }}>{client.client_code}</span>
            <ClientStatusBadge client={client} />
          </div>
        </div>
        <button className="btn btn-outline btn-sm" onClick={() => onEdit(client)} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Edit3 size={14} /> Edit
        </button>
      </div>

      {/* Info grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Username</div>
          <div dir="ltr" style={{ fontWeight: 700, fontSize: '1rem', fontFamily: 'monospace' }}>{client.username || '—'}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>Portal login (the email also works)</div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Contact</div>
          <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{client.email || '—'}</div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>{[client.contact_no, client.telephone].filter(Boolean).join(' / ') || '—'}</div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>{client.contact_person || ''}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Certification</div>
          <div style={{ fontSize: '0.8rem' }}>Since: <b>{fmt(client.certified_since)}</b></div>
          <div style={{ fontSize: '0.8rem', marginTop: 4 }}>Expiry: <b>{fmt(client.certified_expiry)}</b></div>
          {client.ext && <div style={{ fontSize: '0.8rem', marginTop: 4 }}>Ext: <b>{fmt(client.ext)}</b></div>}
          {client.standards && <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>Standards: {client.standards}</div>}
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Location / Scope</div>
          <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{[client.city, client.region].filter(Boolean).join(', ') || '—'}</div>
          {client.scope && <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>Scope: {client.scope}</div>}
          {client.products && <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>Products: {client.products}</div>}
          {client.category && <div style={{ fontSize: '0.8rem', marginTop: 4 }}>Category: {client.category}</div>}
        </div>
      </div>

      {client.name && <ClientAccount client={client.name} />}
      {client.email && <PermissionsBlock email={client.email} />}

      {/* State summary */}
      <div style={{ marginTop: 20, marginBottom: 20 }}>
        <h3 style={{ marginBottom: 12 }}>Query Summary — {queries.length} total</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 20 }}>
          {STAT_CARDS.map(([s, c]) => <StatCard key={s} label={s} value={stateCounts[s] || 0} color={c} />)}
        </div>
      </div>

      {/* Pivot table: Type × State */}
      {typeSet.length > 0 && (
        <div className="card" style={{ marginBottom: 20, padding: 0 }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', fontWeight: 600, fontSize: '0.875rem' }}>
            Multi-Dimensional View: Query Type × Workflow State
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', fontSize: '0.78rem', borderCollapse: 'collapse', minWidth: 500 }}>
              <thead style={{ background: '#f8fafc' }}>
                <tr>
                  <th style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>Type ↓ / State →</th>
                  {stateSet.map(s => <th key={s} style={{ padding: '8px 10px', borderBottom: '1px solid #e2e8f0', color: '#64748b', whiteSpace: 'nowrap' }}>{s}</th>)}
                  <th style={{ padding: '8px 10px', borderBottom: '1px solid #e2e8f0', fontWeight: 700, color: '#374151' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {typeSet.map(t => {
                  const rowTotal = stateSet.reduce((a, s) => a + (pivot[t]?.[s] || 0), 0);
                  return (
                    <tr key={t} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '8px 12px', fontWeight: 600 }}>{t}</td>
                      {stateSet.map(s => (
                        <td key={s} style={{ padding: '8px 10px', textAlign: 'center', color: pivot[t]?.[s] ? '#1e3a5f' : '#cbd5e1', fontWeight: pivot[t]?.[s] ? 600 : 400 }}>
                          {pivot[t]?.[s] || '·'}
                        </td>
                      ))}
                      <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700, color: '#1e3a5f' }}>{rowTotal}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manufacturer distribution */}
      {topMf.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: 12 }}>Top Manufacturers</div>
          {topMf.map(([name, count]) => (
            <div key={name} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 3 }}>
                <span style={{ fontWeight: 500 }}>{name}</span><span style={{ color: '#64748b' }}>{count}</span>
              </div>
              <div style={{ height: 8, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', background: '#247f7b', borderRadius: 4, width: `${(count / maxMf) * 100}%`, transition: 'width 0.5s' }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Queries table */}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', fontWeight: 600, fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Queries ({queries.length})</span>
          <button className="btn btn-outline btn-sm" onClick={() => navigate(`/queries?client=${encodeURIComponent(client.name)}`)} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.78rem' }}>
            View All in List →
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Raw Material</th><th>Type</th><th>Manufacturer</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {queries.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>No queries</td></tr>}
              {queries.map(q => (
                <tr key={q.name} style={{ cursor: 'pointer' }} onClick={() => navigate(`/queries/${q.name}`)}>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: '#247f7b', fontWeight: 600 }}>{q.name}</td>
                  <td style={{ fontWeight: 500 }}>{q.raw_material}</td>
                  <td style={{ fontSize: '0.8rem', color: '#64748b' }}>{q.query_types || '—'}</td>
                  <td style={{ fontSize: '0.8rem', color: '#64748b' }}>{q.manufacturer || '—'}</td>
                  <td><StatusBadge state={q.workflow_state} /></td>
                  <td style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{fmt(q.creation)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Page ─── */
export default function ClientsPage() {
  const clientRevision = useLiveRevision('Client');
  const hasLoaded = useRef(false);
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { error: showError } = useToast();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState(null);
  const [modalClient, setModalClient] = useState(null);
  const [showExpiring, setShowExpiring] = useState(false);
  const [expiringList, setExpiringList] = useState([]);
  const [expiringLoading, setExpiringLoading] = useState(false);

  const loadClients = useCallback(async () => {
    if (!hasLoaded.current) setLoading(true);
    try {
      const data = await frappe.getAllList('Client', {
        fields: ['name','client_name','client_code','email','city','region','status','certified_expiry','is_active'],
        orderBy: 'client_name asc',
      });
      setClients(data);
      hasLoaded.current = true;
      setSelected(previous => previous ? data.find(row => row.name === previous.name) || null : null);
    } catch (e) { showError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadClients(); }, [loadClients, clientRevision]);

  const loadExpiring = async () => {
    setExpiringLoading(true);
    try {
      const data = await frappe.getExpiringClients(65, 1);
      setExpiringList(data); setShowExpiring(true);
    } catch (e) { showError(e.message); }
    finally { setExpiringLoading(false); }
  };

  const getStatus = c => {
    if (!c.certified_expiry) return 'Unknown';
    const d = Math.floor((new Date(c.certified_expiry) - new Date()) / 86400000);
    if (d < 0) return 'Expired'; if (d < 30) return 'Expiring'; if (d < 65) return 'Expiring Soon'; return 'Valid';
  };

  const filtered = clients.filter(c => {
    const s = !search ||
      (c.client_name||'').toLowerCase().includes(search.toLowerCase()) ||
      (c.client_code||'').toLowerCase().includes(search.toLowerCase()) ||
      (c.email||'').toLowerCase().includes(search.toLowerCase());
    const st = statusFilter === 'All' || getStatus(c) === statusFilter;
    return s && st;
  });

  const stats = {
    total: clients.length,
    valid: clients.filter(c => getStatus(c) === 'Valid').length,
    expiring: clients.filter(c => ['Expiring','Expiring Soon'].includes(getStatus(c))).length,
    expired: clients.filter(c => getStatus(c) === 'Expired').length,
  };

  const onSaved = (doc) => {
    setModalClient(null);
    loadClients();
    if (doc?.name) setSelected(doc);
  };

  if (selected) return (
    <ClientDetail client={selected} onBack={() => setSelected(null)} onEdit={c => { setSelected(null); setModalClient(c); }} />
  );

  return (
    <div>
      {modalClient !== null && (
        <ClientFormModal initial={modalClient} onSave={onSaved} onClose={() => setModalClient(null)} />
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0 }}>Clients</h2>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>{filtered.length} of {clients.length} clients</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-outline btn-sm" onClick={loadClients} title="Refresh" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Clock size={14} /> Refresh
          </button>
          <button className="btn btn-outline btn-sm" onClick={loadExpiring} disabled={expiringLoading} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={14} /> Expiring ({stats.expiring + stats.expired})
          </button>
          {isAdmin() && (
            <button className="btn btn-primary btn-sm" onClick={() => setModalClient({})} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Plus size={14} /> New Client
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
        <StatCard label="Total Clients" value={stats.total} color="#247f7b" />
        <StatCard label="Valid" value={stats.valid} color="#2c9f98" />
        <StatCard label="Expiring Soon" value={stats.expiring} color="#d97706" />
        <StatCard label="Expired" value={stats.expired} color="#b91c1c" />
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '12px 16px', marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input className="form-control" style={{ paddingLeft: 32 }} placeholder="Search name, code, email…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['All','Valid','Expiring','Expiring Soon','Expired'].map(s => (
            <button key={s} onClick={() => setStatusFilter(s)} style={{
              padding: '5px 12px', borderRadius: 999, fontSize: '0.78rem', cursor: 'pointer', border: '1px solid',
              borderColor: statusFilter === s ? '#247f7b' : '#e2e8f0',
              background: statusFilter === s ? '#247f7b' : '#fff',
              color: statusFilter === s ? '#fff' : '#374151',
              fontWeight: statusFilter === s ? 600 : 400,
            }}>{s}</button>
          ))}
        </div>
      </div>

      {/* Expiring panel */}
      {showExpiring && (
        <div className="card" style={{ marginBottom: 16, padding: 0, border: '1px solid #fef3c7' }}>
          <div style={{ padding: '12px 18px', background: '#fffbeb', borderBottom: '1px solid #fef3c7', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 600, fontSize: '0.875rem', color: '#92400e' }}>Clients Expiring / Expired</span>
            <button className="btn btn-ghost btn-icon" onClick={() => setShowExpiring(false)}><X size={14} /></button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Code</th><th>Expiry</th><th>Days Left</th><th>Status</th></tr></thead>
              <tbody>
                {expiringList.map(c => (
                  <tr key={c.name} style={{ cursor: 'pointer' }} onClick={() => { setShowExpiring(false); setSelected(c); }}>
                    <td style={{ fontWeight: 600, color: '#247f7b' }}>{c.client_name}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>{c.client_code || '—'}</td>
                    <td style={{ fontSize: '0.8rem' }}>{c.certified_expiry ? new Date(c.certified_expiry).toLocaleDateString('en-GB') : '—'}</td>
                    <td style={{ fontSize: '0.8rem', fontWeight: 600, color: c.days_left < 0 ? '#b91c1c' : c.days_left < 30 ? '#d97706' : '#374151' }}>
                      {c.days_left != null ? (c.days_left < 0 ? `${-c.days_left}d overdue` : `${c.days_left}d`) : '—'}
                    </td>
                    <td><span style={{ padding: '2px 10px', borderRadius: 999, fontSize: '0.75rem', background: c.days_left < 0 ? '#fee2e2' : '#fef3c7', color: c.days_left < 0 ? '#b91c1c' : '#92400e', fontWeight: 600 }}>{c.status_calc}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main table */}
      {loading ? <Spinner /> : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No clients found" description="No clients match your filter." />
      ) : (
        <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(0,0,0,.06)', overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', fontSize: '0.85rem', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>#</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Client Name</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Code</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Email</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Region</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Days Left</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Expiry</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c, idx) => {
                  const daysLeft = c.certified_expiry ? Math.ceil((new Date(c.certified_expiry) - new Date()) / 86400000) : null;
                  return (
                    <tr key={c.name} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background .1s' }} onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td style={{ padding: '12px 16px', color: '#94a3b8', fontSize: '0.78rem' }}>{idx + 1}</td>
                      <td style={{ padding: '12px 16px', fontWeight: 600, cursor: 'pointer', color: '#247f7b' }} onClick={() => setSelected(c)}>{c.client_name || c.name}</td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem', fontFamily: 'monospace', color: '#64748b' }}>{c.client_code || '—'}</td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem', color: '#64748b' }}>{c.email || '—'}</td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem', color: '#64748b' }}>{c.region || '—'}</td>
                      <td style={{ padding: '12px 16px', fontSize: '0.85rem', fontWeight: 600, color: daysLeft != null ? (daysLeft < 0 ? '#b91c1c' : daysLeft < 30 ? '#d97706' : daysLeft < 65 ? '#247f7b' : '#2c9f98') : '#94a3b8' }}>
                        {daysLeft != null ? (daysLeft < 0 ? `${-daysLeft}d overdue` : `${daysLeft}d`) : '—'}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem' }}>{c.certified_expiry ? new Date(c.certified_expiry).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
                      <td style={{ padding: '12px 16px' }}><ClientStatusBadge client={c} /></td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-outline btn-sm" onClick={() => navigate(`/queries?client=${encodeURIComponent(c.name)}`)}>Queries</button>
                          {isAdmin() && <button className="btn btn-ghost btn-sm" onClick={() => setModalClient(c)} title="Edit"><Edit3 size={13} /></button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
