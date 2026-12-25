import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileText, Plus } from 'lucide-react';
import { TIER_SHORT } from '../data';
import { fetchLogs, fetchMe } from '../lib/proxyApi';
import type { ApiKey, Project, RequestLogRecord } from '../types';
import { formatMoney, formatNumber } from '../utils';

interface DashboardPageProps {
  keys: ApiKey[];
  projects: Project[];
  onNavigate: (page: 'keys' | 'projects' | 'usage' | 'billing') => void;
  onCreate: () => void;
  onQuickstart: () => void;
  onCopyText: (text: string, message?: string) => void;
}

type Range = 7 | 14 | 30;

const RANGES: Range[] = [7, 14, 30];

function compact(value: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

interface DailyRequests {
  date: Date;
  count: number;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dailyRequests(logs: RequestLogRecord[], range: Range): DailyRequests[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: range }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (range - index - 1));
    return { date, count: 0 };
  });
  const buckets = new Map(days.map((day) => [dayKey(day.date), day]));

  logs.forEach((log) => {
    const date = new Date(log.at);
    if (!Number.isFinite(date.getTime())) return;
    const bucket = buckets.get(dayKey(date));
    if (bucket) bucket.count += 1;
  });

  return days;
}

function formatChartDate(date: Date, weekday = false): string {
  return new Intl.DateTimeFormat('en-US', {
    ...(weekday ? { weekday: 'short' as const } : {}),
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function formatLogTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function RequestsChart({ points, range }: { points: DailyRequests[]; range: Range }) {
  const [activePoint, setActivePoint] = useState<number | null>(null);
  const width = 680;
  const height = 252;
  const padL = 52;
  const padR = 16;
  const padT = 22;
  const padB = 38;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const baseY = padT + innerH;

  const observedMax = Math.max(...points.map((point) => point.count), 0);
  const tickStep = observedMax <= 3 ? 1 : Math.ceil(observedMax / 4);
  const axisMax = observedMax <= 3 ? Math.max(observedMax, 1) : tickStep * 4;
  const step = innerW / Math.max(points.length - 1, 1);
  const coordinates: [number, number][] = points.map((point, index) => [
    padL + index * step,
    padT + innerH - (point.count / axisMax) * innerH,
  ]);

  const line = coordinates
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');
  const last = coordinates[coordinates.length - 1];
  const area = `${line} L ${last[0].toFixed(1)} ${baseY} L ${padL} ${baseY} Z`;
  const ticks = Array.from({ length: Math.ceil(axisMax / tickStep) + 1 }, (_, index) => index * tickStep);
  const labelIndices = Array.from(new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]));
  const selected = activePoint === null ? null : points[activePoint];
  const selectedCoordinate = activePoint === null ? null : coordinates[activePoint];

  return (
    <div className="dash-chart-wrap" onPointerLeave={() => setActivePoint(null)}>
      <svg
        className="dash-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Logged requests per day over the last ${range} days`}
      >
        {ticks.map((tick) => {
          const y = padT + innerH - (tick / axisMax) * innerH;
          return (
            <g key={tick}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} className="dash-grid-line" />
              <text x={padL - 12} y={y + 3.5} textAnchor="end" className="dash-axis-text">
                {compact(tick)}
              </text>
            </g>
          );
        })}

        <path d={area} className="dash-area" />
        {selectedCoordinate && (
          <line
            x1={selectedCoordinate[0]}
            x2={selectedCoordinate[0]}
            y1={padT}
            y2={baseY}
            className="dash-cursor-line"
          />
        )}
        <path d={line} className="dash-line" />

        {labelIndices.map((index) => (
          <text
            key={index}
            x={coordinates[index][0]}
            y={height - 9}
            textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
            className="dash-axis-text"
          >
            {index === points.length - 1 ? 'Today' : formatChartDate(points[index].date)}
          </text>
        ))}

        {points.map((point, index) => {
          const [x, y] = coordinates[index];
          const label = `${formatChartDate(point.date, true)}: ${formatNumber(point.count)} logged ${point.count === 1 ? 'request' : 'requests'}`;
          return (
            <g key={dayKey(point.date)}>
              <circle
                cx={x}
                cy={y}
                r="9"
                className="dash-chart-hit"
                tabIndex={0}
                aria-label={label}
                onPointerEnter={() => setActivePoint(index)}
                onFocus={() => setActivePoint(index)}
                onBlur={() => setActivePoint(null)}
              >
                <title>{label}</title>
              </circle>
              <circle cx={x} cy={y} r={activePoint === index ? 4.5 : 2.5} className="dash-point" />
            </g>
          );
        })}
      </svg>
      {selected && selectedCoordinate && (
        <div
          className="dash-chart-tooltip"
          style={{
            left: `${(selectedCoordinate[0] / width) * 100}%`,
            top: `${Math.max(17, (selectedCoordinate[1] / height) * 100)}%`,
            transform:
              activePoint === 0
                ? 'translate(0, calc(-100% - 9px))'
                : activePoint === points.length - 1
                  ? 'translate(-100%, calc(-100% - 9px))'
                  : undefined,
          }}
          role="status"
        >
          <span>{formatChartDate(selected.date, true)}</span>
          <strong>{formatNumber(selected.count)} {selected.count === 1 ? 'request' : 'requests'}</strong>
        </div>
      )}
    </div>
  );
}

export function DashboardPage({
  keys,
  projects,
  onNavigate,
  onCreate,
  onQuickstart,
  onCopyText,
}: DashboardPageProps) {
  const [userName, setUserName] = useState('');
  const [range, setRange] = useState<Range>(14);
  const [copied, setCopied] = useState(false);
  const [requestHistory, setRequestHistory] = useState<RequestLogRecord[]>([]);
  const [historyStatus, setHistoryStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    fetchMe()
      .then((user) => {
        if (active) setUserName(user?.name ?? '');
      })
      .catch(() => {
        /* The page works without the profile name. */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchLogs({ limit: 500 })
      .then((logs) => {
        if (!active) return;
        setRequestHistory(logs);
        setHistoryStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        setRequestHistory([]);
        setHistoryStatus('error');
      });
    return () => {
      active = false;
    };
  }, []);

  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  const totalRequests = useMemo(
    () => keys.reduce((sum, key) => sum + (key.requests30d ?? 0), 0),
    [keys],
  );
  const totalSpend = useMemo(() => keys.reduce((sum, key) => sum + (key.spend ?? 0), 0), [keys]);
  const importedProjects = useMemo(
    () => projects.filter((project) => project.imported).length,
    [projects],
  );

  const dailySeries = useMemo(() => dailyRequests(requestHistory, range), [requestHistory, range]);
  const rangeTotal = useMemo(() => dailySeries.reduce((sum, point) => sum + point.count, 0), [dailySeries]);

  const topKeys = useMemo(
    () =>
      keys
        .slice()
        .sort((a, b) => (b.requests30d ?? 0) - (a.requests30d ?? 0))
        .slice(0, 5),
    [keys],
  );

  const byProject = useMemo(() => {
    const totals = new Map<string, number>();
    keys.forEach((key) => {
      totals.set(key.projectId, (totals.get(key.projectId) ?? 0) + (key.requests30d ?? 0));
    });
    const rows = Array.from(totals.entries())
      .map(([projectId, requests]) => ({
        project: projectMap.get(projectId),
        requests,
      }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 5);
    const top = rows[0]?.requests ?? 1;
    return { rows, top: Math.max(top, 1) };
  }, [keys, projectMap]);

  const maxKeyRequests = useMemo(
    () => Math.max(topKeys[0]?.requests30d ?? 0, 1),
    [topKeys],
  );

  const snippet = useMemo(() => {
    const base = `${window.location.origin}/v1`;
    return `curl "${base}/chat/completions" \\
  -H "Authorization: Bearer $CLAUDE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "auto",
    "messages": [{ "role": "user", "content": "Explain how AI works in a few words" }]
  }'`;
  }, []);

  const handleCopySnippet = () => {
    onCopyText(snippet, 'Code snippet copied to clipboard');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const recent = requestHistory.slice(0, 8);

  return (
    <div className="page dash-page">
      <header className="page-header dash-header">
        <div>
          <p className="dash-kicker">Overview</p>
          <h1 className="page-title">{userName ? `Welcome back, ${userName}` : 'Dashboard'}</h1>
          <p className="page-subtitle">Usage, keys, and recent requests across your projects.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={onQuickstart}>
            <FileText size={17} strokeWidth={1.8} />
            API quickstart
          </button>
          <button type="button" className="btn btn-primary-soft" onClick={onCreate}>
            <Plus size={16} strokeWidth={1.9} />
            Create API key
          </button>
        </div>
      </header>

      <section className="panel dash-overview" aria-label="Key metrics">
        <div className="dash-primary-metric">
          <span className="dash-metric-label">Requests · 30d</span>
          <strong className="dash-primary-value">{formatNumber(totalRequests)}</strong>
          <span className="dash-metric-hint">All keys, all projects</span>
        </div>
        <div className="dash-secondary-metrics">
          <div className="dash-secondary-metric">
            <span className="dash-metric-label">API keys</span>
            <strong className="dash-secondary-value">{formatNumber(keys.length)}</strong>
            <span className="dash-metric-hint">Across {formatNumber(importedProjects)} imported projects</span>
          </div>
          <div className="dash-secondary-metric">
            <span className="dash-metric-label">Spend</span>
            <strong className="dash-secondary-value">{formatMoney(totalSpend)}</strong>
            <span className="dash-metric-hint">Current billing period</span>
          </div>
          <div className="dash-secondary-metric">
            <span className="dash-metric-label">Projects</span>
            <strong className="dash-secondary-value">{formatNumber(importedProjects)}</strong>
            <span className="dash-metric-hint">Of {formatNumber(projects.length)} total</span>
          </div>
        </div>
      </section>

      <div className="dash-grid">
        <section className="panel dash-chart-panel">
          <div className="panel-head dash-chart-head">
            <div>
              <h2>Request activity</h2>
              <p>Daily request counts from the request log.</p>
            </div>
            <div className="segmented" role="group" aria-label="Chart range">
              {RANGES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`segment${range === value ? ' is-active' : ''}`}
                  onClick={() => setRange(value)}
                  aria-pressed={range === value}
                >
                  {value}d
                </button>
              ))}
            </div>
          </div>
          <div className="dash-chart-total">
            <span className="dash-chart-value">{formatNumber(rangeTotal)}</span>
            <span className="dash-chart-caption">matching request logs · {range} days</span>
          </div>
          {historyStatus === 'loading' ? (
            <div className="dash-chart-state">Loading request history…</div>
          ) : historyStatus === 'error' ? (
            <div className="dash-chart-state">Request history is unavailable right now.</div>
          ) : requestHistory.length === 0 ? (
            <div className="dash-chart-state">No request history is available yet.</div>
          ) : (
            <>
              <RequestsChart points={dailySeries} range={range} />
              <p className="dash-chart-note">Chart includes up to 500 recent request records.</p>
            </>
          )}
        </section>

        <section className="panel dash-side">
          <div className="panel-head">
            <div>
              <h2>Top keys</h2>
              <p>By requests in the last 30 days.</p>
            </div>
            <button type="button" className="dash-link" onClick={() => onNavigate('keys')}>
              All keys
            </button>
          </div>
          {topKeys.length === 0 ? (
            <p className="dash-empty">No API keys yet.</p>
          ) : (
            <ul className="dash-list">
              {topKeys.map((key) => (
                <li className="dash-list-row" key={key.id}>
                  <div className="dash-list-main">
                    <span className="dash-list-name">{key.name}</span>
                    <span className="dash-list-sub">
                      {projectMap.get(key.projectId)?.name ?? 'Unknown project'}
                    </span>
                  </div>
                  <span className="dash-list-value">{formatNumber(key.requests30d ?? 0)}</span>
                  <span className="dash-bar" aria-hidden="true">
                    <span
                      className="dash-bar-fill"
                      style={{ width: `${Math.max(4, ((key.requests30d ?? 0) / maxKeyRequests) * 100)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="dash-grid dash-grid-recent">
        <section className="panel dash-recent-panel">
          <div className="panel-head">
            <div>
              <h2>Recent requests</h2>
              <p>The latest calls through the API.</p>
            </div>
            <button type="button" className="dash-link" onClick={() => onNavigate('usage')}>
              View usage
            </button>
          </div>
          <div className="table-scroll">
            <table className="data-table dash-recent-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Model</th>
                  <th>Key</th>
                  <th>Status</th>
                  <th className="dash-num">Latency</th>
                  <th className="dash-num">Tokens</th>
                </tr>
              </thead>
              <tbody>
                {recent.length === 0 ? (
                  <tr>
                    <td className="dash-empty-cell" colSpan={6}>
                      {historyStatus === 'loading'
                        ? 'Loading request records…'
                        : historyStatus === 'error'
                          ? 'Request records are unavailable right now.'
                          : 'No request records are available yet.'}
                    </td>
                  </tr>
                ) : (
                  recent.map((row) => (
                    <tr key={row.id}>
                      <td className="dash-mono">{formatLogTime(row.at)}</td>
                      <td>{row.model || '—'}</td>
                      <td>{row.keyName || '—'}</td>
                      <td>
                        <span className={`dash-status${row.status >= 400 ? ' is-error' : ''}`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="dash-num dash-mono">{formatNumber(row.latencyMs)} ms</td>
                      <td className="dash-num dash-mono">
                        {formatNumber(row.promptTokens + row.completionTokens)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel dash-side">
          <div className="panel-head">
            <div>
              <h2>Requests by project</h2>
              <p>Share of the last 30 days.</p>
            </div>
            <button type="button" className="dash-link" onClick={() => onNavigate('projects')}>
              Projects
            </button>
          </div>
          {byProject.rows.length === 0 ? (
            <p className="dash-empty">No project activity yet.</p>
          ) : (
            <ul className="dash-list">
              {byProject.rows.map((row) => (
                <li className="dash-list-row" key={row.project?.id ?? 'unknown'}>
                  <div className="dash-list-main">
                    <span className="dash-list-name">{row.project?.name ?? 'Unknown project'}</span>
                    <span className="dash-list-sub">
                      {row.project ? TIER_SHORT[row.project.tier] : ''}
                    </span>
                  </div>
                  <span className="dash-list-value">{formatNumber(row.requests)}</span>
                  <span className="dash-bar" aria-hidden="true">
                    <span
                      className="dash-bar-fill"
                      style={{ width: `${Math.max(4, (row.requests / byProject.top) * 100)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="panel dash-quickstart">
        <div className="panel-head">
          <div>
            <h2>Quickstart</h2>
            <p>
              Send an OpenAI-compatible request to this server. Replace{' '}
              <code>CLAUDE_API_KEY</code> with a key from your project.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopySnippet}>
            {copied ? <Check size={15} strokeWidth={1.9} /> : <Copy size={15} strokeWidth={1.8} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <pre className="code-block dash-code">{snippet}</pre>
      </section>

      <footer className="dash-foot">
        <span className="dash-foot-note">DΞL API · v1 · OpenAI-compatible</span>
        <div className="dash-foot-links">
          <button type="button" className="dash-link" onClick={() => onNavigate('keys')}>
            API keys
          </button>
          <button type="button" className="dash-link" onClick={() => onNavigate('usage')}>
            Usage
          </button>
          <button type="button" className="dash-link" onClick={() => onNavigate('billing')}>
            Billing
          </button>
          <button type="button" className="dash-link" onClick={onQuickstart}>
            Quickstart
          </button>
        </div>
      </footer>
    </div>
  );
}
