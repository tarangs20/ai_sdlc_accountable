import type { ContactStatus, DealStage } from './format';

export interface Organization {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  contact_count?: number;
  deal_count?: number;
}

export interface OrganizationDetail extends Organization {
  contacts: Contact[];
  deals: Deal[];
}

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  organization_name?: string | null;
  status: ContactStatus;
  created_at: string;
  updated_at: string;
}

export interface ContactDetail extends Contact {
  activities: Activity[];
  deals: Deal[];
}

export interface Deal {
  id: number;
  name: string;
  organization_id: number;
  organization_name?: string;
  main_contact_id: number | null;
  main_contact_name?: string | null;
  stage: DealStage;
  value: number;
  probability: number;
  close_date: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface DealDetail extends Deal {
  activities: Activity[];
}

export interface Activity {
  id: number;
  type: 'note' | 'call' | 'email' | 'stage_change';
  contact_id: number | null;
  deal_id: number | null;
  contact_name: string | null;
  deal_name: string | null;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  follow_up_done: boolean;
  created_at: string;
  updated_at: string;
}

export interface DashboardData {
  kpis: {
    open_pipeline_value: number;
    expected_revenue: number;
    won_deals_count: number;
    won_deals_value: number;
    overdue_follow_ups_count: number;
  };
  monthly_won: Array<{
    month: string;
    label: string;
    deals_won: number;
    revenue_won: number;
  }>;
  funnel: Array<{
    stage: DealStage;
    count: number;
    value: number;
    expected_revenue: number;
  }>;
  follow_ups: {
    overdue: Activity[];
    upcoming: Activity[];
  };
  recent_activity: Activity[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        message = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // ignore non-JSON errors
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

function buildQuery(params: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, v);
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const api = {
  getDashboard: () => request<DashboardData>('/api/dashboard'),

  // Organizations
  listOrganizations: (params: { search?: string; sort?: string; dir?: string } = {}) =>
    request<Organization[]>(`/api/organizations${buildQuery(params)}`),
  getOrganization: (id: number) => request<OrganizationDetail>(`/api/organizations/${id}`),
  createOrganization: (data: {
    name: string;
    website?: string | null;
    industry?: string | null;
    notes?: string | null;
  }) => request<OrganizationDetail>('/api/organizations', { method: 'POST', body: JSON.stringify(data) }),
  updateOrganization: (
    id: number,
    data: { name?: string; website?: string | null; industry?: string | null; notes?: string | null },
  ) => request<OrganizationDetail>(`/api/organizations/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getOrganizationDeleteImpact: (id: number) =>
    request<{ contacts: number; deals: number; activities: number }>(
      `/api/organizations/${id}/delete-impact`,
    ),
  deleteOrganization: (id: number) =>
    request<void>(`/api/organizations/${id}`, { method: 'DELETE' }),

  // Contacts
  listContacts: (params: { search?: string; status?: string; sort?: string; dir?: string } = {}) =>
    request<Contact[]>(`/api/contacts${buildQuery(params)}`),
  getContact: (id: number) => request<ContactDetail>(`/api/contacts/${id}`),
  createContact: (data: {
    name: string;
    email?: string | null;
    phone?: string | null;
    job_title?: string | null;
    organization_id?: number | null;
    status: ContactStatus;
  }) => request<ContactDetail>('/api/contacts', { method: 'POST', body: JSON.stringify(data) }),
  updateContact: (
    id: number,
    data: {
      name?: string;
      email?: string | null;
      phone?: string | null;
      job_title?: string | null;
      organization_id?: number | null;
      status?: ContactStatus;
    },
  ) => request<ContactDetail>(`/api/contacts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getContactDeleteImpact: (id: number) =>
    request<{ deals_unlinked: number; activities: number }>(`/api/contacts/${id}/delete-impact`),
  deleteContact: (id: number) => request<void>(`/api/contacts/${id}`, { method: 'DELETE' }),

  // Deals
  listDeals: (params: { search?: string; stage?: string; sort?: string; dir?: string } = {}) =>
    request<Deal[]>(`/api/deals${buildQuery(params)}`),
  getDeal: (id: number) => request<DealDetail>(`/api/deals/${id}`),
  createDeal: (data: {
    name: string;
    organization_id: number;
    main_contact_id?: number | null;
    stage: DealStage;
    value: number;
    probability: number;
    close_date?: string | null;
  }) => request<DealDetail>('/api/deals', { method: 'POST', body: JSON.stringify(data) }),
  updateDeal: (
    id: number,
    data: {
      name?: string;
      organization_id?: number;
      main_contact_id?: number | null;
      stage?: DealStage;
      value?: number;
      probability?: number;
      close_date?: string | null;
    },
  ) => request<DealDetail>(`/api/deals/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  moveDeal: (id: number, data: { stage: DealStage; position?: number }) =>
    request<DealDetail>(`/api/deals/${id}/move`, { method: 'POST', body: JSON.stringify(data) }),
  getDealDeleteImpact: (id: number) =>
    request<{ activities: number }>(`/api/deals/${id}/delete-impact`),
  deleteDeal: (id: number) => request<void>(`/api/deals/${id}`, { method: 'DELETE' }),

  // Activities
  createActivity: (data: {
    type: 'note' | 'call' | 'email';
    contact_id?: number | null;
    deal_id?: number | null;
    description: string;
    occurred_at?: string;
    follow_up_date?: string | null;
    follow_up_done?: boolean;
  }) => request<Activity>('/api/activities', { method: 'POST', body: JSON.stringify(data) }),
  updateActivity: (
    id: number,
    data: {
      type?: 'note' | 'call' | 'email';
      description?: string;
      occurred_at?: string;
      follow_up_date?: string | null;
      follow_up_done?: boolean;
    },
  ) => request<Activity>(`/api/activities/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteActivity: (id: number) => request<void>(`/api/activities/${id}`, { method: 'DELETE' }),
};
