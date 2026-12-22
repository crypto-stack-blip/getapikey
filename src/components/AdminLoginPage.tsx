import { useEffect, useState, type FormEvent } from 'react';
import { Brand } from './Brand';
import { LogIn } from 'lucide-react';

interface AdminLoginPageProps {
  onLogin: (user: any) => void;
  onBack?: () => void;
}

export function AdminLoginPage({ onLogin, onBack }: AdminLoginPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { login } = await import('../lib/proxyApi');
      const user = await login(email.trim(), password);
      if (user?.role !== 'admin') {
        throw new Error('This account is not an administrator.');
      }
      onLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <Brand />
        <h1 className="login-title">Administrator registration</h1>
        <p className="login-subtitle">Register the administrator account.</p>
        {error && <p className="form-error login-error" role="alert">{error}</p>}
        <form className="form" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="admin-login-name">Name</label>
            <input
              id="admin-login-name"
              className="text-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-login-email">Email</label>
            <input
              id="admin-login-email"
              className="text-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-login-password">Password</label>
            <input
              id="admin-login-password"
              className="text-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary login-submit" disabled={loading}>
            <LogIn size={16} />
            {loading ? 'Registering…' : 'Register'}
          </button>
        </form>
        {onBack && (
          <button type="button" className="btn btn-ghost" style={{ marginTop: 12 }} onClick={onBack}>
            Back
          </button>
        )}
      </div>
    </div>
  );
}
