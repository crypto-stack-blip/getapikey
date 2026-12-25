(() => {
  const one = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const setText = (selector, value, index = 0) => {
    const element = all(selector)[index];
    if (element) element.textContent = value;
    return element;
  };
  const setWordmark = (selector) => {
    const element = one(selector);
    if (element) {
      element.innerHTML = '<span class="dil-wordmark-letter" aria-hidden="true">D</span><span class="dil-wordmark-xi" aria-hidden="true">Ξ</span><span class="dil-wordmark-letter" aria-hidden="true">L</span>';
      element.setAttribute('aria-label', 'DΞL');
      element.setAttribute('role', 'img');
    }
    return element;
  };
  const setLink = (element, href, label, target = '') => {
    if (!element) return;
    element.href = href;
    if (label) {
      const labelNode = element.querySelector(':scope > .nav__cta__label, :scope > .nav__dl-label, :scope > .dd__label, :scope > .dd__btn-label, :scope > .dd__btn__label, :scope > span:not([aria-hidden="true"])');
      if (labelNode) labelNode.textContent = label;
      else {
        [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).forEach((node) => node.remove());
        element.appendChild(document.createTextNode(label));
      }
    }
    if (target) element.target = target;
    else element.removeAttribute('target');
  };
  const googleSignInPath = '/api/auth/google/start?intent=signin';
  const importIcon = (link, iconPath, size) => {
    const svg = link && one('svg', link);
    if (!svg) return;
    const icon = document.createElement('img');
    icon.src = iconPath;
    icon.width = size;
    icon.height = size;
    icon.alt = '';
    icon.setAttribute('aria-hidden', 'true');
    icon.style.cssText = `display:block;width:${size}px;height:${size}px;filter:brightness(0) invert(1)`;
    svg.replaceWith(icon);
  };

  document.title = 'DΞL · Claude API Gateway';
  const description = one('meta[name="description"]');
  if (description) description.content = 'Use DΞL to route OpenAI-compatible chat requests through project API keys, with provider selection and request history in one dashboard.';
  const ogTitle = one('meta[property="og:title"]');
  if (ogTitle) ogTitle.content = 'DΞL · Claude API Gateway';
  const ogDescription = one('meta[property="og:description"]');
  if (ogDescription) ogDescription.content = 'A single API for model access, project keys and request visibility.';
  const favicon = one('link[rel="icon"]');
  if (favicon) favicon.href = '/logo256.png?rev=2';

  // Keep the reference page's original composition and classes; replace its product identity.
  const brand = one('.nav__brand');
  setLink(brand, '/', '');
  if (brand) brand.setAttribute('aria-label', 'DΞL home');
  const brandImage = one('.nav__brand .nav__logo');
  if (brandImage) {
    brandImage.src = '/logo256.png?rev=2';
    brandImage.removeAttribute('srcset');
    brandImage.alt = 'DΞL logo';
  }
  setWordmark('.nav__word');
  const wordmarkStyle = document.createElement('style');
  wordmarkStyle.textContent = `
    @font-face {
      font-family: "Fraunces";
      font-style: italic;
      font-weight: 100 900;
      font-display: swap;
      src: url("/fonts/fraunces-italic-variable.ttf") format("truetype");
    }
    .nav__word, .footer__word {
      font-family: "Fraunces", Georgia, serif;
      font-weight: 700;
      font-style: italic;
      letter-spacing: -.055em;
      line-height: .95;
      font-optical-sizing: none;
      font-variation-settings: "SOFT" 80, "WONK" 1, "opsz" 52, "wght" 700;
    }
    .dil-wordmark-letter { display: inline-block; }
    .nav__word .dil-wordmark-xi, .footer__word .dil-wordmark-xi {
      display: inline-block;
      margin-inline: .055em;
      color: #8fc3ff;
      font-family: inherit;
      font-size: .96em;
      font-weight: 760;
      font-style: italic;
      letter-spacing: -.055em;
      line-height: 1;
      font-variation-settings: "SOFT" 80, "WONK" 1, "opsz" 52, "wght" 760;
    }
    .dil-video-trigger {
      position: relative;
      display: block;
      width: 100%;
      padding: 0;
      overflow: hidden;
      border: 1px solid var(--border-strong);
      border-radius: 16px;
      background: #090d15;
      color: inherit;
      cursor: zoom-in;
      box-shadow: 0 0 0 8px #2f6bff0f, 0 40px 90px -20px #000000b3;
    }
    .dil-video-expand-hint {
      position: absolute;
      right: 14px;
      bottom: 14px;
      padding: 7px 10px;
      border: 1px solid #35415a;
      border-radius: 6px;
      background: #0c111b;
      color: #e8eef9;
      font: 600 12px/1 var(--font);
      pointer-events: none;
    }
    .dil-video-trigger:focus-visible, .dil-video-close:focus-visible {
      outline: 2px solid #8fc3ff;
      outline-offset: 4px;
    }
    .dil-video-preview { display: block; width: 100%; height: auto; background: #090d15; }
    .dil-video-dialog {
      position: fixed;
      width: min(94vw, 1480px);
      max-width: none;
      max-height: 94vh;
      margin: auto;
      padding: 14px;
      overflow: visible;
      border: 1px solid #33415a;
      border-radius: 16px;
      background: #0c111b;
      color: #f3f6fc;
      box-shadow: 0 24px 80px #000b;
    }
    .dil-video-dialog::backdrop { background: #050811e8; }
    .dil-video-expanded { display: block; width: 100%; max-height: calc(94vh - 28px); object-fit: contain; background: #06080d; }
    .dil-video-close {
      position: absolute;
      z-index: 1;
      top: 22px;
      right: 22px;
      display: grid;
      width: 38px;
      height: 38px;
      place-items: center;
      border: 1px solid #ffffff35;
      border-radius: 8px;
      background: #090d15e8;
      color: #fff;
      font: 24px/1 var(--font);
      cursor: pointer;
    }
    @media (max-width: 560px) {
      .dil-video-trigger { border-radius: 10px; }
      .dil-video-dialog { width: 96vw; padding: 8px; border-radius: 10px; }
      .dil-video-expanded { max-height: calc(94vh - 16px); }
    }
  `;
  document.head.appendChild(wordmarkStyle);

  const desktopLinks = all('.nav__links a');
  [['#features', 'Platform'], ['#integrations', 'Providers'], ['#faq', 'API guide']].forEach(([href, label], i) => setLink(desktopLinks[i], href, label));
  const mobileLinks = all('.nav__m-links a');
  const mobileLabels = [[googleSignInPath, 'Sign in'], ['#features', 'Platform'], ['#integrations', 'Providers'], ['#faq', 'API guide'], ['#quickstart', 'Quickstart']];
  mobileLinks.forEach((link, i) => setLink(link, ...(mobileLabels[i] || ['#quickstart', 'Quickstart']), i === 0 ? '_top' : ''));

  const signInLinks = [...all('.nav__cta--dl'), ...all('.nav__m-link--dl')];
  signInLinks.forEach((link) => setLink(link, googleSignInPath, 'Sign in', '_top'));
  const googleMark = '<path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>';
  all('.nav__cta--dl svg, .dd__btn [data-ic="win"] svg').forEach((svg) => {
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.innerHTML = googleMark;
  });
  const docsLink = one('.nav__cta--docs');
  setLink(docsLink, '#faq', 'API guide');
  if (docsLink) docsLink.removeAttribute('target');
  importIcon(docsLink, '/dil-icons/file-text.svg', 24);
  const headerUtilities = all('.nav__cta--icon').filter((link) => !link.classList.contains('nav__burger'));
  const utilityItems = [
    ['#quickstart', 'API quickstart', '/dil-icons/code-xml.svg'],
    ['#integrations', 'Provider connections', '/dil-icons/layers.svg'],
  ];
  headerUtilities.forEach((link, i) => {
    const [href, label, iconPath] = utilityItems[i] || utilityItems[0];
    setLink(link, href, '');
    link.removeAttribute('data-ev');
    link.setAttribute('aria-label', label);
    importIcon(link, iconPath, 24);
  });
  all('.nav__m-social a').forEach((link) => {
    setLink(link, '#integrations', 'DΞL providers');
    link.removeAttribute('target');
  });

  one('.hero__badges')?.remove();
  const heroTitle = one('.hero__title');
  if (heroTitle) {
    heroTitle.innerHTML = '<span>A single API</span><br>for model access';
    heroTitle.style.fontFamily = 'var(--font)';
    heroTitle.style.fontWeight = '700';
    heroTitle.style.letterSpacing = '-.035em';
    heroTitle.style.lineHeight = '1.08';
    heroTitle.style.textTransform = 'none';
  }
  const heroSub = one('.hero__sub');
  if (heroSub) heroSub.innerHTML = 'Route chat requests through a <strong>DΞL project key</strong>. Choose a model per request, then review usage and request history in your dashboard.';

  const heroInstall = one('.hero__install');
  if (heroInstall) heroInstall.id = 'quickstart';
  all('.dd__cli').forEach((item) => item.remove());
  all('.dd__btn').forEach((link) => {
    setLink(link, googleSignInPath, 'Sign in with Google', '_top');
    setText('.dd__label', 'Sign in with Google', all('.dd__btn').indexOf(link));
  });
  const heroImage = one('.hero__app');
  if (heroImage) {
    const videoPath = '/atomic-agent-reference/dil-media/Claude_API_key_setup_edited.mp4';
    const makeVideo = (expanded = false) => {
      const video = document.createElement('video');
      video.className = expanded ? 'dil-video-expanded' : 'dil-video-preview';
      video.src = videoPath;
      video.poster = '/atomic-agent-reference/dil-media/dil-overview.svg';
      video.width = 1328;
      video.height = 720;
      video.autoplay = true;
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.setAttribute('aria-label', 'DΞL API key setup video');
      if (expanded) video.controls = true;
      return video;
    };

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'dil-video-trigger';
    trigger.setAttribute('aria-label', 'Expand the DΞL API key setup video');
    const preview = makeVideo();
    const expandHint = document.createElement('span');
    expandHint.className = 'dil-video-expand-hint';
    expandHint.textContent = 'Expand video';
    trigger.append(preview, expandHint);
    heroImage.replaceWith(trigger);
    preview.play().catch(() => {});

    trigger.addEventListener('click', () => {
      preview.pause();
      const dialog = document.createElement('dialog');
      dialog.className = 'dil-video-dialog';
      dialog.setAttribute('aria-label', 'DΞL API key setup video');
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'dil-video-close';
      close.setAttribute('aria-label', 'Close expanded video');
      close.textContent = '×';
      const expanded = makeVideo(true);
      const playhead = preview.currentTime;
      expanded.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(playhead) && playhead > 0 && playhead < expanded.duration) {
          expanded.currentTime = playhead;
        }
      }, { once: true });
      dialog.append(close, expanded);
      close.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
      dialog.addEventListener('close', () => {
        expanded.pause();
        dialog.remove();
        trigger.focus();
        preview.play().catch(() => {});
      }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
      expanded.play().catch(() => {});
    });
  }

  // Replace the borrowed benchmark with verifiable details about the DΞL request path.
  const benchLines = all('.bench-head__line');
  if (benchLines[0]) benchLines[0].textContent = 'DΞL API';
  if (benchLines[1]) benchLines[1].textContent = 'Gateway';
  const benchVs = one('.bench-head__vs');
  if (benchVs) benchVs.remove();
  setText('.bench-head__caption', 'One OpenAI-compatible endpoint for provider-backed model requests.');
  setText('.bench-rows__metric', 'Request path · project key to provider');
  const browNames = all('.brow__name');
  if (browNames[0]) browNames[0].textContent = 'Chat completions';
  if (browNames[1]) browNames[1].textContent = 'Request history';
  const browLogos = all('.brow__logo');
  browLogos.forEach((img) => {
    img.src = '/logo256.png?rev=2';
    img.removeAttribute('srcset');
    img.alt = 'DΞL';
  });
  const pct = all('.brow__pct');
  if (pct[0]) { pct[0].textContent = 'POST'; pct[0].removeAttribute('data-countup'); pct[0].removeAttribute('data-suffix'); }
  if (pct[1]) { pct[1].textContent = 'LOG'; pct[1].removeAttribute('data-countup'); pct[1].removeAttribute('data-suffix'); }
  const tickBadges = all('.tick-badge');
  if (tickBadges[0]) tickBadges[0].textContent = 'API';
  if (tickBadges[1]) tickBadges[1].textContent = 'LOG';
  setLink(one('.run-agent-wrap--benchmark .run-agent'), '#quickstart', 'View API quickstart');
  setLink(one('.run-agent-wrap:not(.run-agent-wrap--benchmark) .run-agent:not(.run-agent--gh)'), googleSignInPath, 'DΞL dashboard', '_top');
  one('.run-agent--gh')?.remove();
  const statNums = all('.bstat__num');
  const statLabels = all('.bstat__label');
  const statDescs = all('.bstat__desc');
  [['1', 'API endpoint', 'Send chat completions to POST /v1/chat/completions.'], ['6', 'Provider types', 'Claude, OpenAI, Anthropic, OpenRouter, Groq and xAI.'], ['Per call', 'Request record', 'History includes model, status, tokens, latency, prompt and response.']].forEach(([num, label, desc], i) => {
    if (statNums[i]) { statNums[i].textContent = num; statNums[i].removeAttribute('data-countup'); statNums[i].removeAttribute('data-suffix'); }
    if (statLabels[i]) statLabels[i].textContent = label;
    if (statDescs[i]) statDescs[i].textContent = desc;
  });

  setText('.how__title', 'How a request moves');
  setText('.how__sub', 'A project key selects the provider connection. DΞL records the request and response for review.');
  const steps = [
    ['Send a request', 'Use the OpenAI-compatible chat completions endpoint with a key created in your DΞL project.'],
    ['Choose a model', 'Set a model in the request. The model "auto" uses the provider paired with that key.'],
    ['Route through DΞL', 'DΞL validates the project key and forwards the request to its paired provider.'],
    ['Review the record', 'See request status, model, token counts, latency, prompt and response in the dashboard.'],
  ];
  all('.step').forEach((step, i) => {
    if (steps[i]) {
      setText('.step__title', steps[i][0], i);
      setText('.step__body', steps[i][1], i);
    }
  });
  setText('.callstrip__title', 'Need an API key?');
  setText('.callstrip__sub', 'Sign in with Google to open your DΞL dashboard.');
  setLink(one('.callstrip__btn'), googleSignInPath, 'Sign in', '_top');

  setText('.whyfast__title', 'Built for API work');
  setText('.whyfast__sub', 'Project keys, provider routing and request visibility in one place.');
  const featureTags = ['PROJECT KEYS', 'MODEL ROUTING', 'REQUEST HISTORY', 'USAGE', 'PROJECTS'];
  const featureBodies = [
    'Create, group, copy, rename and revoke API keys for your projects.',
    'Pair a project key with a provider connection and choose the model per request.',
    'Review request status, model, token counts, latency, prompt and response.',
    'Track request volume, models and spend from the usage pages.',
    'Import projects and manage the keys associated with each workspace.',
  ];
  all('.cell__tag').forEach((item, i) => { if (featureTags[i]) item.textContent = featureTags[i]; });
  all('.cell__body').forEach((item, i) => { if (featureBodies[i]) item.textContent = featureBodies[i]; });
  all('.cell__more').forEach((link) => setLink(link, '#quickstart', 'View API quickstart'));
  const codeLines = all('.code__ln');
  const codeCopy = [
    'key      sk-••••••••••••••••••••',
    'project  web-app',
    'provider Anthropic',
    'model    auto',
    'scope    project key',
    'endpoint POST /v1/chat/completions',
    'format   OpenAI-compatible',
    'model    selected per request',
    'messages role + content',
    'tokens   prompt count',
    'tokens   completion count',
    'status   response code',
    'latency  recorded in history',
    'projects imported or created',
    'group    keys by project',
    'keys     create · copy · revoke',
  ];
  codeLines.forEach((line, i) => { if (codeCopy[i]) line.textContent = codeCopy[i]; });

  // Provider names below are the supported IDs in the current server implementation.
  setText('.integrations__title', 'Provider connections');
  setText('.integrations__sub', 'DΞL accepts provider keys for Claude, OpenAI, Anthropic, OpenRouter, Groq and xAI.');
  setLink(one('.integrations__partner'), '#quickstart', 'See the API format');
  setText('.integrations__partner', 'See the API format');
  const providerAssets = {
    OpenAI: '/atomic-agent-reference/Atomic%20Agent_%20Local%20AI%20Agent%20for%20Mac,%20Windows%20and%20Linux_files/OpenAI.w1buDbhK.svg',
    Anthropic: '/atomic-agent-reference/Atomic%20Agent_%20Local%20AI%20Agent%20for%20Mac,%20Windows%20and%20Linux_files/Anthropic.DDcAxYL5.svg',
    Claude: '/atomic-agent-reference/Atomic%20Agent_%20Local%20AI%20Agent%20for%20Mac,%20Windows%20and%20Linux_files/Anthropic.DDcAxYL5.svg',
    Gemini: '/atomic-agent-reference/Atomic%20Agent_%20Local%20AI%20Agent%20for%20Mac,%20Windows%20and%20Linux_files/Gemini.C71gniiw.svg',
    OpenRouter: '/atomic-agent-reference/Atomic%20Agent_%20Local%20AI%20Agent%20for%20Mac,%20Windows%20and%20Linux_files/Openrouter.ewXGmlnU.svg',
    Groq: '/atomic-agent-reference/dil-media/provider-groq.svg?v=2',
    'xAI': '/atomic-agent-reference/dil-media/provider-xai.svg',
    DΞL: '/logo256.png?rev=2',
  };
  const providerNames = ['Claude', 'OpenAI', 'Anthropic', 'OpenRouter', 'Groq', 'xAI'];
  const updateProviderTiles = (selector) => all(selector).forEach((img, i) => {
    const name = providerNames[i % providerNames.length];
    img.src = providerAssets[name];
    img.removeAttribute('srcset');
    img.alt = `${name} provider`;
    img.title = name;
  });
  updateProviderTiles('#integrations .tile__logo');

  const useCases = [
    ['Create a project key', 'project → key', 'Create a key for a project, then use it as the bearer token in an OpenAI-compatible request.', 'New key', 'Project · web-app', 'Provider · Anthropic', 'Key · sk-••••••••••', 'Key ready to use', 'Create and manage project-scoped API keys.'],
    ['Route a chat request', 'key → provider', 'Choose a model for each request. The "auto" model uses the provider connection paired with the key.', 'Request', 'POST /v1/chat/completions', 'model · auto', 'key · project token', 'Response returned', 'Send requests through the DΞL compatible endpoint.'],
    ['Review request history', 'request → record', 'Inspect the request result and available usage details from the dashboard.', 'Recent request', 'model · auto', 'status · 200 OK', 'tokens · prompt / completion', 'Request recorded', 'Review model, status, usage and response details.'],
    ['Compare project usage', 'project → usage', 'See request activity and spend across projects and keys from the usage pages.', 'Usage', 'Project · web-app', 'Requests · selected range', 'Spend · selected range', 'Usage view', 'Explore requests, models and spend by project.'],
  ];
  setText('.uc__title', 'The request lifecycle');
  all('.uc__tab').forEach((tab, i) => {
    const data = useCases[i]; if (!data) return;
    setText('.uc__tab-title', data[0], i);
    setText('.uc__tab-sub', data[1], i);
    setText('.uc__tab-desc', data[2], i);
    const scene = all('.uc__scene')[i];
    if (scene) {
      scene.replaceChildren();
      const img = document.createElement('img');
      img.className = 'hero__app';
      img.src = ['/atomic-agent-reference/dil-media/dil-api-keys.svg', '/atomic-agent-reference/dil-media/dil-overview.svg', '/atomic-agent-reference/dil-media/dil-request-history.svg', '/atomic-agent-reference/dil-media/dil-usage.svg'][i];
      img.alt = `DΞL ${data[0].toLowerCase()} interface preview`;
      scene.append(img);
    }
    const logs = all('.uc__log li', all('.uc__demo')[i]);
    logs.forEach((li, j) => { if (data[j + 3]) li.textContent = data[j + 3]; });
    setText('.uc__caption-sub', data[7], i);
    setText('.uc__caption-desc', data[8], i);
  });

  setText('.models__title', 'Models and provider connections');
  const modelGrid = one('#models');
  if (modelGrid) {
    const sub = document.createElement('p');
    sub.className = 'models__sub astro-ing5wdfy';
    sub.textContent = 'Provider connections are configured by the DΞL administrator. Available model names depend on the provider paired with your key; use "auto" to select its configured default.';
    one('.models__title', modelGrid)?.after(sub);
  }
  updateProviderTiles('#models .tile__logo');

  const orp = one('.orp');
  if (orp) {
    orp.setAttribute('aria-label', 'DΞL request routing');
    const logo = one('.orp__logo', orp);
    if (logo) { logo.src = '/logo256.png?rev=2'; logo.removeAttribute('srcset'); logo.alt = 'DΞL'; }
    setText('.orp__title', 'DΞL request routing');
    setLink(one('.orp__visit', orp), '#quickstart', 'API quickstart');
    const orpSub = one('.orp__sub', orp);
    if (orpSub) orpSub.textContent = 'Use one OpenAI-compatible request format. The project key determines which provider connection receives the request.';
    const labels = all('.orp__label', orp);
    const values = all('.orp__value', orp);
    [['Request', 'POST'], ['Format', 'OpenAI'], ['Routing', 'By key']].forEach(([label, value], i) => {
      if (labels[i]) labels[i].textContent = label;
      if (values[i]) { values[i].textContent = value; values[i].removeAttribute('id'); values[i].removeAttribute('data-live'); }
    });
  }

  const waitTitle = one('.wl__title');
  if (waitTitle) waitTitle.innerHTML = 'Open your DΞL <br>dashboard';
  const waitDesc = one('.wl__desc');
  if (waitDesc) waitDesc.textContent = 'Sign in with Google to create project keys, manage provider connections and review API requests.';
  const waitRight = one('.wl__right');
  if (waitRight) waitRight.innerHTML = `<span class="wl__label astro-4i3m7eij">DΞL DASHBOARD</span><a class="dd__btn astro-n7svi7vz" href="${googleSignInPath}" target="_top"><span class="dd__ic astro-n7svi7vz"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="astro-n7svi7vz">${googleMark}</svg></span><span class="dd__label astro-n7svi7vz">Sign in with Google</span></a>`;

  const related = [
    ['API keys', 'Create, group, copy, rename and revoke keys for your projects.', 'Keys', '/atomic-agent-reference/dil-media/dil-api-keys.svg', '#features'],
    ['Usage overview', 'Review request activity, available model breakdowns and spend.', 'Usage', '/atomic-agent-reference/dil-media/dil-usage.svg', '#features'],
    ['Request history', 'Inspect status, model, token counts, latency, prompt and response.', 'Requests', '/atomic-agent-reference/dil-media/dil-request-history.svg', '#features'],
  ];
  all('.related__card').forEach((card, i) => {
    const item = related[i]; if (!item) return;
    const img = one('.related__cover img', card);
    if (img) { img.src = item[3]; img.removeAttribute('srcset'); img.alt = `${item[0]} in the DΞL dashboard`; }
    setLink(one('.related__link', card), item[4], item[0]);
    setText('.related__desc', item[1], i);
    setText('.related__tag', item[2], i);
    const when = one('.related__when', card);
    if (when) when.textContent = 'DΞL platform';
  });
  setText('.related__title', 'Inside the DΞL dashboard');
  setLink(one('.related__all'), '#features', 'Explore platform →');

  setText('.faq__title', 'FAQ');
  setText('.faq__sub', 'The essentials for using DΞL with your projects and provider keys.');
  const questions = [
    ['What is DΞL?', 'DΞL is an API gateway and dashboard for project keys, provider-backed chat requests, usage and request history.'],
    ['Which API format does DΞL accept?', 'The gateway exposes an OpenAI-compatible chat completions endpoint at /v1/chat/completions.'],
    ['How do I create an API key?', 'Sign in with Google, open API Keys, and create a key for a project. Use the key as a bearer token when sending requests.'],
    ['What does the model "auto" do?', 'The auto model uses the provider connection paired with your API key. You can also send a model name available from that provider.'],
    ['Where can I see my requests?', 'Open the Usage or request history area of the dashboard to review logged requests and their available details.'],
    ['Which providers are supported?', 'The current application supports Claude, OpenAI, Anthropic, OpenRouter, Groq and xAI provider connections.'],
    ['What details are recorded?', 'Request history can include the model, key, status, prompt and completion token counts, latency, prompt and response.'],
    ['Are model names and limits the same for every account?', 'Available model names and provider limits depend on the provider connection configured for the key. DΞL displays available details where the provider reports them.'],
    ['How do I sign in?', 'Use the Sign in with Google option. The Google OAuth redirect URI must match the callback path configured for this deployment.'],
  ];
  all('.faq__item').forEach((item, i) => {
    const pair = questions[i]; if (!pair) return;
    setText('.faq__q-text', pair[0], i);
    const answer = all('.faq__a')[i];
    if (answer) answer.textContent = pair[1];
  });

  setText('.cta__title', 'Put your API keys to work');
  const ctaLinks = all('.cta__install a');
  ctaLinks.forEach((link) => setLink(link, googleSignInPath, 'Sign in with Google', '_top'));
  all('.cta__install .dd__btn').forEach((link) => setLink(link, googleSignInPath, 'Sign in with Google', '_top'));

  const footerBrand = one('.footer__brand');
  setLink(footerBrand, '/', 'DΞL');
  if (footerBrand) footerBrand.setAttribute('aria-label', 'DΞL home');
  const footerLogo = one('.footer__logo');
  if (footerLogo) { footerLogo.src = '/logo256.png?rev=2'; footerLogo.removeAttribute('srcset'); footerLogo.alt = 'DΞL logo'; }
  setWordmark('.footer__word');
  setText('.footer__license', 'DΞL · Claude API gateway');
  const footerCols = all('.footer__col');
  const footerCopy = [
    ['API Keys', 'Projects', 'Usage', 'Rate limits', 'Spend', 'Billing', 'Dashboard'],
    ['API quickstart', 'Request format', 'Model selection', 'Provider connections', 'Request history', 'Dashboard', 'API Keys', 'Projects', 'Usage', 'Rate limits', 'Spend', 'Billing'],
    ['Google sign-in', 'API quickstart', 'Provider connections', 'Request history', 'Models', 'Support'],
    ['Sign in', 'Rate limits', 'Request history'],
    ['Dashboard', 'API Keys', 'Projects', 'Usage', 'Provider connections', 'Request history'],
  ];
  footerCols.forEach((col, i) => all('a', col).forEach((link, j) => {
    const label = footerCopy[i]?.[j] || 'DΞL';
    const href = label === 'Google sign-in' || label === 'Sign in' ? googleSignInPath : label === 'API quickstart' || label === 'Request format' ? '#quickstart' : label === 'Provider connections' ? '#integrations' : label === 'Request history' ? '#use-cases' : label === 'Models' ? '#models' : label === 'Support' ? '#faq' : '#features';
    setLink(link, href, label, href === googleSignInPath ? '_top' : '');
  }));
  const footerSocial = all('.footer__social a');
  const footerActions = [
    ['#how-it-works', 'Dashboard', '/dil-icons/layout-dashboard.svg'],
    ['#features', 'API keys', '/dil-icons/key-round.svg'],
    ['#features', 'Projects', '/dil-icons/folder.svg'],
    ['#use-cases', 'Usage', '/dil-icons/chart-no-axes-combined.svg'],
  ];
  footerSocial.forEach((link, i) => {
    const [href, label, iconPath] = footerActions[i] || footerActions[0];
    setLink(link, href, '');
    link.setAttribute('aria-label', label);
    link.removeAttribute('data-ev');
    link.removeAttribute('target');
    importIcon(link, iconPath, 24);
  });

  document.documentElement.classList.remove('dil-pending');
})();
