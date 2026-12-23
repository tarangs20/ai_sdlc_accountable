import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { api, type ContactDetail, type Organization } from '../api';
import { ActivityTimeline } from '../components/ActivityTimeline';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { ContactFormModal } from '../components/ContactFormModal';
import { CONTACT_STATUS_BADGE, formatCurrency, STAGE_BADGE_CLASS } from '../format';

export function ContactDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const contactId = Number(id);
  const [contact, setContact] = useState<ContactDetail | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleteImpact, setDeleteImpact] = useState<{
    deals_unlinked: number;
    activities: number;
  } | null>(null);

  async function load() {
    try {
      const [c, o] = await Promise.all([
        api.getContact(contactId),
        api.listOrganizations(),
      ]);
      setContact(c);
      setOrgs(o);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Contact not found.');
    }
  }

  useEffect(() => {
    void load();
  }, [contactId]);

  if (error) return <div className="error-banner">{error}</div>;
  if (!contact) return <div className="panel">Loading contact...</div>;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Link to="/contacts" className="btn btn-ghost btn-sm">
          <ArrowLeft size={15} />
          Back to contacts
        </Link>
      </div>

      <header className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h1 className="page-title">{contact.name}</h1>
            <span className={`badge ${CONTACT_STATUS_BADGE[contact.status]}`}>{contact.status}</span>
          </div>
          <p className="page-subtitle">
            {contact.job_title || 'Contact'}
            {contact.organization_name ? ` at ${contact.organization_name}` : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
            <Pencil size={15} />
            Edit
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={async () => {
              const impact = await api.getContactDeleteImpact(contact.id);
              setDeleteImpact(impact);
            }}
          >
            <Trash2 size={15} />
            Delete
          </button>
        </div>
      </header>

      <div className="detail-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="panel-title">Contact details</h2>
            <div>
              <div className="field-label">Organization</div>
              <div style={{ marginTop: 4 }}>
                {contact.organization_id ? (
                  <Link to={`/organizations/${contact.organization_id}`} className="row-link">
                    {contact.organization_name}
                  </Link>
                ) : (
                  '—'
                )}
              </div>
            </div>
            <div>
              <div className="field-label">Email</div>
              <div style={{ marginTop: 4 }}>{contact.email || '—'}</div>
            </div>
            <div>
              <div className="field-label">Phone</div>
              <div className="mono" style={{ marginTop: 4 }}>
                {contact.phone || '—'}
              </div>
            </div>
            <div>
              <div className="field-label">Job title</div>
              <div style={{ marginTop: 4 }}>{contact.job_title || '—'}</div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Deals ({contact.deals.length})</h2>
            </div>
            {contact.deals.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No linked deals.</p>
            ) : (
              <div className="timeline-list">
                {contact.deals.map((d) => (
                  <div
                    key={d.id}
                    className="timeline-item"
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <div>
                      <Link to={`/deals/${d.id}`} className="row-link">
                        {d.name}
                      </Link>
                      <div className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                        {formatCurrency(d.value)}
                      </div>
                    </div>
                    <span className={`badge ${STAGE_BADGE_CLASS[d.stage]}`}>{d.stage}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <ActivityTimeline
          activities={contact.activities}
          contactId={contact.id}
          onChanged={load}
        />
      </div>

      {editing && (
        <ContactFormModal
          initial={contact}
          organizations={orgs}
          onClose={() => setEditing(false)}
          onSave={async (data) => {
            await api.updateContact(contact.id, data);
            setEditing(false);
            await load();
          }}
        />
      )}

      {deleteImpact && (
        <ConfirmDeleteModal
          title={`Delete ${contact.name}`}
          message={`Deleting this contact will delete ${deleteImpact.activities} activity record(s) and unlink them from ${deleteImpact.deals_unlinked} deal(s).`}
          onCancel={() => setDeleteImpact(null)}
          onConfirm={async () => {
            await api.deleteContact(contact.id);
            navigate('/contacts');
          }}
        />
      )}
    </div>
  );
}
