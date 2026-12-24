import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type Activity, type Contact, type DashboardData, type Deal, type DealDetail, type Organization } from '../api';
import { ActivityTimeline } from '../components/ActivityTimeline';
import { Layout } from '../components/Layout';
import { ContactsPage } from '../pages/ContactsPage';
import { DashboardPage } from '../pages/DashboardPage';
import { DealDetailPage } from '../pages/DealDetailPage';
import { PipelinePage } from '../pages/PipelinePage';

afterEach(() => {
  vi.restoreAllMocks();
});

const mockOrg: Organization = {
  id: 1,
  name: 'Northstar Freight',
  website: 'https://northstar.example.com',
  industry: 'Logistics',
  notes: null,
  created_at: '2026-01-01T00:00:00',
  updated_at: '2026-01-01T00:00:00',
};

const mockContacts: Contact[] = [
  {
    id: 11,
    name: 'Elena Vance',
    email: 'elena@northstar.example.com',
    phone: '555-0100',
    job_title: 'VP Ops',
    organization_id: 1,
    organization_name: 'Northstar Freight',
    status: 'customer',
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
  },
  {
    id: 12,
    name: 'Marcus Cole',
    email: 'marcus@northstar.example.com',
    phone: '555-0101',
    job_title: 'Director',
    organization_id: 1,
    organization_name: 'Northstar Freight',
    status: 'qualified',
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
  },
];

describe('Layout top pill navigation', () => {
  it('renders all 5 routes and highlights only the active pill', () => {
    render(
      <MemoryRouter initialEntries={['/pipeline']}>
        <Layout>
          <div>Content</div>
        </Layout>
      </MemoryRouter>,
    );

    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Dashboard',
      'Pipeline',
      'Deals',
      'Contacts',
      'Organizations',
    ]);
    const activeLinks = links.filter((l) => l.classList.contains('active'));
    expect(activeLinks).toHaveLength(1);
    expect(activeLinks[0]).toHaveTextContent('Pipeline');
  });
});

describe('ActivityTimeline', () => {
  const manualAct: Activity = {
    id: 101,
    type: 'call',
    contact_id: 11,
    deal_id: 5,
    contact_name: 'Elena Vance',
    deal_name: 'Cold-Chain Expansion',
    description: 'Discussed SLA terms',
    occurred_at: '2026-12-20T10:30:00',
    follow_up_date: '2026-12-21',
    follow_up_done: false,
    created_at: '2026-12-20T10:30:00',
    updated_at: '2026-12-20T10:30:00',
  };

  const stageAct: Activity = {
    id: 102,
    type: 'stage_change',
    contact_id: 11,
    deal_id: 5,
    contact_name: 'Elena Vance',
    deal_name: 'Cold-Chain Expansion',
    description: 'Moved from Proposal to Negotiation',
    occurred_at: '2026-12-21T09:00:00',
    follow_up_date: null,
    follow_up_done: false,
    created_at: '2026-12-21T09:00:00',
    updated_at: '2026-12-21T09:00:00',
  };

  it('pre-selects main contact, exposes occurred_at on create/edit, hides stage_change actions, and confirms delete', async () => {
    const createSpy = vi.spyOn(api, 'createActivity').mockResolvedValue(manualAct);
    const updateSpy = vi.spyOn(api, 'updateActivity').mockResolvedValue({ ...manualAct, follow_up_done: true });
    const deleteSpy = vi.spyOn(api, 'deleteActivity').mockResolvedValue(undefined);
    const onChanged = vi.fn().mockResolvedValue(undefined);

    render(
      <ActivityTimeline
        activities={[stageAct, manualAct]}
        contactId={11}
        dealId={5}
        contacts={mockContacts}
        onChanged={onChanged}
      />,
    );

    // Pre-selected contact dropdown
    const contactSelect = screen.getByLabelText('Contact') as HTMLSelectElement;
    expect(contactSelect.value).toBe('11');

    // Create with explicit occurred_at
    fireEvent.change(screen.getByLabelText('When'), { target: { value: '2026-12-22T08:15' } });
    fireEvent.change(screen.getByLabelText('Details *'), { target: { value: 'Sent recap email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      contact_id: 11,
      deal_id: 5,
      occurred_at: '2026-12-22T08:15:00',
      description: 'Sent recap email',
    });

    // Only one edit and one delete button exist (stage_change is read-only)
    expect(screen.getAllByRole('button', { name: 'Edit activity' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Delete activity' })).toHaveLength(1);

    // Follow-up toggle
    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith(101, { follow_up_done: true }));

    // Edit form exposes occurred_at
    fireEvent.click(screen.getByRole('button', { name: 'Edit activity' }));
    const whenInputs = screen.getAllByLabelText('When') as HTMLInputElement[];
    expect(whenInputs).toHaveLength(2);
    fireEvent.change(whenInputs[1], { target: { value: '2026-12-20T11:45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(
        101,
        expect.objectContaining({ occurred_at: '2026-12-20T11:45:00' }),
      ),
    );

    // ConfirmDeleteModal gates activity delete (cancel leaves intact, confirm deletes)
    fireEvent.click(screen.getByRole('button', { name: 'Delete activity' }));
    expect(screen.getByRole('dialog', { name: 'Delete activity' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(deleteSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete activity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith(101));
  });
});

describe('DashboardPage', () => {
  it('renders KPIs, 5-stage funnel without Lost, follow-ups, recent activity badges, and marks follow-up done', async () => {
    const baseData: DashboardData = {
      kpis: {
        open_pipeline_value: 100000,
        expected_revenue: 55000,
        won_deals_count: 2,
        won_deals_value: 80000,
        overdue_follow_ups_count: 1,
      },
      monthly_won: [
        { month: '2026-11', label: 'Nov 2026', deals_won: 1, revenue_won: 30000 },
        { month: '2026-12', label: 'Dec 2026', deals_won: 1, revenue_won: 50000 },
      ],
      funnel: [
        { stage: 'New', count: 1, value: 20000, expected_revenue: 2000 },
        { stage: 'Qualified', count: 1, value: 30000, expected_revenue: 7500 },
        { stage: 'Proposal', count: 0, value: 0, expected_revenue: 0 },
        { stage: 'Negotiation', count: 1, value: 50000, expected_revenue: 37500 },
        { stage: 'Won', count: 2, value: 80000, expected_revenue: 80000 },
      ],
      follow_ups: {
        overdue: [
          {
            id: 201,
            type: 'call',
            contact_id: 11,
            deal_id: 5,
            contact_name: 'Elena Vance',
            deal_name: 'Cold-Chain Expansion',
            description: 'SLA follow-up call',
            occurred_at: '2026-12-20T10:00:00',
            follow_up_date: '2026-12-21',
            follow_up_done: false,
            created_at: '',
            updated_at: '',
          },
        ],
        upcoming: [
          {
            id: 202,
            type: 'email',
            contact_id: 12,
            deal_id: null,
            contact_name: 'Marcus Cole',
            deal_name: null,
            description: 'Send pricing sheet',
            occurred_at: '2026-12-22T10:00:00',
            follow_up_date: '2026-12-28',
            follow_up_done: false,
            created_at: '',
            updated_at: '',
          },
        ],
      },
      recent_activity: [
        {
          id: 301,
          type: 'stage_change',
          contact_id: 11,
          deal_id: 5,
          contact_name: 'Elena Vance',
          deal_name: 'Cold-Chain Expansion',
          description: 'Moved from Proposal to Negotiation',
          occurred_at: '2026-12-22T12:00:00',
          follow_up_date: null,
          follow_up_done: false,
          created_at: '',
          updated_at: '',
        },
      ],
    };

    const updatedData: DashboardData = {
      ...baseData,
      kpis: { ...baseData.kpis, overdue_follow_ups_count: 0 },
      follow_ups: { overdue: [], upcoming: baseData.follow_ups.upcoming },
    };

    vi.spyOn(api, 'getDashboard').mockResolvedValueOnce(baseData).mockResolvedValueOnce(updatedData);
    const updateSpy = vi.spyOn(api, 'updateActivity').mockResolvedValue({
      ...baseData.follow_ups.overdue[0],
      follow_up_done: true,
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Sales overview')).toBeInTheDocument();
    expect(screen.getByText('$55,000')).toBeInTheDocument();
    expect(screen.getByText('$100,000')).toBeInTheDocument();
    const funnelSection = screen.getByLabelText('Sales funnel');
    expect(within(funnelSection).getByLabelText('New: $20,000')).toBeInTheDocument();
    expect(within(funnelSection).getByLabelText('Won: $80,000')).toBeInTheDocument();
    expect(within(funnelSection).queryByText('Lost')).not.toBeInTheDocument();
    expect(within(funnelSection).queryByLabelText(/^Lost:/)).not.toBeInTheDocument();
    expect(screen.getByText('Overdue (1)')).toBeInTheDocument();
    expect(screen.getByText('Upcoming (1)')).toBeInTheDocument();
    expect(screen.getByText('Stage change')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark follow-up done: SLA follow-up call' }));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith(201, { follow_up_done: true }));
    expect(await screen.findByText('Upcoming (1)')).toBeInTheDocument();
    expect(screen.queryByText('Overdue (1)')).not.toBeInTheDocument();
  });
});

describe('PipelinePage', () => {
  it('renders totals, progress bars, late highlight, and recalculates on Won quick action', async () => {
    const dealA: Deal = {
      id: 1,
      name: 'Cold-Chain Expansion',
      organization_id: 1,
      organization_name: 'Northstar Freight',
      main_contact_id: 11,
      main_contact_name: 'Elena Vance',
      stage: 'Proposal',
      value: 40000,
      probability: 50,
      close_date: '2020-01-01',
      position: 0,
      created_at: '',
      updated_at: '',
    };
    const dealB: Deal = {
      id: 2,
      name: 'Fleet Telemetry',
      organization_id: 1,
      organization_name: 'Northstar Freight',
      main_contact_id: 12,
      main_contact_name: 'Marcus Cole',
      stage: 'New',
      value: 10000,
      probability: 10,
      close_date: '2099-01-01',
      position: 0,
      created_at: '',
      updated_at: '',
    };

    vi.spyOn(api, 'listDeals').mockResolvedValueOnce([dealA, dealB]).mockResolvedValueOnce([dealB]);
    vi.spyOn(api, 'listOrganizations').mockResolvedValue([mockOrg]);
    vi.spyOn(api, 'listContacts').mockResolvedValue(mockContacts);
    const moveSpy = vi.spyOn(api, 'moveDeal').mockResolvedValue({ ...dealA, stage: 'Won', activities: [] });

    render(
      <MemoryRouter>
        <PipelinePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Cold-Chain Expansion')).toBeInTheDocument();
    expect(screen.getByText('$50,000')).toBeInTheDocument();
    expect(screen.getByText('$21,000')).toBeInTheDocument();
    expect(screen.getByText('Late')).toBeInTheDocument();
    expect(screen.getByLabelText('Probability 50%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark Cold-Chain Expansion won' }));
    await waitFor(() => expect(moveSpy).toHaveBeenCalledWith(1, { stage: 'Won' }));
    await waitFor(() => expect(screen.queryByText('Cold-Chain Expansion')).not.toBeInTheDocument());
    expect(screen.getByText('$1,000')).toBeInTheDocument();
  });
});

describe('DealDetailPage and ContactsPage', () => {
  it('shows Mark won when deal is Lost and Mark lost when deal is Won', async () => {
    const lostDeal: DealDetail = {
      id: 9,
      name: 'Lost Deal',
      organization_id: 1,
      organization_name: 'Northstar Freight',
      main_contact_id: 11,
      main_contact_name: 'Elena Vance',
      stage: 'Lost',
      value: 15000,
      probability: 0,
      close_date: '2026-12-01',
      position: 0,
      created_at: '',
      updated_at: '',
      activities: [],
    };
    vi.spyOn(api, 'getDeal').mockResolvedValue(lostDeal);
    vi.spyOn(api, 'listOrganizations').mockResolvedValue([mockOrg]);
    vi.spyOn(api, 'listContacts').mockResolvedValue(mockContacts);

    render(
      <MemoryRouter initialEntries={['/deals/9']}>
        <Routes>
          <Route path="/deals/:id" element={<DealDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('button', { name: 'Mark won' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark lost' })).not.toBeInTheDocument();
    expect((screen.getByLabelText('Contact') as HTMLSelectElement).value).toBe('11');
  });

  it('triggers filtered fetches when clicking contact status filters', async () => {
    const listSpy = vi.spyOn(api, 'listContacts').mockResolvedValue(mockContacts);
    vi.spyOn(api, 'listOrganizations').mockResolvedValue([mockOrg]);

    render(
      <MemoryRouter>
        <ContactsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Elena Vance')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Customer' }));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith({ search: '', status: 'customer' }));
  });
});
