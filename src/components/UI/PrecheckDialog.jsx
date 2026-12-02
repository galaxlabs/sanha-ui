import { useState } from 'react';
import Modal from './Modal';

/* Shown to a client before submission when the code checks found problems. It never blocks submission. */
export default function PrecheckDialog({ findings, busy, onClose, onSubmitAnyway }) {
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState(null);

  async function copy(index, draft) {
    try {
      await navigator.clipboard.writeText(`Subject: ${draft.subject}${String.fromCharCode(10, 10)}${draft.body}`);
      setCopied(index);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  }

  return <Modal onClose={onClose}>
    <div style={{ maxWidth: 640 }}>
      <h3 style={{ marginTop: 0 }}>Please review before submitting</h3>
      <p className="text-sm text-gray" style={{ marginTop: 0 }}>Our assistant checked your documents. You can still submit, but these points may cause the Query to be returned.</p>
      <ol style={{ paddingInlineStart: 20 }}>
        {findings.map((item, index) => <li key={index} style={{ marginBottom: 12 }}>
          <div>{item.message}</div>
          {item.draft && <div style={{ marginTop: 6 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(open === index ? null : index)}>
              {open === index ? 'Hide email draft' : 'Draft an email to my supplier'}
            </button>
            {open === index && <div className="card" style={{ marginTop: 8, padding: 12 }}>
              <div className="text-sm"><strong>Subject:</strong> {item.draft.subject}</div>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.85rem', margin: '8px 0' }}>{item.draft.body}</pre>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => copy(index, item.draft)}>{copied === index ? 'Copied' : 'Copy email'}</button>
              <p className="text-sm text-gray" style={{ marginBottom: 0 }}>Replace any [placeholder] text, then send it from your own email.</p>
            </div>}
          </div>}
        </li>)}
      </ol>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Go back and update documents</button>
        <button type="button" className="btn btn-primary" onClick={onSubmitAnyway} disabled={busy}>{busy ? 'Submitting…' : 'Submit anyway'}</button>
      </div>
      <p className="text-sm text-gray" style={{ marginBottom: 0 }}>If you submit anyway, SANHA's team will see these notes and decide whether to accept or return the Query.</p>
    </div>
  </Modal>;
}
