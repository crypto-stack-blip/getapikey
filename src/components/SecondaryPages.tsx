import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  BarChart3,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Copy,
  CreditCard,
  Folder,
  FolderPlus,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { TIER_LABEL } from '../data';
import { createPayment, fetchPaymentMethods, fetchPayments, verifyPayment } from '../lib/proxyApi';
import {
  CRYPTO_METHODS,
  PAY_PLANS,
  nextAddressIndex,
  type CryptoMethod,
  type PayPlan,
} from '../payments';
import type { ApiKey, PaymentRecord, Project, Tier } from '../types';
import { claudeModelLabel, copyText, formatDate, formatMoney, formatNumber, seriesFor } from '../utils';
import { Modal } from './Modals';

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

function ChartBars({ values, tone = 'accent' }: { values: number[]; tone?: 'accent' | 'green' }) {
  const max = Math.max(...values, 1);
  return (
    <div className={`bars bars-${tone}`} aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          className={`bar${index === values.length - 1 ? ' is-latest' : ''}`}
          style={{ height: `${Math.max(8, Math.round((value / max) * 100))}%` }}
        />
      ))}
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tone?: 'default' | 'green' | 'amber';
}) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <span className="stat-label">{label}</span>
        <span className={`stat-icon stat-icon-${tone}`} aria-hidden="true">
          <Icon size={17} strokeWidth={1.8} />
        </span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </div>
  );
}

function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>
      {children && <div className="header-actions">{children}</div>}
    </header>
  );
}

function tierText(tier: Tier): string {
  return TIER_LABEL[tier];
}

function tierRank(tier: Tier): number {
  return tier === 'tier2' ? 2 : tier === 'tier1' ? 1 : 0;
}

function formatDay(value: Date): string {
  return value.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

export function ProjectsPage({
  projects,
  keys,
  onOpenImport,
  onImportProject,
  onViewKeys,
}: {
  projects: Project[];
  keys: ApiKey[];
  onOpenImport: () => void;
  onImportProject: (id: string) => void;
  onViewKeys: (projectId: string) => void;
}) {
  const imported = projects.filter((project) => project.imported);
  const available = projects.filter((project) => !project.imported);
  const monthlySpend = imported.reduce((sum, project) => sum + project.spend, 0);

  return (
    <div className="page">
      <PageHeader title="Projects" subtitle="Claude projects that hold your API keys, usage, and billing.">
        <button type="button" className="btn btn-primary-soft" onClick={onOpenImport}>
          <FolderPlus size={16} strokeWidth={1.8} />
          Import projects
        </button>
      </PageHeader>

      <div className="stat-grid stat-grid-3 section-gap">
        <StatCard label="Imported projects" value={String(imported.length)} hint="Shown across this dashboard" icon={Folder} />
        <StatCard label="Active API keys" value={String(keys.length)} hint="Across imported projects" icon={KeyRound} />
        <StatCard
          label="Spend this month"
          value={formatMoney(monthlySpend)}
          hint="Billed to your prepaid balance"
          icon={CircleDollarSign}
          tone="green"
        />
      </div>

      <h2 className="section-title">Your projects</h2>
      {imported.length > 0 ? (
        <div className="project-grid">
          {imported.map((project) => {
            const projectKeys = keys.filter((key) => key.projectId === project.id);
            return (
              <article className="project-card" key={project.id}>
                <div className="project-card-top">
                  <span className="project-icon" aria-hidden="true">
                    <Folder size={19} strokeWidth={1.8} />
                  </span>
                  <span className={`tier-pill tier-pill-${project.tier}`}>{tierText(project.tier)}</span>
                </div>
                <h3>{project.name}</h3>
                <p className="project-desc">{project.description}</p>
                <div className="project-meta">
                  <span>Created {formatDate(project.created)}</span>
                  <span className="meta-dot" aria-hidden="true" />
                  <span>
                    {projectKeys.length} {projectKeys.length === 1 ? 'key' : 'keys'}
                  </span>
                  <span className="meta-dot" aria-hidden="true" />
                  <span>{formatMoney(project.spend)} this month</span>
                </div>
                <div className="project-card-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onViewKeys(project.id)}>
                    <KeyRound size={15} strokeWidth={1.8} />
                    View keys
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="panel mini-empty">
          <span className="empty-icon" aria-hidden="true">
            <Folder size={20} strokeWidth={1.7} />
          </span>
          <p>No imported projects yet. Import a project to create and manage its API keys.</p>
        </div>
      )}

      {available.length > 0 && (
        <>
          <h2 className="section-title">Available to import</h2>
          <div className="project-grid">
            {available.map((project) => (
              <article className="project-card is-available" key={project.id}>
                <div className="project-card-top">
                  <span className="project-icon is-muted" aria-hidden="true">
                    <Folder size={19} strokeWidth={1.8} />
                  </span>
                  <span className={`tier-pill tier-pill-${project.tier}`}>{tierText(project.tier)}</span>
                </div>
                <h3>{project.name}</h3>
                <p className="project-desc">{project.description}</p>
                <div className="project-meta">
                  <span>Created {formatDate(project.created)}</span>
                </div>
                <div className="project-card-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onImportProject(project.id)}>
                    <Plus size={15} strokeWidth={1.9} />
                    Import project
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Usage                                                               */
/* ------------------------------------------------------------------ */

const USAGE_RANGES: { days: 7 | 14 | 30; label: string }[] = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
];

export function UsagePage({ keys, projects }: { keys: ApiKey[]; projects: Project[] }) {
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const imported = projects.filter((project) => project.imported);
  const totalRequests = keys.reduce((sum, key) => sum + key.requests30d, 0);
  const periodRequests = Math.round((totalRequests * days) / 30);
  const monthlySpend = imported.reduce((sum, project) => sum + project.spend, 0);
  const series = useMemo(() => seriesFor(`usage-${days}-${totalRequests}`, days, 22, 100), [days, totalRequests]);

  const modelRows = useMemo(() => {
    const map = new Map<string, { requests: number; spend: number; keys: number }>();
    for (const key of keys) {
      const label = claudeModelLabel(key.model || 'Claude Sonnet 5.6') || 'Claude Sonnet 5.6';
      const row = map.get(label) ?? { requests: 0, spend: 0, keys: 0 };
      row.requests += key.requests30d;
      row.spend += key.spend;
      row.keys += 1;
      map.set(label, row);
    }
    const total = Array.from(map.values()).reduce((sum, row) => sum + row.requests, 0);
    return Array.from(map.entries())
      .map(([model, row]) => ({
        model,
        keys: row.keys,
        requests: row.requests,
        spend: row.spend,
        share: total > 0 ? Math.round((row.requests / total) * 100) : 0,
      }))
      .sort((a, b) => b.requests - a.requests);
  }, [keys]);

  const startDate = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);

  return (
    <div className="page">
      <PageHeader title="Usage" subtitle="Requests, tokens, and spending across your imported projects.">
        <div className="segmented" role="group" aria-label="Usage range">
          {USAGE_RANGES.map((range) => (
            <button
              key={range.days}
              type="button"
              className={`segment${days === range.days ? ' is-active' : ''}`}
              onClick={() => setDays(range.days)}
              aria-pressed={days === range.days}
            >
              <span className="segment-dot" aria-hidden="true" />
              {range.label}
            </button>
          ))}
        </div>
      </PageHeader>

      <div className="stat-grid stat-grid-3 section-gap">
        <StatCard
          label={`Requests · last ${days} days`}
          value={formatNumber(periodRequests)}
          hint={`${formatNumber(totalRequests)} requests in the last 30 days`}
          icon={BarChart3}
        />
        <StatCard
          label="Active API keys"
          value={String(keys.length)}
          hint={`Across ${imported.length} imported ${imported.length === 1 ? 'project' : 'projects'}`}
          icon={KeyRound}
          tone="green"
        />
        <StatCard
          label="Spend this month"
          value={formatMoney(monthlySpend)}
          hint="Current billing cycle"
          icon={TrendingUp}
          tone="amber"
        />
      </div>

      <div className="panel chart-panel">
        <div className="panel-head">
          <div>
            <h2>Requests over the last {days} days</h2>
            <p>Daily requests across every key in your imported projects.</p>
          </div>
          <div className="legend">
            <span className="legend-item">
              <span className="legend-swatch swatch-accent" /> Requests
            </span>
          </div>
        </div>
        <ChartBars values={series} />
        <div className="chart-axis">
          <span>{formatDay(startDate)}</span>
          <span>{formatDay(new Date(Date.now() - ((days - 1) * 24 * 60 * 60 * 1000) / 2))}</span>
          <span>Today</span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Usage per model</h2>
            <p>Requests and spend for each model in use by your keys.</p>
          </div>
          <span className="panel-badge">{formatMoney(monthlySpend)} this month</span>
        </div>
        {modelRows.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Keys</th>
                  <th>Requests (30d)</th>
                  <th>Spend</th>
                  <th className="col-share">Share</th>
                </tr>
              </thead>
              <tbody>
                {modelRows.map((row) => (
                  <tr key={row.model}>
                    <td>
                      <span className="model-cell">
                        <span className="model-dot" aria-hidden="true" />
                        {row.model}
                      </span>
                    </td>
                    <td>{row.keys}</td>
                    <td>{formatNumber(row.requests)}</td>
                    <td>{formatMoney(row.spend)}</td>
                    <td className="col-share">
                      <span className="share-cell">
                        <span className="share-track">
                          <span className="share-fill" style={{ width: `${row.share}%` }} />
                        </span>
                        <span className="share-value">{row.share}%</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mini-empty">
            <span className="empty-icon" aria-hidden="true">
              <BarChart3 size={20} strokeWidth={1.7} />
            </span>
            <p>No usage yet. Create an API key and send a request to see model usage here.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rate limit                                                          */
/* ------------------------------------------------------------------ */

const TIER_CAPS: Record<Tier, { daily: number; rpm: number }> = {
  free: { daily: 1000, rpm: 15 },
  tier1: { daily: 10000, rpm: 100 },
  tier2: { daily: 50000, rpm: 400 },
};

function limitTone(percent: number): string {
  if (percent >= 90) return 'red';
  if (percent >= 70) return 'amber';
  return 'accent';
}

export function RateLimitPage({ keys, projects }: { keys: ApiKey[]; projects: Project[] }) {
  const [checkedAt, setCheckedAt] = useState(() => new Date());
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  const modelRows = useMemo(() => {
    const map = new Map<string, { requests: number; tier: Tier }>();
    for (const key of keys) {
      const label = claudeModelLabel(key.model || 'Claude Sonnet 5.6') || 'Claude Sonnet 5.6';
      const tier = projectMap.get(key.projectId)?.tier ?? 'free';
      const row = map.get(label) ?? { requests: 0, tier };
      row.requests += key.requests30d;
      if (tierRank(tier) > tierRank(row.tier)) row.tier = tier;
      map.set(label, row);
    }
    const maxRequests = Math.max(...Array.from(map.values()).map((row) => row.requests), 1);
    return Array.from(map.entries())
      .map(([model, row]) => {
        const cap = TIER_CAPS[row.tier];
        const avgDaily = row.requests / 30;
        const rpmAvg = row.requests / (30 * 24 * 60);
        const rpdPercent = Math.min(100, Math.round((avgDaily / cap.daily) * 100));
        const rpmPercent = Math.min(100, Math.round((rpmAvg / cap.rpm) * 100));
        const share = Math.round((row.requests / maxRequests) * 100);
        const peak = Math.max(rpdPercent, rpmPercent);
        const status = peak >= 90 ? 'Near limit' : peak >= 70 ? 'Watch' : 'Healthy';
        return { model, tier: row.tier, requests: row.requests, cap, avgDaily, rpmAvg, rpdPercent, rpmPercent, share, status };
      })
      .sort((a, b) => b.requests - a.requests);
  }, [keys, projectMap]);

  return (
    <div className="page">
      <PageHeader
        title="Rate Limit"
        subtitle="How close your keys are to the request limits for each model."
      >
        <button type="button" className="btn btn-secondary" onClick={() => setCheckedAt(new Date())}>
          <RefreshCw size={16} strokeWidth={1.8} />
          Refresh
        </button>
      </PageHeader>

      <div className="notice notice-info section-gap">
        <ShieldCheck size={18} strokeWidth={1.9} />
        <p>
          Rate limits apply per project, not per API key. Limits depend on the project billing tier.
          Last checked at {checkedAt.toLocaleTimeString()}.
        </p>
      </div>

      {modelRows.length > 0 ? (
        <div className="rate-grid">
          {modelRows.map((item) => (
            <article className="panel rate-card" key={item.model}>
              <div className="rate-head">
                <div>
                  <h2>{item.model}</h2>
                  <p>{tierText(item.tier)} limits · last 30 days</p>
                </div>
                <span className={`status-pill ${item.status === 'Healthy' ? 'is-ok' : 'is-warn'}`}>
                  {item.status}
                </span>
              </div>
              {[
                {
                  label: `Daily requests (avg) · ${formatNumber(item.cap.daily)} limit`,
                  percent: item.rpdPercent,
                  value: `${formatNumber(Math.round(item.avgDaily))} / ${formatNumber(item.cap.daily)}`,
                },
                {
                  label: `Requests per minute (avg) · ${item.cap.rpm} limit`,
                  percent: item.rpmPercent,
                  value: `${item.rpmAvg.toFixed(2)} / ${item.cap.rpm}`,
                },
                {
                  label: 'Share of 30-day requests',
                  percent: item.share,
                  value: formatNumber(item.requests),
                },
              ].map((metric) => (
                <div className="rate-metric" key={metric.label}>
                  <div className="rate-metric-top">
                    <span>{metric.label}</span>
                    <strong>{metric.value}</strong>
                  </div>
                  <div className="progress-track">
                    <span
                      className={`progress-fill tone-${limitTone(metric.percent)}`}
                      style={{ width: `${metric.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </article>
          ))}
        </div>
      ) : (
        <div className="panel mini-empty">
          <span className="empty-icon" aria-hidden="true">
            <ShieldCheck size={20} strokeWidth={1.7} />
          </span>
          <p>No API keys yet. Create a key to track its rate limits here.</p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Spend                                                               */
/* ------------------------------------------------------------------ */

export function SpendPage({
  keys,
  projects,
  onManageBilling,
}: {
  keys: ApiKey[];
  projects: Project[];
  onManageBilling: () => void;
}) {
  const imported = projects.filter((project) => project.imported);
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const monthlySpend = imported.reduce((sum, project) => sum + project.spend, 0);
  const maxSpend = Math.max(...imported.map((project) => project.spend), 0.01);
  const paidProjects = imported.filter((project) => project.tier !== 'free');
  const paidKeys = keys.filter((key) => (projectMap.get(key.projectId)?.tier ?? 'free') !== 'free');
  const series = useMemo(() => seriesFor(`spend-${monthlySpend.toFixed(2)}`, 14, 14, 96), [monthlySpend]);
  const paidNames = paidProjects.map((project) => project.name);
  const now = new Date();
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const startDate = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);

  return (
    <div className="page">
      <PageHeader
        title="Spend"
        subtitle="Track paid usage across projects. Free-tier usage is not charged."
      >
        <button type="button" className="btn btn-primary-soft" onClick={onManageBilling}>
          <CreditCard size={16} strokeWidth={1.8} />
          Manage billing
        </button>
      </PageHeader>

      <div className="stat-grid stat-grid-3 section-gap">
        <StatCard
          label="Spend this month"
          value={formatMoney(monthlySpend)}
          hint={`Billing cycle: ${monthLabel}`}
          icon={CircleDollarSign}
          tone="green"
        />
        <StatCard
          label="Paid projects"
          value={String(paidProjects.length)}
          hint={`${imported.length} imported ${imported.length === 1 ? 'project' : 'projects'} in total`}
          icon={Folder}
        />
        <StatCard
          label="Keys on paid tiers"
          value={String(paidKeys.length)}
          hint={`${keys.length} ${keys.length === 1 ? 'key' : 'keys'} in total`}
          icon={KeyRound}
          tone="amber"
        />
      </div>

      <div className="panel chart-panel">
        <div className="panel-head">
          <div>
            <h2>Daily spend</h2>
            <p>
              Last 14 days across{' '}
              {paidNames.length > 0 ? paidNames.join(' and ') : 'your imported projects'}.
            </p>
          </div>
          <div className="legend">
            <span className="legend-item">
              <span className="legend-swatch swatch-accent" /> Spend per day
            </span>
          </div>
        </div>
        <ChartBars values={series} />
        <div className="chart-axis">
          <span>{formatDay(startDate)}</span>
          <span>{formatDay(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))}</span>
          <span>Today</span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Spend by project</h2>
            <p>Only projects with billing enabled can create charges.</p>
          </div>
        </div>
        {imported.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Billing tier</th>
                  <th>Keys</th>
                  <th>Spend this month</th>
                </tr>
              </thead>
              <tbody>
                {imported.map((project) => {
                  const keyCount = keys.filter((key) => key.projectId === project.id).length;
                  return (
                    <tr key={project.id}>
                      <td>
                        <span className="model-cell">
                          <Folder size={16} strokeWidth={1.8} />
                          {project.name}
                        </span>
                      </td>
                      <td>
                        <span className={`tier-pill tier-pill-${project.tier}`}>{tierText(project.tier)}</span>
                      </td>
                      <td>{keyCount}</td>
                      <td>
                        <span className="share-cell">
                          <span className="share-track">
                            <span
                              className="share-fill"
                              style={{ width: `${Math.round((project.spend / maxSpend) * 100)}%` }}
                            />
                          </span>
                          <span className="share-value">{formatMoney(project.spend)}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mini-empty">
            <span className="empty-icon" aria-hidden="true">
              <CircleDollarSign size={20} strokeWidth={1.7} />
            </span>
            <p>Import a project to see its spending here.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Billing and crypto payments                                         */
/* ------------------------------------------------------------------ */

function paymentStatusText(status: PaymentRecord['status']): string {
  if (status === 'paid') return 'Paid';
  if (status === 'expired') return 'Expired';
  if (status === 'rejected') return 'Rejected';
  return 'Awaiting transfer';
}

function scrollToPlans() {
  document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function PayModal({
  plan,
  methods,
  onClose,
  onPaymentUpdate,
  onToast,
}: {
  plan: PayPlan;
  methods: CryptoMethod[];
  onClose: () => void;
  onPaymentUpdate: (payment: PaymentRecord) => void;
  onToast: (message: string) => void;
}) {
  const [selection, setSelection] = useState<{ coin: CryptoMethod['id']; index: number }>(() => ({
    coin: methods[0].id,
    index: nextAddressIndex(methods[0].id, methods[0].addresses.length),
  }));
  const [step, setStep] = useState<'choose' | 'pay' | 'done'>('choose');
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const method =
    methods.find((item) => item.id === (payment?.coin || selection.coin)) || methods[0];
  const address = payment?.address || method.addresses[selection.index % method.addresses.length];

  const selectCoin = (next: CryptoMethod) => {
    if (payment) return;
    setSelection({ coin: next.id, index: nextAddressIndex(next.id, next.addresses.length) });
    setError('');
  };

  const rotateAddress = () => {
    if (payment) return;
    setSelection((current) => ({
      ...current,
      index: nextAddressIndex(method.id, method.addresses.length),
    }));
  };

  const copyAddress = async () => {
    const ok = await copyText(address);
    onToast(ok ? `${method.name} address copied` : 'Could not copy. Select the address and copy it manually.');
  };

  const copyAmount = async () => {
    if (!payment) return;
    const ok = await copyText(`${payment.amountCrypto} ${payment.symbol}`);
    onToast(ok ? 'Exact amount copied' : 'Could not copy. Select the amount and copy it manually.');
  };

  const startPayment = async () => {
    setCreating(true);
    setError('');
    try {
      const created = await createPayment({ planId: plan.id, coin: method.id, address });
      setPayment(created);
      onPaymentUpdate(created);
      setStep('pay');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the payment amount.');
    } finally {
      setCreating(false);
    }
  };

  const refreshPayment = useCallback(
    async (silent = false) => {
      if (!payment) return;
      if (!silent) {
        setChecking(true);
        setError('');
      }
      try {
        const updated = await verifyPayment(payment.id);
        setPayment(updated);
        onPaymentUpdate(updated);
        if (updated.status === 'paid') {
          setVerifying(false);
          setStep('done');
          onToast(`Payment confirmed. ${plan.name} is active.`);
        } else if (updated.status === 'expired' || updated.status === 'rejected') {
          setVerifying(false);
          setError('This payment expired. Start a new payment.');
        }
      } catch (err) {
        if (!silent) setError(err instanceof Error ? err.message : 'Could not check the payment.');
      } finally {
        if (!silent) setChecking(false);
      }
    },
    [payment, plan.name, onPaymentUpdate, onToast],
  );

  useEffect(() => {
    if (step !== 'pay' || !payment || payment.status !== 'awaiting') return;
    const timer = window.setInterval(() => {
      void refreshPayment(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [step, payment, refreshPayment]);

  useEffect(() => {
    if (step !== 'pay' || !payment) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(payment.address, {
      margin: 1,
      width: 220,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f1115', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [step, payment?.address]);

  useEffect(() => {
    if (step !== 'pay' || !payment?.expiresAt) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step, payment?.expiresAt]);

  const remainingMs = payment?.expiresAt ? Math.max(0, Date.parse(payment.expiresAt) - nowMs) : 0;
  const countdown = `${String(Math.floor(remainingMs / 60000)).padStart(2, '0')}:${String(
    Math.floor((remainingMs % 60000) / 1000),
  ).padStart(2, '0')}`;

  const markSent = () => {
    setError('');
    setVerifying(true);
    void refreshPayment(false);
  };

  const startNew = () => {
    setPayment(null);
    setStep('choose');
    setVerifying(false);
    setChecking(false);
    setError('');
  };

  const subtitle =
    step === 'choose'
      ? `${formatMoney(plan.price)} per month. Choose a coin and review the exact amount.`
      : step === 'pay'
        ? 'Send the exact amount below. We check the network and start your plan as soon as it arrives.'
        : 'Your payment is complete.';

  let footer: React.ReactNode;
  if (step === 'choose') {
    footer = (
      <>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={() => void startPayment()} disabled={creating}>
          {creating ? 'Loading exact amount…' : 'Continue to payment'}
        </button>
      </>
    );
  } else if (step === 'done') {
    footer = (
      <button type="button" className="btn btn-primary" onClick={onClose}>
        Done
      </button>
    );
  } else if (payment?.status === 'expired' || payment?.status === 'rejected') {
    footer = (
      <>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={startNew}>
          Start a new payment
        </button>
      </>
    );
  } else if (verifying) {
    footer = (
      <>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void refreshPayment(false)}
          disabled={checking}
        >
          {checking ? 'Checking…' : 'Check now'}
        </button>
        <button type="button" className="btn btn-primary" disabled>
          Checking network…
        </button>
      </>
    );
  } else {
    footer = (
      <>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={markSent}>
          I have sent the payment
        </button>
      </>
    );
  }

  return (
    <Modal
      title={`Pay with crypto · ${plan.name}`}
      subtitle={subtitle}
      onClose={onClose}
      footer={footer}
      className="pay-modal"
    >
      {step === 'choose' && (
        <>
          <div className="pay-plan-summary">
            <div>
              <span className="plan-label">Selected plan</span>
              <strong>{plan.name}</strong>
            </div>
            <div className="pay-plan-price">
              {formatMoney(plan.price)}
              <span>/ month</span>
            </div>
          </div>

          <div className="field">
            <label>Choose a cryptocurrency</label>
            <div className="pay-coin-grid" role="group" aria-label="Cryptocurrency">
              {methods.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`coin-option${item.id === method.id ? ' is-active' : ''}`}
                  onClick={() => selectCoin(item)}
                  aria-pressed={item.id === method.id}
                >
                  <span className="coin-symbol">{item.symbol}</span>
                  <span className="coin-name">{item.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pay-address-box">
            <div className="pay-address-head">
              <span>
                {method.name} address · {method.network}
              </span>
              <span className="pay-address-amount">{formatMoney(plan.price)} / month</span>
            </div>
            <code className="pay-address">{address}</code>
            <div className="pay-address-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyAddress()}>
                <Copy size={15} strokeWidth={1.8} /> Copy address
              </button>
              {method.addresses.length > 1 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={rotateAddress}>
                  <RefreshCw size={15} strokeWidth={1.8} /> Another address
                </button>
              )}
            </div>
            <p className="field-hint">
              Send only {method.symbol} on {method.network}. The address changes each time it is shown.
            </p>
          </div>

          {error && (
            <div className="pay-error" role="alert">
              {error}
            </div>
          )}

          <ol className="pay-steps">
            <li>Choose a coin. We lock the exact amount in that coin.</li>
            <li>Send the exact amount to the address shown.</li>
            <li>The network check runs automatically and your plan starts at once.</li>
          </ol>
        </>
      )}

      {step === 'pay' && payment && (
        <>
          <div className="pay-amount-box">
            <span className="plan-label">Exact amount to send</span>
            <div className="pay-amount-value">
              <strong>
                {payment.amountCrypto} {payment.symbol}
              </strong>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyAmount()}>
                <Copy size={15} strokeWidth={1.8} /> Copy amount
              </button>
            </div>
            <p className="pay-amount-note">
              ≈ {formatMoney(payment.amount)} USD at {formatMoney(payment.rateUsd || 0)} per {payment.symbol}.
              Send this exact amount so the payment matches automatically.
            </p>
          </div>

          <div className="pay-pay-layout">
            <div className="pay-qr-box">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`QR code for the ${payment.network} address`} />
              ) : null}
              <span>Scan to get the address</span>
            </div>
            <div className="pay-address-box">
              <div className="pay-address-head">
                <span>
                  {payment.coinName} address · {payment.network}
                </span>
                {payment.expiresAt && payment.status === 'awaiting' && (
                  <span className="pay-countdown">Time left {countdown}</span>
                )}
              </div>
              <code className="pay-address">{payment.address}</code>
              <div className="pay-address-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyAddress()}>
                  <Copy size={15} strokeWidth={1.8} /> Copy address
                </button>
              </div>
              <p className="field-hint">
                Send only {payment.symbol} on {payment.network}. The address is checked automatically; keep this
                window open.
              </p>
            </div>
          </div>

          {payment.status === 'awaiting' && !error && (
            <div className="pay-verify-status" role="status">
              <RefreshCw size={16} strokeWidth={1.9} className="spin" />
              {verifying ? 'Checking' : 'Waiting for'} the {payment.network} network for your transfer. We check
              every 5 seconds.
            </div>
          )}

          {error && (
            <div className="pay-error" role="alert">
              {error}
            </div>
          )}

          <ol className="pay-steps">
            <li>
              Send exactly {payment.amountCrypto} {payment.symbol} to the address above.
            </li>
            <li>The website checks the network automatically. You can also click “I have sent the payment”.</li>
            <li>
              We start {plan.name} as soon as the transfer is confirmed.
            </li>
          </ol>
        </>
      )}

      {step === 'done' && payment && (
        <>
          <div className="pay-success">
            <span className="pay-success-icon" aria-hidden="true">
              <CheckCircle2 size={26} strokeWidth={2} />
            </span>
            <h3>Payment confirmed</h3>
            <p>{payment.planName} is active on this workspace. The plan starts now.</p>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Plan</dt>
              <dd>
                {payment.planName} · {formatMoney(payment.amount)} / month
              </dd>
            </div>
            <div>
              <dt>Amount paid</dt>
              <dd>
                {payment.amountCrypto} {payment.symbol}
              </dd>
            </div>
            <div>
              <dt>Network</dt>
              <dd>{payment.network}</dd>
            </div>
            {payment.txHash && (
              <div>
                <dt>Transaction</dt>
                <dd className="pay-tx-hash">{payment.txHash}</dd>
              </div>
            )}
            {payment.paidAt && (
              <div>
                <dt>Paid at</dt>
                <dd>{new Date(payment.paidAt).toLocaleString()}</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </Modal>
  );
}

export function BillingPage({
  projects,
  userEmail,
  onToast,
}: {
  projects: Project[];
  userEmail?: string;
  onToast: (message: string) => void;
}) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [methods, setMethods] = useState<CryptoMethod[]>(CRYPTO_METHODS);
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [payPlan, setPayPlan] = useState<PayPlan | null>(null);

  useEffect(() => {
    let active = true;
    fetchPaymentMethods()
      .then((list) => {
        if (active && list.length > 0) setMethods(list);
      })
      .catch(() => {
        /* Keep the built-in addresses when the methods endpoint is unreachable. */
      });
    return () => {
      active = false;
    };
  }, []);

  const loadPayments = useCallback(async () => {
    setLoadingPayments(true);
    try {
      setPayments(await fetchPayments());
    } catch {
      /* Keep the current list when the server is not reachable. */
    } finally {
      setLoadingPayments(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handlePaymentUpdate = useCallback((payment: PaymentRecord) => {
    setPayments((current) => {
      const exists = current.some((item) => item.id === payment.id);
      return exists
        ? current.map((item) => (item.id === payment.id ? payment : item))
        : [payment, ...current];
    });
  }, []);

  const activePayment = payments.find((payment) => payment.status === 'paid');
  const awaitingPayment = payments.find((payment) => payment.status === 'awaiting');
  const importedCount = projects.filter((project) => project.imported).length;
  const planTitle = activePayment ? activePayment.planName : 'Free tier';
  const planPrice = activePayment ? formatMoney(activePayment.amount) : '$0.00';

  return (
    <div className="page">
      <PageHeader title="Billing" subtitle="Choose a monthly plan and pay with crypto.">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void loadPayments()}
          disabled={loadingPayments}
        >
          <RefreshCw size={16} strokeWidth={1.8} />
          Refresh
        </button>
      </PageHeader>

      {awaitingPayment && (
        <div className="notice notice-info section-gap">
          <ShieldCheck size={18} strokeWidth={1.9} />
          <p>
            Payment for {awaitingPayment.planName} ({formatMoney(awaitingPayment.amount)}) is open on{' '}
            {awaitingPayment.network}. Send {awaitingPayment.amountCrypto} {awaitingPayment.symbol} to
            finish it.
          </p>
        </div>
      )}

      <div className="billing-grid">
        <section className="panel plan-card">
          <div className="plan-top">
            <div>
              <span className="plan-label">Current plan</span>
              <h2>{planTitle}</h2>
              <p>
                {activePayment
                  ? `${planPrice} per month. Active on this workspace.`
                  : 'Pick a plan below and click PAY to unlock paid usage.'}
              </p>
            </div>
            <span className="plan-badge">
              <Sparkles size={14} /> {activePayment ? 'Active' : 'Free'}
            </span>
          </div>
          <div className="balance-box">
            <div>
              <span className="detail-label">Monthly price</span>
              <div className="detail-value">{planPrice}</div>
              <span className="balance-note">
                {activePayment ? 'Active subscription' : 'No payment on record'}
              </span>
            </div>
            <button type="button" className="btn btn-primary" onClick={scrollToPlans}>
              <CreditCard size={16} strokeWidth={1.8} />
              Choose a plan
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Billing details</h2>
              <p>Monthly crypto payments for paid plans.</p>
            </div>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Billing account</dt>
              <dd>{userEmail || 'billing@claude.dev'}</dd>
            </div>
            <div>
              <dt>Payment method</dt>
              <dd>Crypto · ETH, BTC, SOL, TRX</dd>
            </div>
            <div>
              <dt>Billing cycle</dt>
              <dd>Monthly</dd>
            </div>
            <div>
              <dt>Active plan</dt>
              <dd>{planTitle}</dd>
            </div>
            <div>
              <dt>Imported projects</dt>
              <dd>{importedCount}</dd>
            </div>
          </dl>
          <button type="button" className="btn btn-secondary btn-block" onClick={scrollToPlans}>
            <Zap size={16} strokeWidth={1.8} />
            View plans
          </button>
        </section>
      </div>

      <div id="pricing">
        <h2 className="section-title">Plans</h2>
        <div className="pricing-grid">
          {PAY_PLANS.map((plan) => {
            const isActive = activePayment?.planId === plan.id;
            const hasAwaiting = awaitingPayment?.planId === plan.id;
            return (
              <article
                className={`panel pricing-card${plan.id === 'ultra' ? ' is-ultra' : ''}${
                  isActive ? ' is-featured' : ''
                }`}
                key={plan.id}
              >
                <div className="pricing-head">
                  <h3>{plan.name}</h3>
                  {plan.id === 'ultra' && <span className="tier-pill tier-pill-tier2">Top tier</span>}
                </div>
                <div className="pricing-price">
                  <strong>{formatMoney(plan.price)}</strong>
                  <span>/ month</span>
                </div>
                <p className="pricing-blurb">{plan.blurb}</p>
                <ul className="pricing-features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Check size={15} strokeWidth={2.2} /> {feature}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="btn btn-primary btn-block pay-btn"
                  onClick={() => setPayPlan(plan)}
                >
                  PAY
                </button>
                {isActive && <span className="tier-note">Current plan</span>}
                {!isActive && hasAwaiting && (
                  <span className="tier-note">Payment awaiting transfer</span>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <div className="panel payment-history-panel">
        <div className="panel-head">
          <div>
            <h2>Payment history</h2>
            <p>Crypto payments from this account.</p>
          </div>
          <span className="panel-badge">
            {payments.length} {payments.length === 1 ? 'payment' : 'payments'}
          </span>
        </div>
        {loadingPayments ? (
          <p className="table-empty">Loading payments…</p>
        ) : payments.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Plan</th>
                  <th>Amount</th>
                  <th>Crypto amount</th>
                  <th>Coin</th>
                  <th>Address</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="nowrap">{new Date(payment.createdAt).toLocaleString()}</td>
                    <td>{payment.planName}</td>
                    <td>{formatMoney(payment.amount)}</td>
                    <td className="nowrap">
                      {payment.amountCrypto ? `${payment.amountCrypto} ${payment.symbol}` : '—'}
                    </td>
                    <td>{payment.coinName}</td>
                    <td className="pay-address-cell">{payment.address}</td>
                    <td>
                      <span
                        className={`status-pill ${
                          payment.status === 'paid'
                            ? 'is-ok'
                            : payment.status === 'rejected'
                              ? 'is-danger'
                              : 'is-warn'
                        }`}
                      >
                        {paymentStatusText(payment.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mini-empty">
            <span className="empty-icon" aria-hidden="true">
              <CreditCard size={20} strokeWidth={1.7} />
            </span>
            <p>No payments yet. Choose a plan and click PAY to start a crypto payment.</p>
          </div>
        )}
      </div>

      {payPlan && (
        <PayModal
          plan={payPlan}
          methods={methods}
          onClose={() => setPayPlan(null)}
          onToast={onToast}
          onPaymentUpdate={handlePaymentUpdate}
        />
      )}
    </div>
  );
}
