import { useState, type FormEvent } from 'react';
import type { Contact, Organization } from '../api';
import type { ContactStatus } from '../format';
import { Modal } from './Modal';

interface ContactFormModalProps {
  initial?: Contact | null;
  organizations: Organization[];
  defaultOrgId?: number | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    email: string | null;
    phone: string | null;
    job_title: string | null;
    organization_id: number | null;
    status: ContactStatus;
  }) => Promise<void>;
}

export function ContactFormModal({
  initial,
  organizations,
  defaultOrgId = null,
  onClose,
  onSave,
}: ContactFormModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [status, setStatus] = useState<ContactStatus>(initial?.status ?? 'lead');
  const [organizationId, setOrganizationId] = useState<string>(
    initial?.organization_id != null
      ? String(initial.organization_id)
      : defaultOrgId != null
        ? String(defaultOrgId)
        : '',
  );
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [jobTitle, setJobTitle] = useState(initial?.job_title ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Contact name is required.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        status,
        organization_id: organizationId ? Number(organizationId) : null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        job_title: jobTitle.trim() || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit contact' : 'Add contact'} onClose={onClose}>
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
          <span className="field-label">Status *</span>
          <select
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value as ContactStatus)}
          >
            <option value="lead">Lead</option>
            <option value="qualified">Qualified</option>
            <option value="customer">Customer</option>
          </select>
        </label>
        <label className="field">
          <span className="field-label">Organization</span>
          <select
            className="select"
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
          >
            <option value="">None</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Email</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">Phone</span>
          <input
            className="input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label className="field form-full">
          <span className="field-label">Job title</span>
          <input
            className="input"
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
          />
        </label>
        <div className="modal-actions form-full">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : initial ? 'Save changes' : 'Add contact'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
