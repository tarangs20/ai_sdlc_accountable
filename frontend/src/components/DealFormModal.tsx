import { useState, type FormEvent } from 'react';
import type { Contact, Deal, Organization } from '../api';
import {
  ALL_STAGES,
  STAGE_DEFAULT_PROBABILITY,
  localTodayIso,
  type DealStage,
} from '../format';
import { Modal } from './Modal';

interface DealFormModalProps {
  initial?: Deal | null;
  organizations: Organization[];
  contacts: Contact[];
  defaultStage?: DealStage;
  defaultOrgId?: number | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    organization_id: number;
    main_contact_id: number | null;
    stage: DealStage;
    value: number;
    probability: number;
    close_date: string | null;
  }) => Promise<void>;
}

export function DealFormModal({
  initial,
  organizations,
  contacts,
  defaultStage = 'New',
  defaultOrgId = null,
  onClose,
  onSave,
}: DealFormModalProps) {
  const initialStage = initial?.stage ?? defaultStage;
  const [name, setName] = useState(initial?.name ?? '');
  const [organizationId, setOrganizationId] = useState<string>(
    initial?.organization_id != null
      ? String(initial.organization_id)
      : defaultOrgId != null
        ? String(defaultOrgId)
        : organizations[0]
          ? String(organizations[0].id)
          : '',
  );
  const [mainContactId, setMainContactId] = useState<string>(
    initial?.main_contact_id != null ? String(initial.main_contact_id) : '',
  );
  const [stage, setStage] = useState<DealStage>(initialStage);
  const [value, setValue] = useState<string>(initial ? String(initial.value) : '');
  const [probability, setProbability] = useState<string>(
    initial ? String(initial.probability) : String(STAGE_DEFAULT_PROBABILITY[initialStage]),
  );
  const [closeDate, setCloseDate] = useState<string>(initial?.close_date ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredContacts = organizationId
    ? contacts.filter((c) => c.organization_id === Number(organizationId) || c.organization_id === null)
    : contacts;

  function handleStageChange(nextStage: DealStage) {
    setStage(nextStage);
    setProbability(String(STAGE_DEFAULT_PROBABILITY[nextStage]));
    if ((nextStage === 'Won' || nextStage === 'Lost') && (!initial || initial.stage !== nextStage)) {
      setCloseDate(localTodayIso());
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Deal name is required.');
      return;
    }
    if (!organizationId) {
      setError('Organization is required.');
      return;
    }
    const numValue = Number(value);
    const numProb = Number(probability);
    if (Number.isNaN(numValue) || numValue < 0) {
      setError('Value must be zero or greater.');
      return;
    }
    if (Number.isNaN(numProb) || numProb < 0 || numProb > 100) {
      setError('Probability must be between 0 and 100.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        organization_id: Number(organizationId),
        main_contact_id: mainContactId ? Number(mainContactId) : null,
        stage,
        value: numValue,
        probability: Math.round(numProb),
        close_date: closeDate || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save deal.');
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit deal' : 'Add deal'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="form-grid">
        {error && <div className="error-banner form-full">{error}</div>}
        <label className="field form-full">
          <span className="field-label">Deal name *</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label className="field">
          <span className="field-label">Organization *</span>
          <select
            className="select"
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setMainContactId('');
            }}
            required
          >
            <option value="">Select organization</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Main contact</span>
          <select
            className="select"
            value={mainContactId}
            onChange={(e) => setMainContactId(e.target.value)}
          >
            <option value="">None</option>
            {filteredContacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Stage *</span>
          <select
            className="select"
            value={stage}
            onChange={(e) => handleStageChange(e.target.value as DealStage)}
          >
            {ALL_STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Value (USD) *</span>
          <input
            className="input mono"
            type="number"
            min="0"
            step="1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span className="field-label">Probability (%) *</span>
          <input
            className="input mono"
            type="number"
            min="0"
            max="100"
            step="1"
            value={probability}
            onChange={(e) => setProbability(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span className="field-label">Close date</span>
          <input
            className="input mono"
            type="date"
            value={closeDate}
            onChange={(e) => setCloseDate(e.target.value)}
          />
        </label>
        <div className="modal-actions form-full">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : initial ? 'Save changes' : 'Add deal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
