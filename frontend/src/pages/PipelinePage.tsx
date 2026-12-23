import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertCircle, Plus } from 'lucide-react';
import { api, type Contact, type Deal, type Organization } from '../api';
import { DealFormModal } from '../components/DealFormModal';
import {
  OPEN_STAGES,
  STAGE_COLORS,
  STAGE_DEFAULT_PROBABILITY,
  STAGE_TEXT_COLORS,
  formatCurrency,
  formatDate,
  isDealLate,
  type DealStage,
  type OpenDealStage,
} from '../format';

const collisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) {
    // Prefer card-level hit over its wrapping lane so reordering resolves cleanly
    const cardHit = pointerCollisions.find((c) => String(c.id).startsWith('deal-'));
    if (cardHit) return [cardHit];
    return pointerCollisions;
  }
  return closestCorners(args);
};

function DealCardContent({
  deal,
  onMarkOutcome,
}: {
  deal: Deal;
  onMarkOutcome?: (deal: Deal, outcome: 'Won' | 'Lost') => void;
}) {
  const late = isDealLate(deal);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
        <Link
          to={`/deals/${deal.id}`}
          className="row-link"
          style={{ fontSize: 13.5, lineHeight: 1.3 }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {deal.name}
        </Link>
        {late && (
          <span className="badge badge-raspberry" style={{ flexShrink: 0 }}>
            <AlertCircle size={11} />
            Late
          </span>
        )}
      </div>
      <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>{deal.organization_name}</div>
      <div className="prob-track" aria-label={`Probability ${deal.probability}%`}>
        <div
          className="prob-fill"
          style={{
            width: `${Math.max(0, Math.min(100, deal.probability))}%`,
            backgroundColor: late ? 'var(--raspberry)' : STAGE_COLORS[deal.stage],
          }}
        />
      </div>
      <div className="card-foot">
        <span className="mono">
          <strong>{formatCurrency(deal.value)}</strong> · {deal.probability}%
        </span>
        {onMarkOutcome && (
          <div style={{ display: 'flex', gap: 4 }} onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="action-chip"
              onClick={() => onMarkOutcome(deal, 'Won')}
              aria-label={`Mark ${deal.name} won`}
            >
              Won
            </button>
            <button
              type="button"
              className="action-chip"
              onClick={() => onMarkOutcome(deal, 'Lost')}
              aria-label={`Mark ${deal.name} lost`}
            >
              Lost
            </button>
          </div>
        )}
      </div>
      <div
        className="mono"
        style={{
          fontSize: 11.5,
          color: late ? 'var(--raspberry-text)' : 'var(--ink-soft)',
          fontWeight: late ? 600 : 400,
        }}
      >
        {deal.close_date ? `Close ${formatDate(deal.close_date)}` : 'No close date'}
      </div>
    </>
  );
}

function SortableDealCard({
  deal,
  onMarkOutcome,
}: {
  deal: Deal;
  onMarkOutcome: (deal: Deal, outcome: 'Won' | 'Lost') => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `deal-${deal.id}`,
    data: { deal },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const late = isDealLate(deal);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`deal-card${late ? ' late' : ''}${isDragging ? ' dragging' : ''}`}
      data-testid={`deal-card-${deal.id}`}
    >
      <DealCardContent deal={deal} onMarkOutcome={onMarkOutcome} />
    </div>
  );
}

function PipelineColumn({
  stage,
  deals,
  onAddDeal,
  onMarkOutcome,
}: {
  stage: OpenDealStage;
  deals: Deal[];
  onAddDeal: (stage: OpenDealStage) => void;
  onMarkOutcome: (deal: Deal, outcome: 'Won' | 'Lost') => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col-${stage}` });

  const totalValue = deals.reduce((sum, d) => sum + d.value, 0);
  const expectedRevenue = deals.reduce((sum, d) => sum + (d.value * d.probability) / 100, 0);

  return (
    <section
      ref={setNodeRef}
      className={`lane${isOver ? ' drop-active' : ''}`}
      aria-label={`${stage} column`}
      data-testid={`pipeline-lane-${stage}`}
    >
      <div className="lane-head">
        <span
          className="stage-pill"
          style={{
            backgroundColor: STAGE_COLORS[stage],
            color: STAGE_TEXT_COLORS[stage],
          }}
        >
          {stage} ({deals.length})
        </span>
        <button
          type="button"
          className="action-chip"
          onClick={() => onAddDeal(stage)}
          aria-label={`Add deal to ${stage}`}
        >
          <Plus size={13} />
          Add
        </button>
      </div>
      <div className="lane-totals mono">
        {formatCurrency(totalValue)} · Exp {formatCurrency(expectedRevenue)}
      </div>

      <SortableContext
        items={deals.map((d) => `deal-${d.id}`)}
        strategy={verticalListSortingStrategy}
      >
        <div className="lane-cards" data-testid={`pipeline-col-${stage}`}>
          {deals.map((deal) => (
            <SortableDealCard key={deal.id} deal={deal} onMarkOutcome={onMarkOutcome} />
          ))}
        </div>
      </SortableContext>
    </section>
  );
}

export function PipelinePage() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeDealId, setActiveDealId] = useState<number | null>(null);
  const [addStage, setAddStage] = useState<OpenDealStage | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
  );

  async function load() {
    const [dealData, orgData, contactData] = await Promise.all([
      api.listDeals({ sort: 'position', dir: 'asc' }),
      api.listOrganizations(),
      api.listContacts(),
    ]);
    setDeals(dealData.filter((d) => OPEN_STAGES.includes(d.stage as OpenDealStage)));
    setOrgs(orgData);
    setContacts(contactData);
  }

  useEffect(() => {
    void load();
  }, []);

  const grouped = useMemo(() => {
    const map: Record<OpenDealStage, Deal[]> = {
      New: [],
      Qualified: [],
      Proposal: [],
      Negotiation: [],
    };
    for (const d of deals) {
      if (d.stage in map) {
        map[d.stage as OpenDealStage].push(d);
      }
    }
    for (const stage of OPEN_STAGES) {
      map[stage].sort((a, b) => a.position - b.position || a.id - b.id);
    }
    return map;
  }, [deals]);

  const boardValue = deals.reduce((sum, d) => sum + d.value, 0);
  const boardExpected = deals.reduce((sum, d) => sum + (d.value * d.probability) / 100, 0);
  const activeDeal = activeDealId ? deals.find((d) => d.id === activeDealId) ?? null : null;

  function findDealStage(idStr: string): OpenDealStage | null {
    if (idStr.startsWith('col-')) {
      return idStr.replace('col-', '') as OpenDealStage;
    }
    const dealId = Number(idStr.replace('deal-', ''));
    const found = deals.find((d) => d.id === dealId);
    return found ? (found.stage as OpenDealStage) : null;
  }

  function handleDragStart(event: DragStartEvent) {
    const idStr = String(event.active.id);
    setActiveDealId(Number(idStr.replace('deal-', '')));
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveDealId(null);
    const { active, over } = event;
    if (!over) return;

    const activeId = Number(String(active.id).replace('deal-', ''));
    const overStr = String(over.id);
    const sourceStage = findDealStage(String(active.id));
    const targetStage = findDealStage(overStr);

    if (!sourceStage || !targetStage) return;

    const sourceList = grouped[sourceStage];
    const targetList = grouped[targetStage];

    let newPosition: number;

    if (sourceStage === targetStage) {
      const oldIndex = sourceList.findIndex((d) => d.id === activeId);
      const newIndex = overStr.startsWith('col-')
        ? sourceList.length - 1
        : targetList.findIndex((d) => `deal-${d.id}` === overStr);

      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

      const reordered = arrayMove(sourceList, oldIndex, newIndex).map((d, idx) => ({
        ...d,
        position: idx,
      }));
      newPosition = newIndex;

      setDeals((prev) => [
        ...prev.filter((d) => d.stage !== sourceStage),
        ...reordered,
      ]);
    } else {
      const moving = sourceList.find((d) => d.id === activeId);
      if (!moving) return;

      const overIndex = overStr.startsWith('col-')
        ? targetList.length
        : targetList.findIndex((d) => `deal-${d.id}` === overStr);
      newPosition = overIndex === -1 ? targetList.length : overIndex;

      const nextSource = sourceList
        .filter((d) => d.id !== activeId)
        .map((d, idx) => ({ ...d, position: idx }));
      const updatedMoving: Deal = {
        ...moving,
        stage: targetStage as DealStage,
        probability: STAGE_DEFAULT_PROBABILITY[targetStage],
        position: newPosition,
      };
      const nextTarget = [...targetList];
      nextTarget.splice(newPosition, 0, updatedMoving);
      const reindexedTarget = nextTarget.map((d, idx) => ({ ...d, position: idx }));

      setDeals((prev) => [
        ...prev.filter((d) => d.stage !== sourceStage && d.stage !== targetStage),
        ...nextSource,
        ...reindexedTarget,
      ]);
    }

    await api.moveDeal(activeId, { stage: targetStage, position: newPosition });
    await load();
  }

  async function handleMarkOutcome(deal: Deal, outcome: 'Won' | 'Lost') {
    setDeals((prev) => prev.filter((d) => d.id !== deal.id));
    await api.moveDeal(deal.id, { stage: outcome });
    await load();
  }

  return (
    <section className="board-wrap" aria-label="Open pipeline">
      <div className="board-head">
        <div>
          <h1 className="page-title" style={{ fontSize: 22 }}>
            Open pipeline
          </h1>
          <div style={{ color: 'var(--ink-muted)', marginTop: 4 }}>
            Total <strong className="mono">{formatCurrency(boardValue)}</strong> · Expected{' '}
            <strong className="mono" style={{ color: 'var(--sea-green-won)' }}>
              {formatCurrency(boardExpected)}
            </strong>
          </div>
        </div>
        <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
          Drag cards between stages or within a column to reorder
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={(e) => void handleDragEnd(e)}
      >
        <div className="pipeline-board">
          {OPEN_STAGES.map((stage) => (
            <PipelineColumn
              key={stage}
              stage={stage}
              deals={grouped[stage]}
              onAddDeal={(s) => setAddStage(s)}
              onMarkOutcome={(d, outcome) => void handleMarkOutcome(d, outcome)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeDeal ? (
            <div className={`deal-card${isDealLate(activeDeal) ? ' late' : ''}`}>
              <DealCardContent deal={activeDeal} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {addStage && (
        <DealFormModal
          defaultStage={addStage}
          organizations={orgs}
          contacts={contacts}
          onClose={() => setAddStage(null)}
          onSave={async (data) => {
            await api.createDeal(data);
            setAddStage(null);
            await load();
          }}
        />
      )}
    </section>
  );
}
