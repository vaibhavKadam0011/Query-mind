import React, { useState } from 'react';
import { API_BASE_URL } from '../config/api';

const AuthScreen = ({ onAuthenticated, onError }) => {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [devVerificationCode, setDevVerificationCode] = useState('');
  const [loading, setLoading] = useState(false);

  const isSignup = mode === 'signup';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    onError('');

    try {
      const response = await fetch(`${API_BASE_URL}/auth/${isSignup ? 'register' : 'login'}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isSignup
          ? { name, organizationName, email, password }
          : { email, password })
      });
      const data = await response.json();
      if (data.requiresVerification) {
        setVerificationEmail(data.email || email);
        setDevVerificationCode(data.devVerificationCode || '');
        setMode('verify');
        return;
      }
      if (!data.success) throw new Error(data.error || 'Authentication failed');
      onAuthenticated(data);
    } catch (error) {
      onError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    setLoading(true);
    onError('');
    try {
      const response = await fetch(`${API_BASE_URL}/auth/verify-email`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verificationEmail || email, code: verificationCode })
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Verification failed');
      onAuthenticated(data);
    } catch (error) {
      onError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    onError('');
    try {
      const response = await fetch(`${API_BASE_URL}/auth/google/url`, { credentials: 'include' });
      const data = await response.json();
      if (!data.success) {
        // If Google OAuth is not configured, show a helpful message but don't block login
        console.warn('Google login not available:', data.error);
        onError('Google login is not configured. You can still use email/password login.');
        setLoading(false);
        return;
      }
      window.location.href = data.url;
    } catch (error) {
      console.warn('Google login error:', error.message);
      onError('Google login is not available. You can still use email/password login.');
      setLoading(false);
    }
  };

  return (
    <section className="auth-shell">
      <div className="auth-copy">
        <span className="eyebrow">Secure workspace</span>
        <h2>{mode === 'verify' ? 'Verify your email' : isSignup ? 'Create your SQLMind account' : 'Welcome back to SQLMind'}</h2>
        <p>Sign in before connecting databases. Your saved credentials stay encrypted on the backend and are never returned to the browser.</p>
        <div className="auth-promise-grid">
          <span>✓ Workspace ownership</span>
          <span>✓ Encrypted credentials</span>
          <span>✓ Session-based access</span>
        </div>
      </div>

      {mode === 'verify' ? (
        <form className="auth-card card" onSubmit={handleVerify}>
          <span className="connection-kicker">Email verification</span>
          <h3>Enter the 6-digit code</h3>
          <p className="auth-helper">We sent a verification code to <strong>{verificationEmail || email}</strong>. In development, check the backend terminal log.</p>
          {devVerificationCode && (
            <div className="dev-code-box">
              <span>Development code</span>
              <strong>{devVerificationCode}</strong>
            </div>
          )}
          <div className="form-field">
            <label htmlFor="verify-code">Verification code</label>
            <input
              id="verify-code"
              value={verificationCode}
              onChange={(event) => setVerificationCode(event.target.value)}
              placeholder="123456"
              maxLength="6"
              required
            />
          </div>
          <button className="btn btn-primary" disabled={loading || verificationCode.length < 6}>
            {loading ? 'Verifying…' : 'Verify & continue →'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setMode('login')}>
            Back to login
          </button>
        </form>
      ) : <form className="auth-card card" onSubmit={handleSubmit}>
        <div className="auth-tabs">
          <button type="button" className={mode === 'login' ? 'is-active' : ''} onClick={() => setMode('login')}>Login</button>
          <button type="button" className={mode === 'signup' ? 'is-active' : ''} onClick={() => setMode('signup')}>Signup</button>
        </div>

        <button type="button" className="btn btn-secondary google-button" onClick={handleGoogleLogin} disabled={loading}>
          Continue with Google
        </button>

        {isSignup && (
          <>
            <div className="form-field">
              <label htmlFor="auth-name">Full name</label>
              <input id="auth-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Vaibhav Sharma" required />
            </div>
            <div className="form-field">
              <label htmlFor="auth-org">Workspace name</label>
              <input id="auth-org" value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} placeholder="Acme Analytics" required />
            </div>
          </>
        )}

        <div className="form-field">
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required />
        </div>
        <div className="form-field">
          <label htmlFor="auth-password">Password</label>
          <input id="auth-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isSignup ? 'At least 10 characters' : 'Your password'} minLength={isSignup ? 10 : undefined} required />
        </div>

        <button className="btn btn-primary" disabled={loading}>
          {loading ? 'Please wait…' : isSignup ? 'Create workspace →' : 'Login →'}
        </button>
      </form>}
    </section>
  );
};

export default AuthScreen;
