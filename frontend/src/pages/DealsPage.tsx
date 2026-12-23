import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import { AlertCircle, ArrowUpDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, type Contact, type Deal, type Organization } from '../api';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { DealFormModal } from '../components/DealFormModal';
import { formatCurrency, formatDate, isDealLate, STAGE_BADGE_CLASS } from '../format';

const columnHelper = createColumnHelper<Deal>();

export function DealsPage() {
  const [rows, setRows] = useState<Deal[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'close_date', desc: false }]);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Deal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    deal: Deal;
    impact: { activities: number };
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load(q = search) {
    const [dealData, orgData, contactData] = await Promise.all([
      api.listDeals({ search: q }),
      api.listOrganizations(),
      api.listContacts(),
    ]);
    setRows(dealData);
    setOrgs(orgData);
    setContacts(contactData);
  }

  useEffect(() => {
    void load(search);
  }, [search]);

  async function openDelete(deal: Deal) {
    const impact = await api.getDealDeleteImpact(deal.id);
    setDeleteTarget({ deal, impact });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDeal(deleteTarget.deal.id);
      setDeleteTarget(null);
      await load();
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor('name', {
        header: 'Deal',
        cell: (info) => {
          const late = isDealLate(info.row.original);
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Link to={`/deals/${info.row.original.id}`} className="row-link">
                {info.getValue()}
              </Link>
              {late && (
                <span className="badge badge-raspberry">
                  <AlertCircle size={12} />
                  Late
                </span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor((r) => r.organization_name ?? '', {
        id: 'organization_name',
        header: 'Organization',
        cell: (info) => (
          <Link to={`/organizations/${info.row.original.organization_id}`} className="row-link">
            {info.getValue()}
          </Link>
        ),
      }),
      columnHelper.accessor('stage', {
        header: 'Stage',
        cell: (info) => (
          <span className={`badge ${STAGE_BADGE_CLASS[info.getValue()]}`}>
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor('value', {
        header: 'Value',
        cell: (info) => <span className="mono">{formatCurrency(info.getValue())}</span>,
      }),
      columnHelper.accessor('probability', {
        header: 'Probability',
        cell: (info) => <span className="mono">{info.getValue()}%</span>,
      }),
      columnHelper.accessor((r) => r.close_date ?? undefined, {
        id: 'close_date',
        header: 'Close date',
        sortUndefined: 'last',
        cell: (info) => {
          const late = isDealLate(info.row.original);
          return (
            <span
              className="mono"
              style={{
                color: late ? 'var(--raspberry-text)' : 'var(--ink)',
                fontWeight: late ? 600 : 400,
              }}
            >
              {formatDate(info.row.original.close_date)}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: '',
        cell: (info) => (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditing(info.row.original)}
              aria-label={`Edit ${info.row.original.name}`}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void openDelete(info.row.original)}
              aria-label={`Delete ${info.row.original.name}`}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ),
      }),
    ],
    [],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Deals</h1>
          <p className="page-subtitle">All open, won, and lost sales opportunities</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} />
          Add deal
        </button>
      </header>

      <div className="panel">
        <div className="toolbar">
          <div className="search-wrap">
            <Search size={15} className="search-icon" />
            <input
              className="input search-input"
              placeholder="Search deals"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
            {rows.length} deals
          </span>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    return (
                      <th
                        key={header.id}
                        className={canSort ? 'sortable' : undefined}
                        onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {canSort && <ArrowUpDown size={13} />}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                    No deals match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <DealFormModal
          organizations={orgs}
          contacts={contacts}
          onClose={() => setShowAdd(false)}
          onSave={async (data) => {
            await api.createDeal(data);
            setShowAdd(false);
            await load();
          }}
        />
      )}

      {editing && (
        <DealFormModal
          initial={editing}
          organizations={orgs}
          contacts={contacts}
          onClose={() => setEditing(null)}
          onSave={async (data) => {
            await api.updateDeal(editing.id, data);
            setEditing(null);
            await load();
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title={`Delete ${deleteTarget.deal.name}`}
          message={`Deleting this deal will also delete ${deleteTarget.impact.activities} linked activity record(s).`}
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  );
}
