import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Check, Pencil, Trash2, XCircle } from 'lucide-react';
import { api, type Contact, type DealDetail, type Organization } from '../api';
import { ActivityTimeline } from '../components/ActivityTimeline';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { DealFormModal } from '../components/DealFormModal';
import { formatCurrency, formatDate, isDealLate, STAGE_BADGE_CLASS } from '../format';

export function DealDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dealId = Number(id);
  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleteImpact, setDeleteImpact] = useState<{ activities: number } | null>(null);

  async function load() {
    try {
      const [d, o, c] = await Promise.all([
        api.getDeal(dealId),
        api.listOrganizations(),
        api.listContacts(),
      ]);
      setDeal(d);
      setOrgs(o);
      setContacts(c);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deal not found.');
    }
  }

  useEffect(() => {
    void load();
  }, [dealId]);

  if (error) return <div className="error-banner">{error}</div>;
  if (!deal) return <div className="panel">Loading deal...</div>;

  const late = isDealLate(deal);

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Link to="/deals" className="btn btn-ghost btn-sm">
          <ArrowLeft size={15} />
          Back to deals
        </Link>
      </div>

      <header className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">{deal.name}</h1>
            <span className={`badge ${STAGE_BADGE_CLASS[deal.stage]}`}>{deal.stage}</span>
            {late && (
              <span className="badge badge-raspberry">
                <AlertCircle size={12} />
                Late
              </span>
            )}
          </div>
          <p className="page-subtitle">
            {deal.organization_name}
            {deal.main_contact_name ? ` — Main contact: ${deal.main_contact_name}` : ''}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {deal.stage !== 'Won' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await api.moveDeal(deal.id, { stage: 'Won' });
                await load();
              }}
            >
              <Check size={15} />
              Mark won
            </button>
          )}
          {deal.stage !== 'Lost' && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                await api.moveDeal(deal.id, { stage: 'Lost' });
                await load();
              }}
            >
              <XCircle size={15} />
              Mark lost
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
            <Pencil size={15} />
            Edit
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={async () => {
              const impact = await api.getDealDeleteImpact(deal.id);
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
          <h2 className="panel-title">Deal details</h2>
          <div>
            <div className="field-label">Value</div>
            <div className="mono" style={{ marginTop: 4, fontSize: 20, fontWeight: 600 }}>
              {formatCurrency(deal.value)}
            </div>
          </div>
          <div>
            <div className="field-label">Probability</div>
            <div className="mono" style={{ marginTop: 4 }}>
              {deal.probability}%
            </div>
          </div>
          <div>
            <div className="field-label">Expected revenue</div>
            <div className="mono" style={{ marginTop: 4 }}>
              {formatCurrency((deal.value * deal.probability) / 100)}
            </div>
          </div>
          <div>
            <div className="field-label">Close date</div>
            <div
              className="mono"
              style={{
                marginTop: 4,
                color: late ? 'var(--raspberry-text)' : 'var(--ink)',
                fontWeight: late ? 600 : 400,
              }}
            >
              {formatDate(deal.close_date)}
            </div>
          </div>
          <div>
            <div className="field-label">Organization</div>
            <div style={{ marginTop: 4 }}>
              <Link to={`/organizations/${deal.organization_id}`} className="row-link">
                {deal.organization_name}
              </Link>
            </div>
          </div>
          <div>
            <div className="field-label">Main contact</div>
            <div style={{ marginTop: 4 }}>
              {deal.main_contact_id ? (
                <Link to={`/contacts/${deal.main_contact_id}`} className="row-link">
                  {deal.main_contact_name}
                </Link>
              ) : (
                '—'
              )}
            </div>
          </div>
        </div>

        <ActivityTimeline
          activities={deal.activities}
          contactId={deal.main_contact_id}
          dealId={deal.id}
          contacts={contacts}
          onChanged={load}
        />
      </div>

      {editing && (
        <DealFormModal
          initial={deal}
          organizations={orgs}
          contacts={contacts}
          onClose={() => setEditing(false)}
          onSave={async (data) => {
            await api.updateDeal(deal.id, data);
            setEditing(false);
            await load();
          }}
        />
      )}

      {deleteImpact && (
        <ConfirmDeleteModal
          title={`Delete ${deal.name}`}
          message={`Deleting this deal will also delete ${deleteImpact.activities} linked activity record(s).`}
          onCancel={() => setDeleteImpact(null)}
          onConfirm={async () => {
            await api.deleteDeal(deal.id);
            navigate('/deals');
          }}
        />
      )}
    </div>
  );
}
