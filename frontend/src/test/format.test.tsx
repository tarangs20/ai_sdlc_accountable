import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { DealFormModal } from '../components/DealFormModal';
import {
  FUNNEL_STAGES,
  STAGE_COLORS,
  STAGE_DEFAULT_PROBABILITY,
  formatCurrency,
  formatDate,
  isDealLate,
  localTodayIso,
} from '../format';

const sampleOrg = {
  id: 1,
  name: 'Northstar Freight',
  website: null,
  industry: null,
  notes: null,
  created_at: '',
  updated_at: '',
};

describe('format helpers', () => {
  it('formats USD currency without decimals', () => {
    expect(formatCurrency(42000)).toBe('$42,000');
  });

  it('defines the 5-stage funnel without Lost and darkened Won color', () => {
    expect(FUNNEL_STAGES).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won']);
    expect(FUNNEL_STAGES).not.toContain('Lost');
    expect(STAGE_COLORS.Won).toBe('#047A5B');
  });

  it('detects late open deals but not won/lost deals', () => {
    expect(isDealLate({ stage: 'Proposal', close_date: '2020-01-01' })).toBe(true);
    expect(isDealLate({ stage: 'Won', close_date: '2020-01-01' })).toBe(false);
    expect(isDealLate({ stage: 'Lost', close_date: '2020-01-01' })).toBe(false);
    expect(isDealLate({ stage: 'New', close_date: null })).toBe(false);
  });

  it('formats YYYY-MM-DD in local calendar without UTC shift and computes localTodayIso', () => {
    expect(formatDate('2026-12-23')).toBe('Dec 23, 2026');
    expect(formatDate(null)).toBe('—');
    expect(localTodayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('DealFormModal', () => {
  it('defaults probability from defaultStage and updates when stage changes', () => {
    render(
      <DealFormModal
        defaultStage="Proposal"
        organizations={[sampleOrg]}
        contacts={[]}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    const stageSelect = screen.getByLabelText(/Stage/i) as HTMLSelectElement;
    const probInput = screen.getByLabelText(/Probability/i) as HTMLInputElement;
    expect(probInput.value).toBe(String(STAGE_DEFAULT_PROBABILITY.Proposal));

    fireEvent.change(stageSelect, { target: { value: 'Negotiation' } });
    expect(probInput.value).toBe(String(STAGE_DEFAULT_PROBABILITY.Negotiation));
  });

  it('preserves manually edited probability while stage stays unchanged and auto-sets close date on Won/Lost', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <DealFormModal
        initial={{
          id: 10,
          name: 'Pilot',
          organization_id: 1,
          main_contact_id: null,
          stage: 'Proposal',
          value: 20000,
          probability: 50,
          close_date: '2026-01-15',
          position: 0,
          created_at: '',
          updated_at: '',
        }}
        organizations={[sampleOrg]}
        contacts={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    const probInput = screen.getByLabelText(/Probability/i) as HTMLInputElement;
    fireEvent.change(probInput, { target: { value: '62' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].probability).toBe(62);

    // Switching to Won auto-sets close date to local today
    const stageSelect = screen.getByLabelText(/Stage/i) as HTMLSelectElement;
    const closeInput = screen.getByLabelText(/Close date/i) as HTMLInputElement;
    fireEvent.change(stageSelect, { target: { value: 'Won' } });
    expect(probInput.value).toBe('100');
    expect(closeInput.value).toBe(localTodayIso());
  });
});

describe('ConfirmDeleteModal', () => {
  it('displays cascade impact message and invokes confirm', () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDeleteModal
        title="Delete Northstar Freight"
        message="Deleting this organization will also delete 2 contact(s)."
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText(/delete 2 contact/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
