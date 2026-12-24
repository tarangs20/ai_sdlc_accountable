import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, type Activity, type DashboardData } from '../api';
import { ACTIVITY_TYPE_LABELS } from '../components/ActivityTimeline';
import {
  FUNNEL_STAGES,
  STAGE_COLORS,
  STAGE_TEXT_COLORS,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../format';

const FUNNEL_GEOMETRY_WEIGHTS = [100, 88, 76, 64, 52];

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const res = await api.getDashboard();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleMarkDone(act: Activity) {
    await api.updateActivity(act.id, { follow_up_done: true });
    await load();
  }

  if (error) {
    return <div className="error-banner">{error}</div>;
  }

  if (!data) {
    return <div className="panel">Loading dashboard...</div>;
  }

  const funnelStages = FUNNEL_STAGES.map((stageName, idx) => {
    const match = data.funnel.find((f) => f.stage === stageName);
    return {
      stage: stageName,
      count: match?.count ?? 0,
      value: match?.value ?? 0,
      expected_revenue: match?.expected_revenue ?? 0,
      displayWeight: FUNNEL_GEOMETRY_WEIGHTS[idx] ?? 40,
      fill: STAGE_COLORS[stageName],
      textFill: STAGE_TEXT_COLORS[stageName],
      pillLabel: `${stageName} (${match?.count ?? 0})`,
    };
  });

  const overdueCount = data.kpis.overdue_follow_ups_count;

  return (
    <div className="dashboard-stack">
      {/* Split Command Hero: KPI summary + 5-stage tapering sales funnel */}
      <section className="hero-grid" aria-label="Sales overview and funnel">
        <div className="panel">
          <h1 className="page-title" style={{ fontSize: 24 }}>
            Sales overview
          </h1>
          <p className="page-subtitle">
            Live pipeline totals and closed revenue across your book
          </p>
          <div className="hero-metrics" aria-label="Key metrics">
            <div className="mini-stat highlight">
              <div className="stat-label">Expected revenue</div>
              <div className="stat-num">{formatCurrency(data.kpis.expected_revenue)}</div>
              <div className="stat-meta">Weighted by close probability</div>
            </div>
            <div className="mini-stat">
              <div className="stat-label">Open pipeline</div>
              <div className="stat-num">{formatCurrency(data.kpis.open_pipeline_value)}</div>
              <div className="stat-meta">Active deals across open stages</div>
            </div>
            <div className="mini-stat">
              <div className="stat-label">
                Won revenue ({data.kpis.won_deals_count} deals)
              </div>
              <div className="stat-num">{formatCurrency(data.kpis.won_deals_value)}</div>
              <div className="stat-meta">Closed won total</div>
            </div>
            <div className={`mini-stat${overdueCount > 0 ? ' alert' : ''}`}>
              <div className="stat-label">Overdue follow-ups</div>
              <div className="stat-num">{overdueCount}</div>
              <div className="stat-meta">Due before today</div>
            </div>
          </div>
        </div>

        <div className="panel" aria-label="Sales funnel">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <h2 className="panel-title">5-stage sales funnel</h2>
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Current deal value</span>
          </div>
          <div className="funnel-wrap">
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <FunnelChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <Tooltip
                    formatter={(_val, _name, item) => {
                      const row = item?.payload as (typeof funnelStages)[number] | undefined;
                      if (!row) return ['', ''];
                      return [`${formatCurrency(row.value)} (${row.count} deals)`, row.stage];
                    }}
                    contentStyle={{
                      borderRadius: 10,
                      border: 'none',
                      backgroundColor: '#073B4C',
                      color: '#FFFFFF',
                    }}
                    itemStyle={{ color: '#FFFFFF' }}
                  />
                  <Funnel
                    dataKey="displayWeight"
                    data={funnelStages}
                    isAnimationActive={false}
                    lastShapeType="rectangle"
                    stroke="#FFFFFF"
                    strokeWidth={4}
                  >
                    {funnelStages.map((entry) => (
                      <Cell key={entry.stage} fill={entry.fill} />
                    ))}
                    <LabelList
                      position="center"
                      dataKey="pillLabel"
                      content={(props) => {
                        const x = Number(props.x ?? 0);
                        const y = Number(props.y ?? 0);
                        const width = Number(props.width ?? 0);
                        const height = Number(props.height ?? 0);
                        const idx = Number(props.index ?? 0);
                        const entry = funnelStages[idx];
                        if (!entry) return null;
                        return (
                          <text
                            x={x + width / 2}
                            y={y + height / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={entry.textFill}
                            fontSize={12.5}
                            fontWeight={700}
                          >
                            {entry.pillLabel}
                          </text>
                        );
                      }}
                    />
                  </Funnel>
                </FunnelChart>
              </ResponsiveContainer>
            </div>
            <div className="funnel-legend" aria-label="Funnel stage values">
              {funnelStages.map((entry) => (
                <div
                  key={entry.stage}
                  className="funnel-legend-row"
                  title={entry.stage}
                  aria-label={`${entry.stage}: ${formatCurrency(entry.value)}`}
                >
                  <span className="mono" style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {formatCurrency(entry.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3-Column Row: Revenue Line Chart, Deals Won Bar Chart, Follow-ups Queue */}
      <section className="charts-split" aria-label="Monthly trends and follow-ups">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Revenue won by month</h2>
          </div>
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer>
              <LineChart data={data.monthly_won} margin={{ top: 8, right: 18, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#E5ECEF" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#486B78', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(label: string) => label.split(' ')[0]}
                />
                <YAxis
                  tick={{ fill: '#486B78', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  formatter={(value: number) => [formatCurrency(value), 'Revenue won']}
                  contentStyle={{
                    borderRadius: 10,
                    border: 'none',
                    backgroundColor: '#073B4C',
                    color: '#FFFFFF',
                  }}
                  itemStyle={{ color: '#FFFFFF' }}
                />
                <Line
                  type="linear"
                  dataKey="revenue_won"
                  stroke="#06D6A0"
                  strokeWidth={3}
                  isAnimationActive={false}
                  dot={{ r: 4, fill: '#073B4C', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#06D6A0' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Deals won by month</h2>
          </div>
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={data.monthly_won} margin={{ top: 8, right: 18, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#E5ECEF" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#486B78', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(label: string) => label.split(' ')[0]}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#486B78', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                />
                <Tooltip
                  formatter={(value: number) => [value, 'Deals won']}
                  contentStyle={{
                    borderRadius: 10,
                    border: 'none',
                    backgroundColor: '#073B4C',
                    color: '#FFFFFF',
                  }}
                  itemStyle={{ color: '#FFFFFF' }}
                />
                <Bar
                  dataKey="deals_won"
                  fill="#118AB2"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="panel-header" style={{ marginBottom: 0 }}>
            <h2 className="panel-title">Follow-ups</h2>
            <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {data.follow_ups.overdue.length + data.follow_ups.upcoming.length} open
            </span>
          </div>
          {data.follow_ups.overdue.length === 0 && data.follow_ups.upcoming.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No open follow-ups.</p>
          ) : (
            <div className="task-list">
              {data.follow_ups.overdue.length > 0 && (
                <>
                  <div className="task-group-label" style={{ color: 'var(--raspberry-text)' }}>
                    Overdue ({data.follow_ups.overdue.length})
                  </div>
                  {data.follow_ups.overdue.map((item) => (
                    <FollowUpRow key={item.id} item={item} overdue onMarkDone={handleMarkDone} />
                  ))}
                </>
              )}
              {data.follow_ups.upcoming.length > 0 && (
                <>
                  <div className="task-group-label" style={{ color: 'var(--ink-muted)' }}>
                    Upcoming ({data.follow_ups.upcoming.length})
                  </div>
                  {data.follow_ups.upcoming.map((item) => (
                    <FollowUpRow key={item.id} item={item} overdue={false} onMarkDone={handleMarkDone} />
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Recent Activity */}
      <section className="panel" aria-label="Recent activity">
        <div className="panel-header">
          <h2 className="panel-title">Recent activity</h2>
          <Link to="/pipeline" className="btn btn-secondary btn-sm">
            Open pipeline
          </Link>
        </div>
        {data.recent_activity.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No recent activity.</p>
        ) : (
          <div className="timeline-list">
            {data.recent_activity.map((act) => (
              <div key={act.id} className="timeline-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      className={`badge ${act.type === 'stage_change' ? 'badge-cerulean' : 'badge-neutral'}`}
                    >
                      {ACTIVITY_TYPE_LABELS[act.type]}
                    </span>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      {act.deal_name && act.deal_id ? (
                        <Link to={`/deals/${act.deal_id}`} className="row-link">
                          {act.deal_name}
                        </Link>
                      ) : act.contact_name && act.contact_id ? (
                        <Link to={`/contacts/${act.contact_id}`} className="row-link">
                          {act.contact_name}
                        </Link>
                      ) : (
                        'Activity'
                      )}
                    </span>
                    {act.deal_id && act.contact_id && act.contact_name && (
                      <Link
                        to={`/contacts/${act.contact_id}`}
                        style={{ fontSize: 12, color: 'var(--ink-muted)' }}
                      >
                        {act.contact_name}
                      </Link>
                    )}
                  </div>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
                    {formatDateTime(act.occurred_at)}
                  </span>
                </div>
                <div style={{ fontSize: 14 }}>{act.description}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function FollowUpRow({
  item,
  overdue,
  onMarkDone,
}: {
  item: Activity;
  overdue: boolean;
  onMarkDone: (item: Activity) => Promise<void>;
}) {
  return (
    <div className={`task-row${overdue ? ' overdue' : ''}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 13, overflowWrap: 'anywhere' }}>
          {item.description}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            fontSize: 12,
            color: 'var(--ink-muted)',
          }}
        >
          <span
            className="mono"
            style={{ color: overdue ? 'var(--raspberry-text)' : 'var(--ink-muted)' }}
          >
            {overdue ? 'Overdue' : 'Upcoming'} · {formatDate(item.follow_up_date)}
          </span>
          {item.deal_id && item.deal_name && (
            <Link to={`/deals/${item.deal_id}`} className="row-link">
              {item.deal_name}
            </Link>
          )}
          {item.contact_id && item.contact_name && (
            <Link
              to={`/contacts/${item.contact_id}`}
              className="row-link"
              style={{ fontWeight: 500, color: 'var(--ink-muted)' }}
            >
              {item.contact_name}
            </Link>
          )}
        </div>
      </div>
      <button
        type="button"
        className="btn-done"
        onClick={() => void onMarkDone(item)}
        aria-label={`Mark follow-up done: ${item.description}`}
      >
        Mark done
      </button>
    </div>
  );
}
