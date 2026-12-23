import { useState, type FormEvent } from 'react';
import type { Organization } from '../api';
import { Modal } from './Modal';

interface OrganizationFormModalProps {
  initial?: Organization | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    website: string | null;
    industry: string | null;
    notes: string | null;
  }) => Promise<void>;
}

export function OrganizationFormModal({ initial, onClose, onSave }: OrganizationFormModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [website, setWebsite] = useState(initial?.website ?? '');
  const [industry, setIndustry] = useState(initial?.industry ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Organization name is required.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        website: website.trim() || null,
        industry: industry.trim() || null,
        notes: notes.trim() || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save organization.');
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit organization' : 'Add organization'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="form-grid">
        {error && <div className="error-banner form-full">{error}</div>}
        <label className="field form-full">
          <span className="field-label">Name *</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label className="field">
          <span className="field-label">Industry</span>
          <input
            className="input"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">Website</span>
          <input
            className="input"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://"
          />
        </label>
        <label className="field form-full">
          <span className="field-label">Notes</span>
          <textarea
            className="textarea"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="modal-actions form-full">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : initial ? 'Save changes' : 'Add organization'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
