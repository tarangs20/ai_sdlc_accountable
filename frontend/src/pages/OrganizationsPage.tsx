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
import { ArrowUpDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, type Organization } from '../api';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { OrganizationFormModal } from '../components/OrganizationFormModal';

const columnHelper = createColumnHelper<Organization>();

export function OrganizationsPage() {
  const [rows, setRows] = useState<Organization[]>([]);
  const [search, setSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Organization | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    org: Organization;
    impact: { contacts: number; deals: number; activities: number };
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load(q = search) {
    const data = await api.listOrganizations({ search: q });
    setRows(data);
  }

  useEffect(() => {
    void load(search);
  }, [search]);

  async function openDelete(org: Organization) {
    const impact = await api.getOrganizationDeleteImpact(org.id);
    setDeleteTarget({ org, impact });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteOrganization(deleteTarget.org.id);
      setDeleteTarget(null);
      await load();
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor('name', {
        header: 'Name',
        cell: (info) => (
          <Link to={`/organizations/${info.row.original.id}`} className="row-link">
            {info.getValue()}
          </Link>
        ),
      }),
      columnHelper.accessor((r) => r.industry ?? '', {
        id: 'industry',
        header: 'Industry',
        cell: (info) => info.getValue() || '—',
      }),
      columnHelper.accessor((r) => r.website ?? '', {
        id: 'website',
        header: 'Website',
        cell: (info) =>
          info.getValue() ? (
            <a
              href={info.getValue()}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--cerulean)' }}
            >
              {info.getValue().replace(/^https?:\/\//, '')}
            </a>
          ) : (
            '—'
          ),
      }),
      columnHelper.accessor((r) => r.contact_count ?? 0, {
        id: 'contact_count',
        header: 'Contacts',
        cell: (info) => <span className="mono">{info.getValue()}</span>,
      }),
      columnHelper.accessor((r) => r.deal_count ?? 0, {
        id: 'deal_count',
        header: 'Deals',
        cell: (info) => <span className="mono">{info.getValue()}</span>,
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
          <h1 className="page-title">Organizations</h1>
          <p className="page-subtitle">Companies you do business with</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} />
          Add organization
        </button>
      </header>

      <div className="panel">
        <div className="toolbar">
          <div className="search-wrap">
            <Search size={15} className="search-icon" />
            <input
              className="input search-input"
              placeholder="Search organizations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
            {rows.length} organizations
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
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                    No organizations match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <OrganizationFormModal
          onClose={() => setShowAdd(false)}
          onSave={async (data) => {
            await api.createOrganization(data);
            setShowAdd(false);
            await load();
          }}
        />
      )}

      {editing && (
        <OrganizationFormModal
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={async (data) => {
            await api.updateOrganization(editing.id, data);
            setEditing(null);
            await load();
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title={`Delete ${deleteTarget.org.name}`}
          message={`Deleting this organization will also delete ${deleteTarget.impact.contacts} contact(s), ${deleteTarget.impact.deals} deal(s), and ${deleteTarget.impact.activities} activity record(s).`}
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  );
}
