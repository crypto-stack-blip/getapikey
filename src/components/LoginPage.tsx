import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Brand } from './Brand';

const AUTH_ERRORS: Record<string, string> = {
  google_not_configured:
    'Google sign-in is not set up on this server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the server environment, then restart the server.',
  not_gmail: 'Only @gmail.com accounts can sign up. Use your Gmail account.',
  oauth_failed: 'Could not complete Google sign-in. Try again.',
  oauth_state: 'The sign-in request expired. Try again.',
  oauth_cancelled: 'Google sign-in was cancelled.',
  suspended: 'This account is suspended. Contact an administrator.',
};

const WORKSPACE_AREAS = [
  { code: '01', name: 'Project keys', detail: 'Create, copy, and revoke keys by project.' },
  { code: '02', name: 'Usage', detail: 'Track calls and tokens across your projects.' },
  { code: '03', name: 'Request history', detail: 'Review prompts, responses, and timing.' },
];

function GoogleMark() {
  return (
    <svg className="login-google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.78-.07-1.53-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v2.94h3.88c2.27-2.09 3.56-5.16 3.56-8.79Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.95-2.94l-3.88-2.94c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.03A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.32a7.2 7.2 0 0 1 0-4.64V6.65H1.27a12 12 0 0 0 0 10.7l4-3.03Z" />
      <path fill="#EA4335" d="M12 4.73c1.77 0 3.36.61 4.61 1.81l3.45-3.45C17.96 1.15 15.24 0 12 0A12 12 0 0 0 1.27 6.65l4 3.03C6.22 6.84 8.87 4.73 12 4.73Z" />
    </svg>
  );
}

export function LoginPage({ onBack }: { onBack?: () => void }) {
  const [signupPending] = useState(() => new URLSearchParams(window.location.search).get('signup') === 'pending');
  const [authError] = useState(() => new URLSearchParams(window.location.search).get('authError') || '');

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  return (
    <div className="login-shell login-public-shell">
      <div className="login-public-layout">
        <section className="login-story" aria-labelledby="login-story-title">
          <div className="login-story-top">
            <Brand />
            <span className="login-workspace-tag"><i aria-hidden="true" /> ACCOUNT / GOOGLE</span>
          </div>

          <div className="login-story-copy">
            <p className="login-story-kicker">DΞL WORKSPACE</p>
            <h2 id="login-story-title">Manage keys. Inspect requests.</h2>
            <p>Organize API keys by project and review the calls your apps make through DΞL.</p>
          </div>

          <div className="login-workspace-overview" aria-label="What you can manage in DΞL">
            <p className="login-workspace-overview-label">INSIDE YOUR WORKSPACE</p>
            {WORKSPACE_AREAS.map((area) => (
              <div className="login-workspace-row" key={area.code}>
                <span className="login-workspace-code">{area.code}</span>
                <strong>{area.name}</strong>
                <span className="login-workspace-detail">{area.detail}</span>
              </div>
            ))}
          </div>

          <div className="login-endpoint-line">
            <span>OPENAI-COMPATIBLE</span>
            <code>POST /v1/chat/completions</code>
          </div>
        </section>

        <section className="login-card login-auth-card" aria-labelledby="login-title">
          <p className="login-card-kicker">ACCOUNT ACCESS</p>
          <h1 className="login-title" id="login-title">Continue to DΞL</h1>
          <p className="login-subtitle">Create a new account or return to an existing workspace.</p>

          {signupPending && (
            <div className="login-notice" role="status">
              Your Gmail address was sent to the administrator. You can sign in after the administrator
              approves your account.
            </div>
          )}
          {authError && (
            <p className="form-error login-error" role="alert">
              {AUTH_ERRORS[authError] || 'Could not sign in with Google. Try again.'}
            </p>
          )}

          <div className="login-google-actions">
            <div className="login-google-choice">
              <span className="login-choice-label">NEW ACCOUNT</span>
              <a className="btn btn-primary login-submit login-gmail login-google-button" href="/api/auth/google/start?intent=signup">
                <GoogleMark />
                <span>Sign up with Google</span>
              </a>
              <p>For a new DΞL account.</p>
            </div>

            <div className="login-google-choice">
              <span className="login-choice-label">EXISTING ACCOUNT</span>
              <a
                className="btn btn-secondary login-submit login-gmail login-gmail-secondary login-google-button"
                href="/api/auth/google/start?intent=signin"
              >
                <GoogleMark />
                <span>Sign in with Google</span>
              </a>
              <p>Use the Google account on your DΞL profile.</p>
            </div>
          </div>

          <p className="login-google-assurance">
            New accounts require a verified <strong>@gmail.com</strong> address.
          </p>

          {onBack && (
            <button type="button" className="btn btn-ghost login-back" onClick={onBack}>
              <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
              Back to home
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
