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
import { api, type Contact, type Organization } from '../api';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { ContactFormModal } from '../components/ContactFormModal';
import { CONTACT_STATUS_BADGE, type ContactStatus } from '../format';

const columnHelper = createColumnHelper<Contact>();

export function ContactsPage() {
  const [rows, setRows] = useState<Contact[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContactStatus>('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    contact: Contact;
    impact: { deals_unlinked: number; activities: number };
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load(q = search, status = statusFilter) {
    const [contactData, orgData] = await Promise.all([
      api.listContacts({ search: q, status }),
      api.listOrganizations(),
    ]);
    setRows(contactData);
    setOrgs(orgData);
  }

  useEffect(() => {
    void load(search, statusFilter);
  }, [search, statusFilter]);

  async function openDelete(contact: Contact) {
    const impact = await api.getContactDeleteImpact(contact.id);
    setDeleteTarget({ contact, impact });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteContact(deleteTarget.contact.id);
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
          <Link to={`/contacts/${info.row.original.id}`} className="row-link">
            {info.getValue()}
          </Link>
        ),
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => (
          <span className={`badge ${CONTACT_STATUS_BADGE[info.getValue()]}`}>
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor((r) => r.organization_name ?? '', {
        id: 'organization_name',
        header: 'Organization',
        cell: (info) =>
          info.row.original.organization_id ? (
            <Link to={`/organizations/${info.row.original.organization_id}`} className="row-link">
              {info.getValue()}
            </Link>
          ) : (
            '—'
          ),
      }),
      columnHelper.accessor((r) => r.job_title ?? '', {
        id: 'job_title',
        header: 'Job title',
        cell: (info) => info.getValue() || '—',
      }),
      columnHelper.accessor((r) => r.email ?? '', {
        id: 'email',
        header: 'Email',
        cell: (info) => info.getValue() || '—',
      }),
      columnHelper.accessor((r) => r.phone ?? '', {
        id: 'phone',
        header: 'Phone',
        cell: (info) => <span className="mono">{info.getValue() || '—'}</span>,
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
          <h1 className="page-title">Contacts</h1>
          <p className="page-subtitle">Leads, qualified prospects, and customers</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} />
          Add contact
        </button>
      </header>

      <div className="panel">
        <div className="toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div className="search-wrap">
              <Search size={15} className="search-icon" />
              <input
                className="input search-input"
                placeholder="Search contacts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 6 }} role="group" aria-label="Filter by status">
              {(['all', 'lead', 'qualified', 'customer'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`btn btn-sm ${statusFilter === status ? 'btn-info' : 'btn-secondary'}`}
                  onClick={() => setStatusFilter(status)}
                >
                  {status === 'all' ? 'All' : status[0].toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <span className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
            {rows.length} contacts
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
                    No contacts match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <ContactFormModal
          organizations={orgs}
          onClose={() => setShowAdd(false)}
          onSave={async (data) => {
            await api.createContact(data);
            setShowAdd(false);
            await load();
          }}
        />
      )}

      {editing && (
        <ContactFormModal
          initial={editing}
          organizations={orgs}
          onClose={() => setEditing(null)}
          onSave={async (data) => {
            await api.updateContact(editing.id, data);
            setEditing(null);
            await load();
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title={`Delete ${deleteTarget.contact.name}`}
          message={`Deleting this contact will delete ${deleteTarget.impact.activities} activity record(s) and unlink them from ${deleteTarget.impact.deals_unlinked} deal(s).`}
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  );
}
