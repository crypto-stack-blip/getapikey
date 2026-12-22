import { useEffect, useState } from 'react';
import { Brand } from './Brand';
import { LogIn, Mail } from 'lucide-react';

const AUTH_ERRORS: Record<string, string> = {
  google_not_configured:
    'Google sign-in is not set up on this server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the server environment, then restart the server.',
  not_gmail: 'Only @gmail.com accounts can sign up. Use your Gmail account.',
  oauth_failed: 'Could not complete Gmail sign-in. Try again.',
  oauth_state: 'The sign-in request expired. Try again.',
  oauth_cancelled: 'Gmail sign-in was cancelled.',
  suspended: 'This account is suspended. Contact an administrator.',
};

export function LoginPage() {
  const [signupPending] = useState(() => new URLSearchParams(window.location.search).get('signup') === 'pending');
  const [authError] = useState(() => new URLSearchParams(window.location.search).get('authError') || '');

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  return (
    <div className="login-shell">
      <div className="login-card">
        <Brand />
        <h1 className="login-title">Sign in to Claude</h1>
        <p className="login-subtitle">Sign up or sign in with your Gmail account.</p>

        {signupPending && (
          <div className="login-notice" role="status">
            Your Gmail address was sent to the administrator. You can sign in after the administrator
            approves your account.
          </div>
        )}
        {authError && (
          <p className="form-error login-error" role="alert">
            {AUTH_ERRORS[authError] || 'Could not sign in with Gmail. Try again.'}
          </p>
        )}

        <div className="login-google-actions">
          <a className="btn btn-primary login-submit login-gmail" href="/api/auth/google/start?intent=signup">
            <Mail size={17} strokeWidth={2} />
            SIGN UP
          </a>
          <a
            className="btn btn-secondary login-submit login-gmail login-gmail-secondary"
            href="/api/auth/google/start?intent=signin"
          >
            <LogIn size={16} strokeWidth={2} />
            SIGN IN
          </a>
        </div>
        <p className="login-gmail-note">
          SIGN UP and SIGN IN open Google accounts. Only @gmail.com accounts can create a new account.
          Your Gmail address creates an account you can use right away.
        </p>

      </div>
    </div>
  );
}
