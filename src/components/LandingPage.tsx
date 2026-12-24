import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Layers3,
  Menu,
  X,
  Check,
  Copy,
  KeyRound,
  Plus,
  ScrollText,
  Terminal,
} from 'lucide-react';
import { Brand } from './Brand';
import { copyText } from '../utils';
import './landing.css';

interface LandingPageProps {
  onLogin: () => void;
}

type PreviewRange = '7d' | '14d' | '30d';

const PREVIEW_DATA: Record<PreviewRange, { requests: string; tokens: string; change: string }> = {
  '7d': { requests: '6,240', tokens: '4.1M', change: '+12%' },
  '14d': { requests: '12,480', tokens: '8.2M', change: '+18%' },
  '30d': { requests: '25,860', tokens: '16.7M', change: '+21%' },
};

const REQUEST_BARS: Record<PreviewRange, number[]> = {
  '7d': [34, 48, 42, 67, 54, 82, 71],
  '14d': [29, 42, 36, 56, 49, 39, 68, 59, 72, 64, 87, 75, 69, 92],
  '30d': [22, 35, 31, 48, 42, 37, 59, 52, 66, 58, 73, 68, 84, 74, 91],
};

function RequestBars({ range = '14d' }: { range?: PreviewRange }) {
  const values = REQUEST_BARS[range];
  const slot = 500 / values.length;
  const barWidth = Math.min(24, slot * 0.56);
  return (
    <svg className="land-bars" viewBox="0 0 520 136" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="rgba(161, 185, 219, 0.17)" strokeWidth="1">
        <line x1="0" y1="18" x2="520" y2="18" />
        <line x1="0" y1="50" x2="520" y2="50" />
        <line x1="0" y1="82" x2="520" y2="82" />
        <line x1="0" y1="114" x2="520" y2="114" />
      </g>
      {values.map((value, index) => {
        const height = 12 + (value / 100) * 88;
        const x = index * slot + (slot - barWidth) / 2;
        return (
          <rect
            key={`${range}-${index}`}
            x={x}
            y={114 - height}
            width={barWidth}
            height={height}
            fill={index === values.length - 1 ? '#91bdff' : '#397bd5'}
          />
        );
      })}
    </svg>
  );
}

const FEATURES = [
  {
    icon: KeyRound,
    kicker: 'Keys',
    title: 'One key for every project',
    text: 'Keep keys apart by project. Give each app and environment its own key, then copy or revoke it in one click.',
    points: ['Keys grouped by project', 'One-click copy and revoke', 'Clear status for each key'],
  },
  {
    icon: Terminal,
    kicker: 'Endpoint',
    title: 'OpenAI-compatible by design',
    text: 'Keep your OpenAI SDK and tools. Change the base URL and the key, and your existing code works.',
    points: ['POST /v1/chat/completions', 'Works with any OpenAI client', 'Claude model names and aliases'],
  },
  {
    icon: ScrollText,
    kicker: 'Visibility',
    title: 'Every request is visible',
    text: 'Open the request log to see the time, user, prompt, and response for each call your apps make.',
    points: ['Request log with prompts', 'Usage per key and project', 'Filter by user and time'],
  },
];

const MODELS = [
  {
    name: 'Claude Opus 5.6',
    id: 'claude-opus-5-6',
    tier: 'Opus',
    desc: 'The most capable model for hard tasks, long context, and complex code.',
  },
  {
    name: 'Claude Sonnet 5.6',
    id: 'claude-sonnet-5-6',
    tier: 'Sonnet',
    desc: 'The balanced choice for daily work: strong output at a fair speed.',
  },
  {
    name: 'Claude Fable 5.2',
    id: 'claude-fable-5-2',
    tier: 'Haiku',
    desc: 'The fast, light model for small jobs and high volume traffic.',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Sign in with Gmail',
    text: 'Press LOGIN and use your Gmail account. An administrator approves new accounts.',
  },
  {
    num: '02',
    title: 'Create an API key',
    text: 'Add a key to a project. Copy it, or send it as the Bearer token in each request.',
  },
  {
    num: '03',
    title: 'Send a request',
    text: 'Point your OpenAI client at /v1 and pick a Claude model. Each call shows up in the log.',
  },
];

const FAQ = [
  {
    q: 'What is DIL?',
    a: 'DIL is an OpenAI-compatible gateway for Claude models. One key and one endpoint serve all of your apps, and one dashboard shows every key, project, and request.',
  },
  {
    q: 'Can I use my existing OpenAI code?',
    a: 'Yes. Set the base URL to this server plus /v1, put your DIL API key in the Authorization header, and use a Claude model name. The route /v1/chat/completions uses the OpenAI request format.',
  },
  {
    q: 'How do I get an account?',
    a: 'Press LOGIN and sign in with a Gmail address. An administrator approves new accounts. After that you can create keys right away.',
  },
  {
    q: 'Where can I see my requests?',
    a: 'Open the dashboard. The request log shows the time, user, prompt, and response for each call. You can filter the log by user and by time.',
  },
];

type ModeId = 'ask' | 'code' | 'debug' | 'plan';

interface Mode {
  id: ModeId;
  label: string;
  model: string;
  prompt: string;
  text?: string;
  code?: string;
  steps?: string[];
  tokens: number;
  ms: number;
}

const MODES: Mode[] = [
  {
    id: 'ask',
    label: 'Ask',
    model: 'claude-sonnet-5-6',
    prompt: 'Summarize this customer review and list three next steps.',
    text: 'The reviewer likes the fast checkout and flags an unclear return policy. Next steps: add the return steps to the order page, show the return window in the cart, and link the policy in the order email.',
    tokens: 148,
    ms: 412,
  },
  {
    id: 'code',
    label: 'Code',
    model: 'claude-opus-5-6',
    prompt: 'Write a function that retries a failed fetch three times.',
    code: `async function retry(fn, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === tries - 1) throw err;
    }
  }
}`,
    tokens: 226,
    ms: 684,
  },
  {
    id: 'debug',
    label: 'Debug',
    model: 'claude-sonnet-5-6',
    prompt: 'Why does checkout.spec fail on CI?',
    text: 'The test reads the total before the price renders. Wait for the priceReady signal, then assert the total.',
    code: `- await page.click('Pay');
- expect(total).toBe('$42.00');
+ await page.click('Pay');
+ await priceReady();
+ expect(total).toBe('$42.00');`,
    tokens: 312,
    ms: 528,
  },
  {
    id: 'plan',
    label: 'Plan',
    model: 'claude-opus-5-6',
    prompt: 'Plan a rate limiter for our public API.',
    steps: [
      'Count requests for each key in memory.',
      'Allow 100 requests per minute per key.',
      'Return 429 with a Retry-After header when the limit is hit.',
      'Log every blocked call so the dashboard can show it.',
    ],
    tokens: 184,
    ms: 446,
  },
];

const QUICKSTART = `export DIL_BASE_URL="https://<your-host>/v1"
export DIL_API_KEY="sk-ant-..."

curl "$DIL_BASE_URL/chat/completions" \\
  -H "Authorization: Bearer $DIL_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "claude-opus-5-6",
    "messages": [{ "role": "user", "content": "Summarize this pull request." }]
  }'`;

export function LandingPage({ onLogin }: LandingPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<PreviewRange>('14d');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimer = useRef<number | undefined>(undefined);
  const [showBanner, setShowBanner] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState<ModeId>('ask');
  const active = MODES.find((item) => item.id === mode) ?? MODES[0];


  const preview = PREVIEW_DATA[range];

  useEffect(() => {
    const root = rootRef.current;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!root || !('IntersectionObserver' in window) || motion.matches) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('land-reveal-pending');
          entry.target.classList.add('land-revealed');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' });

    const items = root.querySelectorAll(
      '.land-section-head, .land-models-head, .land-feature, .land-model, .land-step, .land-split, .land-modes, .land-quickstart, .land-faq, .land-cta'
    );
    items.forEach((item) => {
      if (item.getBoundingClientRect().top > window.innerHeight) {
        item.classList.add('land-reveal-pending');
        observer.observe(item);
      }
    });
    const showAll = () => {
      if (!motion.matches) return;
      observer.disconnect();
      root.querySelectorAll('.land-reveal-pending').forEach((item) => item.classList.remove('land-reveal-pending'));
    };
    motion.addEventListener('change', showAll);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', showAll);
      root.querySelectorAll('.land-reveal-pending').forEach((item) => item.classList.remove('land-reveal-pending'));
    };
  }, []);

  useEffect(() => {
    const hero = rootRef.current?.querySelector<HTMLElement>('.land-hero');
    const canvas = rootRef.current?.querySelector<HTMLCanvasElement>('.land-dot-grid');
    if (!hero || !canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gap = 25;
    const hoverRadius = 90;
    const maxScale = 5.5;
    const trail: Array<{ x: number; y: number; time: number }> = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let rippleTimer: number | undefined;
    let pointer: { x: number; y: number } | null = null;
    let lastMove = 0;
    let rippleStart = performance.now() + 500;
    const rippleDuration = 2200;
    const ripplePause = 3000;

    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    const mix = (from: number, to: number, amount: number) => Math.round(from + (to - from) * amount);

    const draw = (now: number) => {
      frame = 0;
      context.clearRect(0, 0, width, height);

      const rippleElapsed = now - rippleStart;
      const rippleProgress = clamp(rippleElapsed / rippleDuration);
      const rippleActive = !reducedMotion && rippleElapsed >= 0 && rippleElapsed < rippleDuration;
      const rippleDistance = rippleProgress * Math.hypot(width / 2, height);
      const waveWidth = Math.max(46, Math.min(width, height) * 0.14);
      const trailFadeMs = 520;

      for (let y = 12; y < height; y += gap) {
        for (let x = 12; x < width; x += gap) {
          let influence = 0;

          if (!reducedMotion && pointer) {
            const distance = Math.hypot(x - pointer.x, y - pointer.y);
            const proximity = clamp(1 - distance / hoverRadius);
            influence = Math.pow(proximity, 1.45);
          }

          for (let index = 0; index < trail.length; index += 1) {
            const point = trail[index];
            const age = clamp((now - point.time) / trailFadeMs);
            const distance = Math.hypot(x - point.x, y - point.y);
            const proximity = clamp(1 - distance / (hoverRadius * 0.82));
            const trailStrength = Math.pow(proximity, 1.65) * (1 - age) * (0.42 - index * 0.025);
            influence = Math.max(influence, trailStrength);
          }

          let wave = 0;
          if (rippleActive) {
            const distance = Math.hypot(x - width / 2, y - height);
            const ringDistance = Math.abs(distance - rippleDistance);
            wave = Math.exp(-Math.pow(ringDistance / waveWidth, 2)) * (1 - rippleProgress * 0.22);
          }

          const energy = clamp(Math.max(influence, wave * 0.72));
          const radius = 1.05 * (1 + (maxScale - 1) * influence + wave * 0.7);
          const red = mix(66, 104, energy);
          const green = mix(101, 192, energy);
          const blue = mix(153, 255, energy);
          const alpha = 0.32 + energy * 0.68;

          context.beginPath();
          context.arc(x, y, radius, 0, Math.PI * 2);
          context.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
          context.fill();
        }
      }

      while (trail.length && now - trail[trail.length - 1].time > trailFadeMs) trail.pop();
      const pointerRecent = pointer !== null && now - lastMove < trailFadeMs;
      if (rippleActive || pointerRecent || trail.length) {
        frame = window.requestAnimationFrame(draw);
      } else if (!reducedMotion && rippleTimer === undefined) {
        const nextRippleDelay = rippleElapsed < 0
          ? -rippleElapsed
          : Math.max(0, ripplePause - (rippleElapsed - rippleDuration));
        rippleTimer = window.setTimeout(() => {
          rippleTimer = undefined;
          rippleStart = performance.now();
          scheduleDraw();
        }, nextRippleDelay);
      }
    };

    const scheduleDraw = () => {
      if (!frame) frame = window.requestAnimationFrame(draw);
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      scheduleDraw();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (reducedMotion || event.pointerType === 'touch') return;
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      const previous = trail[0];

      pointer = { x, y };
      lastMove = performance.now();
      if (!previous || Math.hypot(x - previous.x, y - previous.y) > 5) {
        trail.unshift({ x, y, time: lastMove });
        trail.splice(8);
      }
      scheduleDraw();
    };

    const onPointerLeave = () => {
      pointer = null;
      scheduleDraw();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    hero.addEventListener('pointermove', onPointerMove, { passive: true });
    hero.addEventListener('pointerleave', onPointerLeave);

    return () => {
      observer.disconnect();
      hero.removeEventListener('pointermove', onPointerMove);
      hero.removeEventListener('pointerleave', onPointerLeave);
      if (frame) window.cancelAnimationFrame(frame);
      if (rippleTimer !== undefined) window.clearTimeout(rippleTimer);
    };
  }, []);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  async function copyQuickstart() {
    const ok = await copyText(QUICKSTART);
    setCopyStatus(ok ? 'copied' : 'failed');
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyStatus('idle'), 2500);
  }

  return (
    <div className="land land-public" ref={rootRef}>
      {showBanner && (
        <div className="land-announcement">
          <span>New to DIL? Explore the API quickstart.</span>
          <a href="#how">Read quickstart <ArrowRight size={13} aria-hidden="true" /></a>
          <button type="button" aria-label="Dismiss announcement" onClick={() => setShowBanner(false)}><X size={16} /></button>
        </div>
      )}
      <header className="land-nav">
        <div className="land-nav-inner">
          <a className="land-nav-brand" href="#top" aria-label="DIL home">
            <Brand />
          </a>
          <nav id="land-section-nav" className={`land-nav-links${menuOpen ? ' is-open' : ''}`} aria-label="Page sections" onClick={() => setMenuOpen(false)}>
            <a href="#why">Why DIL</a>
            <a href="#models">Models</a>
            <a href="#product">Dashboard</a>
            <a href="#ai">Examples</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="land-nav-actions">
            <button type="button" className="land-btn land-btn-primary land-btn-mono" onClick={onLogin}>
              LOGIN
            </button>
            <button
              type="button"
              className="land-menu-toggle"
              aria-label={menuOpen ? 'Close section menu' : 'Open section menu'}
              aria-expanded={menuOpen}
              aria-controls="land-section-nav"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="land-hero">
          <div className="land-hero-bg" aria-hidden="true">
            <canvas className="land-dot-grid" aria-hidden="true" />
          </div>
          <div className="land-wrap land-hero-intro">
            <h1>Your Claude gateway,<br /><em>in one place.</em></h1>
            <p className="land-hero-sub">
              Connect your apps through an OpenAI-compatible endpoint.
              Organize project keys and see how your API is used.
            </p>
            <div className="land-hero-actions">
              <button type="button" className="land-btn land-btn-primary land-btn-lg" onClick={onLogin}>
                Get started <ArrowRight size={17} strokeWidth={2.2} />
              </button>
              <a className="land-btn land-btn-secondary land-btn-lg" href="#how">View quickstart</a>
            </div>
          </div>
        </section>

        <section className="land-wrap land-showcase" aria-label="Explore DIL">
          <div className="land-showcase-grid">
            <div className="land-hero-preview">
              <div className="land-window land-preview-window" aria-label="Example dashboard preview">
                <div className="land-window-bar">
                  <span className="land-dots" aria-hidden="true"><i /><i /><i /></span>
                  <span className="land-window-url">DIL / Overview</span>
                  <span className="land-preview-label">Preview</span>
                </div>
                <div className="land-preview-body">
                  <div className="land-preview-heading">
                    <div><p className="land-app-kicker">Workspace</p><h3>Overview</h3></div>
                    <div className="land-preview-period" role="group" aria-label="Preview time range">
                      {(['7d', '14d', '30d'] as const).map((item) => (
                        <button type="button" key={item} aria-pressed={range === item} onClick={() => setRange(item)}>{item}</button>
                      ))}
                    </div>
                  </div>
                  <div className="land-app-metrics">
                    <div className="land-metric"><span>Requests</span><strong>{preview.requests}</strong><em>{preview.change} growth</em></div>
                    <div className="land-metric"><span>Tokens</span><strong>{preview.tokens}</strong><em>In selected period</em></div>
                    <div className="land-metric"><span>Active keys</span><strong>6</strong><em>3 projects</em></div>
                  </div>
                  <div className="land-app-chart">
                    <div className="land-app-chart-head"><span>Requests over time</span><span>{range === '7d' ? '7 days' : range === '30d' ? '30 days' : '14 days'}</span></div>
                    <RequestBars range={range} />
                    <div className="land-chart-axis"><span>{range === '7d' ? '7 days ago' : range === '30d' ? '30 days ago' : '14 days ago'}</span><span>Today</span></div>
                  </div>
                  <div className="land-preview-projects">
                    <span>Projects</span>
                    <div><span><i /> web-app</span><small>3 keys</small></div>
                    <div><span><i /> mobile</span><small>2 keys</small></div>
                  </div>
                </div>
              </div>
            </div>
            <div className="land-showcase-aside">
              <article className="land-showcase-card">
                <span className="land-showcase-icon" aria-hidden="true"><Terminal size={23} /></span>
                <h2>Connect your client</h2>
                <p>Use your existing OpenAI SDK with the DIL endpoint.</p>
                <a href="#how">View quickstart <ArrowUpRight size={15} /></a>
              </article>
              <article className="land-showcase-card">
                <span className="land-showcase-icon" aria-hidden="true"><Layers3 size={23} /></span>
                <h2>Explore models</h2>
                <p>See the available Claude models and choose one per request.</p>
                <a href="#models">Browse models <ArrowUpRight size={15} /></a>
              </article>
            </div>
          </div>
        </section>

        {/* Stats */}
        <section className="land-wrap" aria-label="Platform numbers">
          <div className="land-stats">
            <div className="land-stat">
              <strong>3</strong>
              <span>Claude models on one key</span>
            </div>
            <div className="land-stat">
              <strong>1</strong>
              <span>OpenAI-compatible endpoint for every call</span>
            </div>
            <div className="land-stat">
              <strong>100%</strong>
              <span>Of requests logged, with prompt and response</span>
            </div>
          </div>
        </section>

        {/* Why */}
        <section className="land-wrap land-section" id="why" aria-labelledby="why-heading">
          <div className="land-section-head">
            <span className="land-pill">
              <span className="land-pill-dot" aria-hidden="true" />
              Why DIL
            </span>
            <h2 id="why-heading">What you can do with DIL</h2>
            <p>
              Manage project keys, connect your client, and review requests in one place.
            </p>
          </div>
          <div className="land-features">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article className="land-feature" key={feature.kicker}>
                  <span className="land-feature-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.8} />
                  </span>
                  <p className="land-feature-kicker">{feature.kicker}</p>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                  <ul>
                    {feature.points.map((point) => (
                      <li key={point}>
                        <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>

        {/* Models */}
        <section className="land-wrap land-models" id="models" aria-labelledby="models-heading">
          <div className="land-models-head">
            <p className="land-kicker">Available models</p>
            <h2 id="models-heading">Available Claude models</h2>
          </div>
          <div className="land-model-grid">
            {MODELS.map((model) => (
              <div className="land-model" key={model.id}>
                <div className="land-model-top">
                  <strong>{model.name}</strong>
                  <span className="land-model-tier">{model.tier}</span>
                </div>
                <code>{model.id}</code>
                <p className="land-model-desc">{model.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Use cases */}
        <section className="land-wrap land-section" id="ai" aria-labelledby="ai-heading">
          <div className="land-section-head">
            <span className="land-pill">
              <span className="land-pill-dot" aria-hidden="true" />
              Made for AI work
            </span>
            <h2 id="ai-heading">Example requests</h2>
            <p>
              Use the same key for every task. Pick the model per request, and each call shows
              up in the request log.
            </p>
          </div>

          <div className="land-window land-modes">
            <div className="land-window-bar">
              <span className="land-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="land-window-url">POST /v1/chat/completions</span>
              <span className="land-window-live">200 OK</span>
            </div>
            <div className="land-modes-tabs" role="tablist" aria-label="Example prompts">
              {MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === item.id}
                  className={`land-mode-tab${mode === item.id ? ' is-active' : ''}`}
                  onClick={() => setMode(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="land-modes-body" role="tabpanel" key={mode}>
              <div className="land-msg land-msg-user">
                <span className="land-msg-role">You</span>
                <p>{active.prompt}</p>
              </div>
              <div className="land-msg land-msg-ai">
                <span className="land-msg-role">Claude · {active.model}</span>
                {active.text && <p>{active.text}</p>}
                {active.code && <pre className="land-msg-code">{active.code}</pre>}
                {active.steps && (
                  <ul className="land-msg-list">
                    {active.steps.map((step, index) => (
                      <li key={step}>
                        <span>{index + 1}.</span>
                        {step}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="land-modes-meta">
                <span>{active.model}</span>
                <span>{active.tokens} tokens</span>
                <span>{active.ms} ms</span>
                <span>200 OK</span>
              </div>
            </div>
          </div>
        </section>

        {/* Product */}
        <section className="land-wrap land-section" id="product" aria-labelledby="product-heading">
          <div className="land-section-head">
            <span className="land-pill">
              <span className="land-pill-dot" aria-hidden="true" />
              Product
            </span>
            <h2 id="product-heading">Inside the dashboard</h2>
            <p>
              No extra tools to wire up. Open the dashboard after you sign in and see keys and
              traffic in one place.
            </p>
          </div>

          <div className="land-split">
            <div className="land-split-copy">
              <p className="land-kicker">Usage</p>
              <h3>Watch traffic as it happens.</h3>
              <p>
                Review recent calls by project, model, and token count. Open a request to inspect
                the prompt, response, and timing.
              </p>
              <ul className="land-split-list">
                <li>
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  Request count, tokens, and active keys at a glance
                </li>
                <li>
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  Recent requests with time, user, prompt, and response
                </li>
                <li>
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  Filter the log by user and time range
                </li>
              </ul>
            </div>
            <div className="land-window land-window-plain" aria-hidden="true">
              <div className="land-window-bar">
                <span className="land-dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="land-window-url">app.dil.dev/usage</span>
                <span className="land-window-live">14 days</span>
              </div>
              <div className="land-usage">
                <div className="land-usage-head">
                  <div>
                    <p className="land-app-kicker">Requests</p>
                    <strong className="land-usage-value">12,480</strong>
                  </div>
                  <div className="land-usage-summary">
                    <span>14 day window</span>
                    <strong>+18% <i>vs prior period</i></strong>
                  </div>
                </div>
                <div className="land-request-table">
                  <div className="land-request-row is-heading">
                    <span>Time</span><span>Project</span><span>Model</span><span>Tokens</span>
                  </div>
                  {[
                    ['14:32', 'web-app', 'sonnet-5-6', '1,204'],
                    ['14:28', 'mobile', 'opus-5-6', '846'],
                    ['14:21', 'web-app', 'sonnet-5-6', '328'],
                    ['14:14', 'internal', 'fable-5-2', '96'],
                  ].map(([time, project, model, tokens]) => (
                    <div className="land-request-row" key={`${time}-${project}`}>
                      <span className="land-request-time">{time}</span>
                      <span className="land-request-project"><i />{project}</span>
                      <code>{model}</code>
                      <span className="land-request-tokens">{tokens}</span>
                    </div>
                  ))}
                </div>
                <div className="land-request-foot"><span>4 recent calls</span><span>All systems operational</span></div>
              </div>
            </div>
          </div>

          <div className="land-split is-flipped">
            <div className="land-split-copy">
              <p className="land-kicker">API keys</p>
              <h3>Keys that stay organized.</h3>
              <p>
                Group keys by project, give each one a clear name, and cut off access the moment a
                key is no longer needed.
              </p>
              <ul className="land-split-list">
                <li>
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  One project for every app or environment
                </li>
                <li>
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  Copy a key in one click
                </li>
                <li>
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  Revoke a key and block it at once
                </li>
              </ul>
            </div>
            <div className="land-window land-window-plain" aria-hidden="true">
              <div className="land-window-bar">
                <span className="land-dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="land-window-url">app.dil.dev/api-keys</span>
                <span className="land-window-live">6 active</span>
              </div>
              <div className="land-keys">
                <div className="land-keys-head">
                  <span>API Keys</span>
                  <span className="land-btn land-btn-primary land-app-new">
                    <Plus size={13} strokeWidth={2.4} />
                    New key
                  </span>
                </div>
                {[
                  { name: 'web-app · production', tail: 'sk-ant-••••••••4f2a', project: 'web-app' },
                  { name: 'web-app · staging', tail: 'sk-ant-••••••••91c7', project: 'web-app' },
                  { name: 'mobile · release', tail: 'sk-ant-••••••••2b0e', project: 'mobile' },
                  { name: 'internal-tools', tail: 'sk-ant-••••••••d63a', project: 'internal-tools' },
                ].map((row) => (
                  <div className="land-keyrow" key={row.name}>
                    <div className="land-keyrow-main">
                      <strong>{row.name}</strong>
                      <code>{row.tail}</code>
                    </div>
                    <div className="land-keyrow-side">
                      <span className="land-keyrow-project">{row.project}</span>
                      <span className="land-chip">Active</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="land-wrap land-section" id="how" aria-labelledby="how-heading">
          <div className="land-section-head">
            <span className="land-pill">
              <span className="land-pill-dot" aria-hidden="true" />
              Get started
            </span>
            <h2 id="how-heading">Send your first request</h2>
            <p>Sign in, create a key, and connect your client.</p>
          </div>
          <ol className="land-steps">
            {STEPS.map((step) => (
              <li className="land-step" key={step.num}>
                <span className="land-step-num">{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="land-window land-quickstart">
            <div className="land-window-bar">
              <span className="land-dots">
                <i />
                <i />
                <i />
              </span>
              <span className="land-window-url">Quickstart · terminal</span>
              <button type="button" className="land-copy-button" onClick={copyQuickstart}>
                <Copy size={13} aria-hidden="true" /> {copyStatus === 'copied' ? 'Copied' : copyStatus === 'failed' ? 'Copy failed' : 'Copy'}
              </button>
              <span className="land-sr-only" role="status">{copyStatus === 'copied' ? 'Quickstart copied' : copyStatus === 'failed' ? 'Unable to copy quickstart' : ''}</span>
            </div>
            <pre className="land-quickstart-code">{QUICKSTART}</pre>
          </div>
        </section>

        {/* FAQ */}
        <section className="land-wrap land-section" id="faq" aria-labelledby="faq-heading">
          <div className="land-section-head">
            <span className="land-pill">
              <span className="land-pill-dot" aria-hidden="true" />
              FAQ
            </span>
            <h2 id="faq-heading">Frequently asked questions</h2>
          </div>
          <div className="land-faq">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>
                  {item.q}
                  <span className="land-faq-icon" aria-hidden="true">
                    <Plus size={15} strokeWidth={2.2} />
                  </span>
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="land-wrap land-cta" aria-labelledby="cta-heading">
          <h2 id="cta-heading">Ready to get started?</h2>
          <p>Sign in with Gmail and create your first key in a minute.</p>
          <div className="land-cta-actions">
            <button type="button" className="land-btn land-btn-primary land-btn-lg" onClick={onLogin}>
              LOGIN
              <ArrowRight size={17} strokeWidth={2.2} />
            </button>
            <a className="land-btn land-btn-secondary land-btn-lg" href="#why">
              Why DIL
            </a>
          </div>
        </section>
      </main>

      <footer className="land-footer">
        <div className="land-footer-inner">
          <div className="land-foot-brand">
            <Brand />
            <p>
              One OpenAI-compatible endpoint for Claude models. Keys, projects, and every request
              in one dashboard.
            </p>
          </div>
          <div className="land-foot-col">
            <h4>Product</h4>
            <ul>
              <li>
                <a href="#why">Why DIL</a>
              </li>
              <li>
                <a href="#product">Dashboard</a>
              </li>
              <li>
                <a href="#how">Quickstart</a>
              </li>
              <li>
                <a href="#faq">FAQ</a>
              </li>
            </ul>
          </div>
          <div className="land-foot-col">
            <h4>Account</h4>
            <ul>
              <li>
                <button type="button" onClick={onLogin}>
                  Log in
                </button>
              </li>
              <li>
                <button type="button" onClick={onLogin}>
                  Create account
                </button>
              </li>
              <li>
                <a href="#how">API endpoint</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="land-foot-bottom">
          <span>© 2026 DIL</span>
          <span>OpenAI-compatible · /v1/chat/completions</span>
        </div>
      </footer>
    </div>
  );
}
