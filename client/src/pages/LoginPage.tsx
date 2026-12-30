import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import { Logo } from '../components/ui/Logo';
import { Avatar } from '../components/ui/Avatar';
import { PageLoader, Spinner } from '../components/ui/States';

const DEMO_EMAIL = 'maya@lumen.demo';
const DEMO_PASSWORD = 'demo1234';

export function LoginPage() {
  const { user, loading, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  if (loading) return <PageLoader />;
  if (user) return <Navigate to={from} replace />;

  function switchMode(next: 'login' | 'register') {
    setMode(next);
    setError('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    // Read values from the form itself so browser autofill and IME input are always
    // picked up, even if React state did not see the latest autofilled value.
    const form = new FormData(event.currentTarget);
    const formEmail = String(form.get('email') ?? '').trim();
    const formPassword = String(form.get('password') ?? '').trim();
    setEmail(formEmail);
    setPassword(formPassword);
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(formEmail, formPassword);
      } else {
        const formName = String(form.get('name') ?? '').trim();
        const formTitle = String(form.get('title') ?? '').trim();
        setName(formName);
        setTitle(formTitle);
        await register({ name: formName, email: formEmail, password: formPassword, title: formTitle });
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo() {
    if (demoBusy) return;
    setMode('login');
    setError('');
    setDemoBusy(true);
    try {
      await login(DEMO_EMAIL, DEMO_PASSWORD);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDemoBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth-hero" aria-label="About Lumen CRM">
        <div className="auth-hero__orb auth-hero__orb--one" aria-hidden="true" />
        <div className="auth-hero__orb auth-hero__orb--two" aria-hidden="true" />

        <div className="auth-hero__top">
          <Logo />
          <span className="auth-hero__badge">CRM, simplified</span>
        </div>

        <div className="auth-hero__body">
          <span className="auth-hero__eyebrow">
            <Sparkles size={14} /> Built for modern revenue teams
          </span>
          <h1>
            Every relationship,
            <br />
            <em>in full view.</em>
          </h1>
          <p>
            Contacts, companies, deals, and follow-ups in one calm workspace — so you always know where things stand and
            what to do next.
          </p>
        </div>

        <div className="hero-preview" aria-hidden="true">
          <div className="hero-preview__head">
            <div>
              <span>Pipeline overview</span>
              <strong>$821,000</strong>
            </div>
            <span className="hero-preview__trend">
              <TrendingUp size={14} /> +12.4%
            </span>
          </div>
          <div className="hero-preview__bars">
            <div className="hero-preview__bar-row">
              <span>Negotiation</span>
              <div className="hero-preview__track"><i style={{ width: '86%', background: '#7c5ce0' }} /></div>
              <b>$292k</b>
            </div>
            <div className="hero-preview__bar-row">
              <span>Qualified</span>
              <div className="hero-preview__track"><i style={{ width: '76%', background: '#23897d' }} /></div>
              <b>$256k</b>
            </div>
            <div className="hero-preview__bar-row">
              <span>Proposal</span>
              <div className="hero-preview__track"><i style={{ width: '54%', background: '#cf8226' }} /></div>
              <b>$183k</b>
            </div>
            <div className="hero-preview__bar-row">
              <span>New</span>
              <div className="hero-preview__track"><i style={{ width: '27%', background: '#4f73e8' }} /></div>
              <b>$91k</b>
            </div>
          </div>
          <div className="hero-preview__float">
            <span className="hero-preview__float-icon">✓</span>
            <div>
              <small>Deal won</small>
              <strong>Customer support hub · $46,000</strong>
            </div>
          </div>
        </div>

        <figure className="auth-quote">
          <blockquote>
            &ldquo;Lumen replaced three scattered tools and gave our team back a full day every week.&rdquo;
          </blockquote>
          <figcaption>
            <Avatar name="Maya Chen" color="emerald" size="sm" />
            <div>
              <strong>Maya Chen</strong>
              <span>Head of Sales, Lumen Labs</span>
            </div>
          </figcaption>
        </figure>
      </section>

      <section className="auth-panel">
        <div className="auth-panel__inner">
          <div className="auth-panel__mobile-brand">
            <Logo />
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'is-active' : ''}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'is-active' : ''}
              onClick={() => switchMode('register')}
            >
              Create account
            </button>
          </div>

          <div className="auth-heading">
            <h2>{mode === 'login' ? 'Welcome back.' : 'Create your account.'}</h2>
            <p>
              {mode === 'login'
                ? 'Sign in to pick up right where you left off.'
                : 'Join your team’s workspace and start closing stronger.'}
            </p>
          </div>

          <div className="demo-card">
            <span className="demo-card__icon">
              <Sparkles size={17} />
            </span>
            <div className="demo-card__text">
              <strong>Explore the live demo</strong>
              <span>
                {DEMO_EMAIL} · {DEMO_PASSWORD}
              </span>
            </div>
            <button type="button" className="btn btn-dark btn-sm" onClick={handleDemo} disabled={demoBusy || busy}>
              {demoBusy ? <Spinner size={15} /> : <>Enter demo <ArrowRight size={14} /></>}
            </button>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate={false}>
            {mode === 'register' && (
              <div className="form-grid form-grid--2">
                <div className="field">
                  <label htmlFor="auth-name">Full name</label>
                  <div className="input-with-icon">
                    <User size={16} />
                    <input
                      id="auth-name"
                      name="name"
                      className="input"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Alex Morgan"
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={100}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="auth-title">Job title</label>
                  <div className="input-with-icon">
                    <Briefcase size={16} />
                    <input
                      id="auth-title"
                      name="title"
                      className="input"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="Account Executive"
                      autoComplete="organization-title"
                      maxLength={140}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">Work email</label>
              <div className="input-with-icon">
                <Mail size={16} />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  className="input"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-with-icon input-with-icon--action">
                <Lock size={16} />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                />
                <button
                  type="button"
                  className="input-action"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode === 'register' && <span className="field__hint">Use 8 or more characters for a strong password.</span>}
            </div>

            <button type="submit" className="btn btn-primary btn-lg btn-full" disabled={busy || demoBusy}>
              {busy ? <Spinner size={18} /> : null}
              {mode === 'login' ? 'Sign in to workspace' : 'Create my account'}
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-switch">
            {mode === 'login' ? 'New to Lumen CRM? ' : 'Already have an account? '}
            <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Create an account' : 'Sign in instead'}
            </button>
          </p>

          <div className="auth-secure">
            <ShieldCheck size={15} />
            <span>Protected with HttpOnly sessions and encrypted passwords.</span>
          </div>
        </div>
      </section>
    </div>
  );
}
