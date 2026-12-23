import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Circle,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Trash2,
} from 'lucide-react';
import { api, type Activity, type Contact } from '../api';
import { formatDate, formatDateTime } from '../format';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface ActivityTimelineProps {
  activities: Activity[];
  contactId?: number | null;
  dealId?: number | null;
  contacts?: Contact[];
  onChanged: () => Promise<void> | void;
}

function ActivityIcon({ type }: { type: Activity['type'] }) {
  if (type === 'call') return <Phone size={15} />;
  if (type === 'email') return <Mail size={15} />;
  if (type === 'stage_change') return <ArrowRightLeft size={15} />;
  return <MessageSquare size={15} />;
}

export const ACTIVITY_TYPE_LABELS: Record<Activity['type'], string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  stage_change: 'Stage change',
};

function toDateTimeLocalValue(iso?: string | null): string {
  const dt = iso ? new Date(iso) : new Date();
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function normalizeOccurredAt(localValue: string): string | undefined {
  if (!localValue) return undefined;
  return localValue.length === 16 ? `${localValue}:00` : localValue;
}

export function ActivityTimeline({
  activities,
  contactId = null,
  dealId = null,
  contacts,
  onChanged,
}: ActivityTimelineProps) {
  const [type, setType] = useState<'note' | 'call' | 'email'>('note');
  const [selectedContactId, setSelectedContactId] = useState<string>(
    contactId != null ? String(contactId) : '',
  );
  const [occurredAt, setOccurredAt] = useState<string>(() => toDateTimeLocalValue());
  const [description, setDescription] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editType, setEditType] = useState<'note' | 'call' | 'email'>('note');
  const [editOccurredAt, setEditOccurredAt] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editFollowUpDate, setEditFollowUpDate] = useState('');

  const [pendingDelete, setPendingDelete] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setSelectedContactId(contactId != null ? String(contactId) : '');
  }, [contactId]);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!description.trim()) {
      setError('Description is required.');
      return;
    }
    const targetContactId = contacts
      ? selectedContactId
        ? Number(selectedContactId)
        : null
      : contactId;

    setError(null);
    setSubmitting(true);
    try {
      await api.createActivity({
        type,
        contact_id: targetContactId,
        deal_id: dealId,
        description: description.trim(),
        occurred_at: normalizeOccurredAt(occurredAt),
        follow_up_date: followUpDate || null,
      });
      setDescription('');
      setFollowUpDate('');
      setOccurredAt(toDateTimeLocalValue());
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log activity.');
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(act: Activity) {
    if (act.type === 'stage_change') return;
    setEditingId(act.id);
    setEditType(act.type);
    setEditOccurredAt(toDateTimeLocalValue(act.occurred_at));
    setEditDescription(act.description);
    setEditFollowUpDate(act.follow_up_date ?? '');
  }

  async function handleSaveEdit(id: number) {
    if (!editDescription.trim()) return;
    await api.updateActivity(id, {
      type: editType,
      description: editDescription.trim(),
      occurred_at: normalizeOccurredAt(editOccurredAt),
      follow_up_date: editFollowUpDate || null,
    });
    setEditingId(null);
    await onChanged();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api.deleteActivity(pendingDelete.id);
      setPendingDelete(null);
      await onChanged();
    } finally {
      setDeleting(false);
    }
  }

  async function handleToggleDone(act: Activity) {
    await api.updateActivity(act.id, { follow_up_done: !act.follow_up_done });
    await onChanged();
  }

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <form onSubmit={handleAdd} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="panel-title">Log activity</h3>
        {error && <div className="error-banner">{error}</div>}
        <div className="form-grid">
          <label className="field">
            <span className="field-label">Type</span>
            <select
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value as 'note' | 'call' | 'email')}
            >
              <option value="note">Note</option>
              <option value="call">Call</option>
              <option value="email">Email</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">When</span>
            <input
              className="input mono"
              type="datetime-local"
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
            />
          </label>
          {contacts && (
            <label className="field">
              <span className="field-label">Contact</span>
              <select
                className="select"
                value={selectedContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
              >
                <option value="">None</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={`field${contacts ? '' : ' form-full'}`}>
            <span className="field-label">Follow-up date</span>
            <input
              className="input mono"
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
          </label>
          <label className="field form-full">
            <span className="field-label">Details *</span>
            <textarea
              className="textarea"
              placeholder="Write a note, call summary, or email recap"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Logging...' : 'Log activity'}
          </button>
        </div>
      </form>

      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Timeline</h3>
          <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>{activities.length} entries</span>
        </div>
        {activities.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No activity recorded yet.</p>
        ) : (
          <div className="timeline-list">
            {activities.map((act) => {
              const isOverdue =
                Boolean(act.follow_up_date) &&
                !act.follow_up_done &&
                (act.follow_up_date as string) < todayIso;

              if (editingId === act.id) {
                return (
                  <div key={act.id} className="timeline-item">
                    <div className="form-grid">
                      <label className="field">
                        <span className="field-label">Type</span>
                        <select
                          className="select"
                          value={editType}
                          onChange={(e) => setEditType(e.target.value as 'note' | 'call' | 'email')}
                        >
                          <option value="note">Note</option>
                          <option value="call">Call</option>
                          <option value="email">Email</option>
                        </select>
                      </label>
                      <label className="field">
                        <span className="field-label">When</span>
                        <input
                          className="input mono"
                          type="datetime-local"
                          value={editOccurredAt}
                          onChange={(e) => setEditOccurredAt(e.target.value)}
                        />
                      </label>
                      <label className="field form-full">
                        <span className="field-label">Follow-up date</span>
                        <input
                          className="input mono"
                          type="date"
                          value={editFollowUpDate}
                          onChange={(e) => setEditFollowUpDate(e.target.value)}
                        />
                      </label>
                      <label className="field form-full">
                        <span className="field-label">Details</span>
                        <textarea
                          className="textarea"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="modal-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void handleSaveEdit(act.id)}
                      >
                        Save changes
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div key={act.id} className="timeline-item">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className={`badge ${act.type === 'stage_change' ? 'badge-cerulean' : 'badge-neutral'}`}>
                        <ActivityIcon type={act.type} />
                        {ACTIVITY_TYPE_LABELS[act.type]}
                      </span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
                        {formatDateTime(act.occurred_at)}
                      </span>
                    </div>
                    {act.type !== 'stage_change' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => startEdit(act)}
                          aria-label="Edit activity"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setPendingDelete(act)}
                          aria-label="Delete activity"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  <p style={{ margin: 0, color: 'var(--ink)' }}>{act.description}</p>

                  {act.follow_up_date && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, gap: 8, flexWrap: 'wrap' }}>
                      <span className={`badge ${act.follow_up_done ? 'badge-sea' : isOverdue ? 'badge-raspberry' : 'badge-marigold'}`}>
                        Follow-up: <span className="mono">{formatDate(act.follow_up_date)}</span>
                        {act.follow_up_done ? ' (Done)' : isOverdue ? ' (Overdue)' : ''}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handleToggleDone(act)}
                      >
                        {act.follow_up_done ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                        {act.follow_up_done ? 'Mark open' : 'Mark done'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {pendingDelete && (
        <ConfirmDeleteModal
          title="Delete activity"
          message={`Delete this ${ACTIVITY_TYPE_LABELS[pendingDelete.type].toLowerCase()} ("${pendingDelete.description}")? This cannot be undone.`}
          busy={deleting}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  );
}
