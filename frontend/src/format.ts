export type ContactStatus = 'lead' | 'qualified' | 'customer';
export type DealStage = 'New' | 'Qualified' | 'Proposal' | 'Negotiation' | 'Won' | 'Lost';
export type OpenDealStage = 'New' | 'Qualified' | 'Proposal' | 'Negotiation';

export const OPEN_STAGES: OpenDealStage[] = ['New', 'Qualified', 'Proposal', 'Negotiation'];
export const FUNNEL_STAGES: DealStage[] = [
  'New',
  'Qualified',
  'Proposal',
  'Negotiation',
  'Won',
];
export const ALL_STAGES: DealStage[] = [
  'New',
  'Qualified',
  'Proposal',
  'Negotiation',
  'Won',
  'Lost',
];

export const STAGE_DEFAULT_PROBABILITY: Record<DealStage, number> = {
  New: 10,
  Qualified: 25,
  Proposal: 50,
  Negotiation: 75,
  Won: 100,
  Lost: 0,
};

export const STAGE_COLORS: Record<DealStage, string> = {
  New: '#06D6A0',
  Qualified: '#FFC145',
  Proposal: '#F78C6B',
  Negotiation: '#118AB2',
  Won: '#047A5B',
  Lost: '#EF476F',
};

export const STAGE_TEXT_COLORS: Record<DealStage, string> = {
  New: '#073B4C',
  Qualified: '#073B4C',
  Proposal: '#073B4C',
  Negotiation: '#FFFFFF',
  Won: '#FFFFFF',
  Lost: '#FFFFFF',
};

export const STAGE_BADGE_CLASS: Record<DealStage, string> = {
  New: 'badge-sea',
  Qualified: 'badge-marigold',
  Proposal: 'badge-coral',
  Negotiation: 'badge-cerulean',
  Won: 'badge-won',
  Lost: 'badge-raspberry',
};

export const CONTACT_STATUS_BADGE: Record<ContactStatus, string> = {
  lead: 'badge-marigold',
  qualified: 'badge-cerulean',
  customer: 'badge-sea',
};

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDealLate(deal: { stage: DealStage; close_date: string | null }): boolean {
  if (deal.stage === 'Won' || deal.stage === 'Lost') return false;
  if (!deal.close_date) return false;
  return deal.close_date < localTodayIso();
}

export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

export function formatDateTime(isoDateTime: string): string {
  const dt = new Date(isoDateTime);
  if (Number.isNaN(dt.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(dt);
}
