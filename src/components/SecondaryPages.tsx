import {
  BarChart3,
  CircleDollarSign,
  CreditCard,
  Folder,
  FolderPlus,
  KeyRound,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { rateLimits, SPARK_VALUES, TIER_LABEL, usageModels } from '../data';
import type { ApiKey, Project, Tier } from '../types';
import { formatDate, formatMoney, formatNumber } from '../utils';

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
      <PageHeader title="Projects" subtitle="Google Cloud projects that hold your API keys, usage, and billing.">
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

export function UsagePage({ keys, projects }: { keys: ApiKey[]; projects: Project[] }) {
  const totalRequests = keys.reduce((sum, key) => sum + key.requests30d, 0) + 14230;
  const monthlySpend = keys.reduce((sum, key) => sum + key.spend, 0);
  const importedCount = projects.filter((project) => project.imported).length;

  return (
    <div className="page">
      <PageHeader title="Usage" subtitle="Requests, tokens, and errors across your imported projects." />

      <div className="stat-grid stat-grid-3 section-gap">
        <StatCard
          label="Total API requests"
          value={formatNumber(totalRequests)}
          hint="Last 30 days · 94.8% to Gemini 4 Hydrogen or Flash"
          icon={BarChart3}
        />
        <StatCard label="Error rate" value="0.42%" hint="Mostly 429 rate-limit responses" icon={TrendingUp} tone="amber" />
        <StatCard
          label="Active projects"
          value={String(importedCount)}
          hint="Each project has its own limits"
          icon={Folder}
          tone="green"
        />
      </div>

      <div className="panel chart-panel">
        <div className="panel-head">
          <div>
            <h2>Requests over the last 14 days</h2>
            <p>Daily requests across every imported project.</p>
          </div>
          <div className="legend">
            <span className="legend-item">
              <span className="legend-swatch swatch-accent" /> Requests
            </span>
          </div>
        </div>
        <ChartBars values={SPARK_VALUES} />
        <div className="chart-axis">
          <span>Dec 6</span>
          <span>Dec 12</span>
          <span>Today</span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Usage per model</h2>
            <p>Token counts and cost for the current billing cycle.</p>
          </div>
          <span className="panel-badge">{formatMoney(monthlySpend + 20.12)} this month</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>Requests</th>
                <th>Input tokens</th>
                <th>Output tokens</th>
                <th>Cost</th>
                <th className="col-share">Share</th>
              </tr>
            </thead>
            <tbody>
              {usageModels.map((row) => (
                <tr key={row.model}>
                  <td>
                    <span className="model-cell">
                      <span className="model-dot" aria-hidden="true" />
                      {row.model}
                    </span>
                  </td>
                  <td>{formatNumber(row.requests)}</td>
                  <td>{row.input}</td>
                  <td>{row.output}</td>
                  <td>{row.cost}</td>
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
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rate limit                                                          */
/* ------------------------------------------------------------------ */

function limitTone(percent: number): string {
  if (percent >= 90) return 'red';
  if (percent >= 70) return 'amber';
  return 'accent';
}

export function RateLimitPage() {
  return (
    <div className="page">
      <PageHeader
        title="Rate Limit"
        subtitle="How close your projects are to the request limits for each model."
      />

      <div className="notice notice-info section-gap">
        <ShieldCheck size={18} strokeWidth={1.9} />
        <p>
          Rate limits apply per project, not per API key. Peak usage is measured over the last minute,
          and daily quotas reset at midnight Pacific time.
        </p>
      </div>

      <div className="rate-grid">
        {rateLimits.map((item) => (
          <article className="panel rate-card" key={item.model}>
            <div className="rate-head">
              <div>
                <h2>{item.model}</h2>
                <p>Peak usage over the last minute</p>
              </div>
              <span className={`status-pill ${item.status === 'Healthy' ? 'is-ok' : 'is-warn'}`}>
                {item.status}
              </span>
            </div>
            {[
              { label: 'Requests per minute (RPM)', percent: item.rpm, value: `${item.rpm} / ${item.rpmLimit}` },
              { label: 'Tokens per minute (TPM)', percent: item.tpm, value: `${item.tpm}%` },
              { label: 'Requests per day (RPD)', percent: item.rpd, value: `${item.rpd}%` },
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
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Spend                                                               */
/* ------------------------------------------------------------------ */

export function SpendPage({ keys, projects }: { keys: ApiKey[]; projects: Project[] }) {
  const imported = projects.filter((project) => project.imported);
  const monthlySpend = imported.reduce((sum, project) => sum + project.spend, 0);
  const maxSpend = Math.max(...imported.map((project) => project.spend), 0.01);

  return (
    <div className="page">
      <PageHeader
        title="Spend"
        subtitle="Track paid usage across projects. Free-tier usage is not charged."
      >
        <button type="button" className="btn btn-primary-soft">
          <CreditCard size={16} strokeWidth={1.8} />
          Manage billing
        </button>
      </PageHeader>

      <div className="stat-grid stat-grid-3 section-gap">
        <StatCard
          label="Spend this month"
          value={formatMoney(monthlySpend)}
          hint="Billing cycle: Dec 1 – Dec 31"
          icon={CircleDollarSign}
          tone="green"
        />
        <StatCard label="Prepaid balance" value="$87.42" hint="Credits expire 1 year after purchase" icon={Wallet} />
        <StatCard label="Projected month-end" value="$61.40" hint="Based on the last 7 days of usage" icon={TrendingUp} tone="amber" />
      </div>

      <div className="panel chart-panel">
        <div className="panel-head">
          <div>
            <h2>Daily spend</h2>
            <p>Last 14 days across Orbit Production and Orbit Staging.</p>
          </div>
          <div className="legend">
            <span className="legend-item">
              <span className="legend-swatch swatch-accent" /> Spend per day
            </span>
          </div>
        </div>
        <ChartBars values={SPARK_VALUES} />
        <div className="chart-axis">
          <span>Dec 6</span>
          <span>Dec 12</span>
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
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Billing                                                             */
/* ------------------------------------------------------------------ */

const BILLING_TIERS: { name: string; tier: Tier; requirement: string; cap: string }[] = [
  { name: 'Free', tier: 'free', requirement: 'Active project, no billing account', cap: 'Free-tier model limits' },
  { name: 'Tier 1', tier: 'tier1', requirement: 'Link an active billing account', cap: 'Up to $250 per month' },
  { name: 'Tier 2', tier: 'tier2', requirement: 'Pay $100 and wait 3 days', cap: 'Up to $2,000 per month' },
];

export function BillingPage({ onToast }: { onToast: (message: string) => void }) {
  return (
    <div className="page">
      <PageHeader
        title="Billing"
        subtitle="Manage prepaid credits, payment details, and usage tiers."
      />

      <div className="billing-grid">
        <section className="panel plan-card">
          <div className="plan-top">
            <div>
              <span className="plan-label">Current plan</span>
              <h2>Pay as you go</h2>
              <p>Prepaid credits are used for paid-tier usage across imported projects.</p>
            </div>
            <span className="plan-badge">
              <Sparkles size={14} /> Active
            </span>
          </div>
          <div className="balance-box">
            <div>
              <span className="detail-label">Prepaid balance</span>
              <div className="detail-value">$87.42</div>
              <span className="balance-note">Next invoice: Jan 1, 2027</span>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => onToast('Credit purchases are disabled in this demo')}>
              <Plus size={16} strokeWidth={2} />
              Buy credits
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Billing details</h2>
              <p>Used for paid-tier usage only.</p>
            </div>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Billing account</dt>
              <dd>billing@arcstudio.dev</dd>
            </div>
            <div>
              <dt>Payment method</dt>
              <dd>Visa ending in 4242</dd>
            </div>
            <div>
              <dt>Billing cycle</dt>
              <dd>1st of each month</dd>
            </div>
            <div>
              <dt>Spend cap</dt>
              <dd>$250.00 per month</dd>
            </div>
          </dl>
          <button type="button" className="btn btn-secondary btn-block" onClick={() => onToast('Payment settings are read-only in this demo')}>
            <CreditCard size={16} strokeWidth={1.8} />
            Update payment method
          </button>
        </section>
      </div>

      <h2 className="section-title">Usage tiers</h2>
      <div className="tier-grid">
        {BILLING_TIERS.map((item) => (
          <article className={`panel tier-card${item.tier === 'tier2' ? ' is-featured' : ''}`} key={item.name}>
            <div className="tier-card-head">
              <span className="tier-card-icon" aria-hidden="true">
                <Zap size={18} strokeWidth={1.8} />
              </span>
              <span className={`tier-pill tier-pill-${item.tier}`}>{item.name}</span>
            </div>
            <h3>{item.cap}</h3>
            <p>{item.requirement}</p>
            {item.tier === 'tier2' && <span className="tier-note">Your current tier on Orbit Production</span>}
          </article>
        ))}
      </div>
    </div>
  );
}

