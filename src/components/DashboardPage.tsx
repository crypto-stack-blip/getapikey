import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileText, Plus } from 'lucide-react';
import { requestLogs, TIER_SHORT } from '../data';
import { fetchMe } from '../lib/proxyApi';
import type { ApiKey, Project } from '../types';
import { formatMoney, formatNumber, seriesFor } from '../utils';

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

function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nf * exp;
}

function compact(value: number): string {
  if (value >= 1000) {
    const k = value / 1000;
    return `${k >= 10 ? Math.round(k) : k.toFixed(1)}k`;
  }
  return String(Math.round(value));
}

function smoothPath(points: [number, number][]): string {
  if (points.length < 2) return '';
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function dayLabel(offsetFromToday: number): string {
  if (offsetFromToday === 0) return 'Today';
  const date = new Date();
  date.setDate(date.getDate() - offsetFromToday);
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
}

function RequestsChart({ values, range }: { values: number[]; range: Range }) {
  const width = 680;
  const height = 236;
  const padL = 46;
  const padR = 10;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const baseY = padT + innerH;

  const max = niceCeil(Math.max(...values, 1));
  const step = innerW / Math.max(values.length - 1, 1);
  const points: [number, number][] = values.map((value, index) => [
    padL + index * step,
    padT + innerH - (value / max) * innerH,
  ]);

  const line = smoothPath(points);
  const last = points[points.length - 1];
  const area = `${line} L ${last[0].toFixed(1)} ${baseY} L ${padL} ${baseY} Z`;
  const ticks = [0, max / 3, (max * 2) / 3, max];
  const midIndex = Math.floor((values.length - 1) / 2);

  return (
    <svg
      className="dash-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Requests per day over the last ${range} days`}
    >
      {ticks.map((tick) => {
        const y = padT + innerH - (tick / max) * innerH;
        return (
          <g key={tick}>
            <line x1={padL} x2={width - padR} y1={y} y2={y} className="dash-grid-line" />
            <text x={padL - 10} y={y + 3.5} textAnchor="end" className="dash-axis-text">
              {compact(tick)}
            </text>
          </g>
        );
      })}

      <path d={area} className="dash-area" />
      <path d={line} className="dash-line" />

      <line x1={last[0]} x2={last[0]} y1={last[1]} y2={baseY} className="dash-cursor-line" />
      <circle cx={last[0]} cy={last[1]} r="3.5" className="dash-point" />

      <text x={padL} y={height - 8} textAnchor="start" className="dash-axis-text">
        {dayLabel(range - 1)}
      </text>
      <text x={padL + midIndex * step} y={height - 8} textAnchor="middle" className="dash-axis-text">
        {dayLabel(range - 1 - midIndex)}
      </text>
      <text x={width - padR} y={height - 8} textAnchor="end" className="dash-axis-text">
        Today
      </text>
    </svg>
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

  const series = useMemo(() => {
    const perDay = totalRequests / 30;
    const shape = seriesFor(`dash-${range}-${totalRequests}`, range, 22, 100);
    return shape.map((value) => Math.round((value / 60) * perDay));
  }, [range, totalRequests]);

  const rangeTotal = useMemo(() => series.reduce((sum, value) => sum + value, 0), [series]);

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

  const recent = requestLogs.slice(0, 8);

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

      <section className="panel dash-metrics" aria-label="Key metrics">
        <div className="dash-metric">
          <span className="dash-metric-label">API keys</span>
          <span className="dash-metric-value">{formatNumber(keys.length)}</span>
          <span className="dash-metric-hint">Across {formatNumber(importedProjects)} imported projects</span>
        </div>
        <div className="dash-metric">
          <span className="dash-metric-label">Requests · 30d</span>
          <span className="dash-metric-value">{formatNumber(totalRequests)}</span>
          <span className="dash-metric-hint">All keys, all projects</span>
        </div>
        <div className="dash-metric">
          <span className="dash-metric-label">Spend</span>
          <span className="dash-metric-value">{formatMoney(totalSpend)}</span>
          <span className="dash-metric-hint">Current billing period</span>
        </div>
        <div className="dash-metric">
          <span className="dash-metric-label">Projects</span>
          <span className="dash-metric-value">{formatNumber(importedProjects)}</span>
          <span className="dash-metric-hint">Of {formatNumber(projects.length)} total</span>
        </div>
      </section>

      <div className="dash-grid">
        <section className="panel dash-chart-panel">
          <div className="panel-head dash-chart-head">
            <div>
              <h2>Requests</h2>
              <p>Daily requests across all keys.</p>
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
            <span className="dash-chart-caption">requests in the last {range} days</span>
          </div>
          <RequestsChart values={series} range={range} />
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
                {recent.map((row) => (
                  <tr key={row.id}>
                    <td className="dash-mono">{row.time}</td>
                    <td>{row.model}</td>
                    <td>{row.key}</td>
                    <td>
                      <span className={`dash-status${row.status >= 400 ? ' is-error' : ''}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="dash-num dash-mono">{row.latency} ms</td>
                    <td className="dash-num dash-mono">{row.tokens}</td>
                  </tr>
                ))}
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
        <span className="dash-foot-note">DIL API · v1 · OpenAI-compatible</span>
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
