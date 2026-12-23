import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { api, type OrganizationDetail } from '../api';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { OrganizationFormModal } from '../components/OrganizationFormModal';
import { CONTACT_STATUS_BADGE, formatCurrency, formatDate, STAGE_BADGE_CLASS } from '../format';

export function OrganizationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const orgId = Number(id);
  const [org, setOrg] = useState<OrganizationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleteImpact, setDeleteImpact] = useState<{
    contacts: number;
    deals: number;
    activities: number;
  } | null>(null);

  async function load() {
    try {
      const data = await api.getOrganization(orgId);
      setOrg(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Organization not found.');
    }
  }

  useEffect(() => {
    void load();
  }, [orgId]);

  if (error) return <div className="error-banner">{error}</div>;
  if (!org) return <div className="panel">Loading organization...</div>;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Link to="/organizations" className="btn btn-ghost btn-sm">
          <ArrowLeft size={15} />
          Back to organizations
        </Link>
      </div>

      <header className="page-header">
        <div>
          <h1 className="page-title">{org.name}</h1>
          <p className="page-subtitle">{org.industry || 'No industry specified'}</p>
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
              const impact = await api.getOrganizationDeleteImpact(org.id);
              setDeleteImpact(impact);
            }}
          >
            <Trash2 size={15} />
            Delete
          </button>
        </div>
      </header>

      <div className="detail-grid">
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="panel-title">Details</h2>
          <div>
            <div className="field-label">Website</div>
            <div style={{ marginTop: 4 }}>
              {org.website ? (
                <a href={org.website} target="_blank" rel="noreferrer" style={{ color: 'var(--cerulean)' }}>
                  {org.website}
                </a>
              ) : (
                '—'
              )}
            </div>
          </div>
          <div>
            <div className="field-label">Industry</div>
            <div style={{ marginTop: 4 }}>{org.industry || '—'}</div>
          </div>
          <div>
            <div className="field-label">Notes</div>
            <div style={{ marginTop: 4, color: 'var(--ink-muted)' }}>{org.notes || '—'}</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Contacts ({org.contacts.length})</h2>
            </div>
            {org.contacts.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No contacts linked yet.</p>
            ) : (
              <div className="timeline-list">
                {org.contacts.map((c) => (
                  <div
                    key={c.id}
                    className="timeline-item"
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <div>
                      <Link to={`/contacts/${c.id}`} className="row-link">
                        {c.name}
                      </Link>
                      <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                        {c.job_title || c.email || '—'}
                      </div>
                    </div>
                    <span className={`badge ${CONTACT_STATUS_BADGE[c.status]}`}>{c.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Deals ({org.deals.length})</h2>
            </div>
            {org.deals.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No deals linked yet.</p>
            ) : (
              <div className="timeline-list">
                {org.deals.map((d) => (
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
                        {formatCurrency(d.value)} · {d.probability}% · Close {formatDate(d.close_date)}
                      </div>
                    </div>
                    <span className={`badge ${STAGE_BADGE_CLASS[d.stage]}`}>{d.stage}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {editing && (
        <OrganizationFormModal
          initial={org}
          onClose={() => setEditing(false)}
          onSave={async (data) => {
            await api.updateOrganization(org.id, data);
            setEditing(false);
            await load();
          }}
        />
      )}

      {deleteImpact && (
        <ConfirmDeleteModal
          title={`Delete ${org.name}`}
          message={`Deleting this organization will also delete ${deleteImpact.contacts} contact(s), ${deleteImpact.deals} deal(s), and ${deleteImpact.activities} activity record(s).`}
          onCancel={() => setDeleteImpact(null)}
          onConfirm={async () => {
            await api.deleteOrganization(org.id);
            navigate('/organizations');
          }}
        />
      )}
    </div>
  );
}
