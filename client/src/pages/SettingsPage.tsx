import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Check,
  Crown,
  Info,
  KeyRound,
  Lock,
  Mail,
  Palette,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError, errorMessage } from '../lib/api';
import { AVATAR_COLORS, CURRENCY_OPTIONS } from '../lib/constants';
import { formatCurrency, formatDate, pluralize, roleLabel } from '../lib/format';
import { useAuth, useCurrency } from '../context/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton, Spinner } from '../components/ui/States';
import { Field, FormError } from '../components/forms/Field';
import { MemberModal } from '../components/modals/MemberModal';
import type { Role, TeamMember, User, Workspace } from '../types';

type Tab = 'profile' | 'security' | 'workspace' | 'team';

const TABS: { id: Tab; label: string; hint: string; icon: LucideIcon }[] = [
  { id: 'profile', label: 'Profile', hint: 'Name, title, and avatar', icon: UserRound },
  { id: 'security', label: 'Security', hint: 'Password and sessions', icon: ShieldCheck },
  { id: 'workspace', label: 'Workspace', hint: 'Currency and targets', icon: Building2 },
  { id: 'team', label: 'Team', hint: 'People and permissions', icon: Users },
];

const ROLE_META: Record<Role, { color: string; soft: string; blurb: string }> = {
  owner: { color: '#9a6a10', soft: '#fbf2e1', blurb: 'Full access, including team roles and workspace settings.' },
  admin: { color: '#4265d6', soft: '#edf1fe', blurb: 'Can manage workspace settings and invite teammates.' },
  member: { color: '#4d6b5f', soft: '#e9f1ed', blurb: 'Works contacts, companies, deals, tasks, and activities.' },
};

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { workspace } = useAuth();
  const tabParam = searchParams.get('tab');
  const tab: Tab = TABS.some((item) => item.id === tabParam) ? (tabParam as Tab) : 'profile';

  function selectTab(next: Tab) {
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next === 'profile') params.delete('tab');
        else params.set('tab', next);
        return params;
      },
      { replace: true },
    );
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <div className="eyebrow">Manage</div>
          <h1>Settings</h1>
          <p className="page-head__sub">
            Personal preferences, workspace defaults, and the people who share {workspace?.name ?? 'this workspace'} with you.
          </p>
        </div>
      </div>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {TABS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`settings-nav__item ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => selectTab(item.id)}
                aria-current={tab === item.id ? 'page' : undefined}
              >
                <span className="settings-nav__icon">
                  <Icon size={17} />
                </span>
                <span className="settings-nav__text">
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="settings-content">
          {tab === 'profile' && <ProfileTab />}
          {tab === 'security' && <SecurityTab />}
          {tab === 'workspace' && <WorkspaceTab />}
          {tab === 'team' && <TeamTab />}
        </div>
      </div>
    </div>
  );
}

function ProfileTab() {
  const { user, updateSession } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [title, setTitle] = useState(user?.title ?? '');
  const [avatarColor, setAvatarColor] = useState(user?.avatar_color ?? 'emerald');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setTitle(user.title);
    setAvatarColor(user.avatar_color);
  }, [user]);

  if (!user) return null;

  const dirty = name !== user.name || title !== user.title || avatarColor !== user.avatar_color;
  const roleMeta = ROLE_META[user.role];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFormError('');
    setErrors({});
    try {
      const result = await api.patch<{ user: User; workspace: Workspace }>('/auth/profile', {
        name,
        title,
        avatar_color: avatarColor,
      });
      updateSession(result.user, result.workspace ?? undefined);
      toast.success('Profile updated.');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-stack">
      <section className="card settings-card">
        <div className="card__head">
          <div>
            <h2>Profile</h2>
            <p>How you appear to teammates across deals, tasks, and activity.</p>
          </div>
        </div>
        <form className="form settings-form" onSubmit={handleSubmit} noValidate>
          <FormError message={formError} />

          <div className="profile-preview">
            <Avatar name={name || user.name} color={avatarColor} size="2xl" />
            <div>
              <strong>{name || user.name}</strong>
              <span>{title || 'No job title'}</span>
              <span className="badge" style={{ color: roleMeta.color, backgroundColor: roleMeta.soft }}>
                {roleLabel(user.role)}
              </span>
            </div>
          </div>

          <div className="form-grid form-grid--2">
            <Field label="Full name" htmlFor="profile-name" required error={errors.name}>
              <input
                id="profile-name"
                className={`input ${errors.name ? 'has-error' : ''}`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                autoComplete="name"
              />
            </Field>
            <Field label="Job title" htmlFor="profile-title" error={errors.title}>
              <input
                id="profile-title"
                className={`input ${errors.title ? 'has-error' : ''}`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={140}
                placeholder="e.g. Head of Sales"
                autoComplete="organization-title"
              />
            </Field>
          </div>

          <Field label="Work email" htmlFor="profile-email" hint="Email is used to sign in and can't be changed here.">
            <div className="input-with-icon input-with-icon--disabled">
              <Mail size={16} />
              <input id="profile-email" className="input" value={user.email} disabled readOnly />
            </div>
          </Field>

          <Field label="Avatar colour">
            <div className="swatch-row" role="group" aria-label="Choose avatar colour">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`swatch swatch--avatar ${avatarColor === color ? 'is-active' : ''}`}
                  data-color={color}
                  onClick={() => setAvatarColor(color)}
                  aria-label={`Use ${color} avatar colour`}
                  aria-pressed={avatarColor === color}
                >
                  {avatarColor === color && <Check size={15} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </Field>

          <div className="settings-form__foot">
            <span className="settings-form__hint">
              <Palette size={14} /> Changes apply everywhere your avatar appears.
            </span>
            <div className="settings-form__buttons">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!dirty || busy}
                onClick={() => {
                  setName(user.name);
                  setTitle(user.title);
                  setAvatarColor(user.avatar_color);
                  setErrors({});
                  setFormError('');
                }}
              >
                Reset
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
                {busy ? <Spinner size={16} /> : <Save size={16} />} Save profile
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="card settings-card settings-card--info">
        <span className="info-tile">
          <ShieldCheck size={18} />
        </span>
        <div>
          <h3>Your role: {roleLabel(user.role)}</h3>
          <p>{roleMeta.blurb}</p>
        </div>
      </section>
    </div>
  );
}

function SecurityTab() {
  const { user } = useAuth();
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const nextErrors: Record<string, string> = {};
    if (!currentPassword) nextErrors.currentPassword = 'Enter your current password.';
    if (newPassword.length < 8) nextErrors.newPassword = 'New password must be at least 8 characters.';
    if (confirmPassword !== newPassword) nextErrors.confirmPassword = 'Passwords do not match.';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError('Please fix the highlighted fields.');
      return;
    }
    setBusy(true);
    setFormError('');
    setErrors({});
    try {
      const result = await api.post<{ ok: boolean; message: string }>('/auth/password', { currentPassword, newPassword });
      toast.success(result.message || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-stack">
      <section className="card settings-card">
        <div className="card__head">
          <div>
            <h2>Change password</h2>
            <p>Choose a strong password you don&rsquo;t use anywhere else.</p>
          </div>
        </div>
        <form className="form settings-form" onSubmit={handleSubmit} noValidate>
          <FormError message={formError} />
          <div className="form-grid form-grid--3">
            <Field label="Current password" htmlFor="security-current" required error={errors.currentPassword}>
              <div className="input-with-icon">
                <Lock size={16} />
                <input
                  id="security-current"
                  type="password"
                  className={`input ${errors.currentPassword ? 'has-error' : ''}`}
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                />
              </div>
            </Field>
            <Field
              label="New password"
              htmlFor="security-new"
              required
              error={errors.newPassword}
              hint="At least 8 characters."
            >
              <div className="input-with-icon">
                <KeyRound size={16} />
                <input
                  id="security-new"
                  type="password"
                  className={`input ${errors.newPassword ? 'has-error' : ''}`}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                />
              </div>
            </Field>
            <Field label="Confirm new password" htmlFor="security-confirm" required error={errors.confirmPassword}>
              <div className="input-with-icon">
                <KeyRound size={16} />
                <input
                  id="security-confirm"
                  type="password"
                  className={`input ${errors.confirmPassword ? 'has-error' : ''}`}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                />
              </div>
            </Field>
          </div>
          <div className="settings-form__foot">
            <span className="settings-form__hint">
              <ShieldCheck size={14} /> Other sessions will be signed out after the change.
            </span>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Spinner size={16} /> : <KeyRound size={16} />} Update password
            </button>
          </div>
        </form>
      </section>

      <section className="card settings-card settings-card--info">
        <span className="info-tile">
          <ShieldCheck size={18} />
        </span>
        <div>
          <h3>How your account is protected</h3>
          <p>
            Signed in as <strong>{user?.email}</strong>. Passwords are hashed with scrypt and never stored in plain text.
            Sessions use an HttpOnly, SameSite cookie, and repeated failed sign-in attempts are rate limited.
          </p>
        </div>
      </section>
    </div>
  );
}

function WorkspaceTab() {
  const { user, workspace, updateSession } = useAuth();
  const toast = useToast();
  const canEdit = user?.role === 'owner' || user?.role === 'admin';

  const [name, setName] = useState(workspace?.name ?? '');
  const [currency, setCurrency] = useState(workspace?.currency ?? 'USD');
  const [target, setTarget] = useState(String(workspace?.monthly_target ?? 0));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!workspace) return;
    setName(workspace.name);
    setCurrency(workspace.currency);
    setTarget(String(workspace.monthly_target));
  }, [workspace]);

  if (!workspace) return null;

  const dirty =
    name !== workspace.name || currency !== workspace.currency || Number(target) !== workspace.monthly_target;
  const currencyOptions = CURRENCY_OPTIONS.includes(workspace.currency)
    ? CURRENCY_OPTIONS
    : [workspace.currency, ...CURRENCY_OPTIONS];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canEdit) return;
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = 'Workspace name is required.';
    if (target.trim() === '' || Number.isNaN(Number(target))) nextErrors.monthly_target = 'Enter a monthly target amount.';
    else if (Number(target) < 0) nextErrors.monthly_target = 'Monthly target cannot be negative.';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError('Please fix the highlighted fields.');
      return;
    }
    setBusy(true);
    setFormError('');
    setErrors({});
    try {
      const result = await api.patch<{ workspace: Workspace }>('/workspace', {
        name,
        currency,
        monthly_target: Number(target),
      });
      updateSession(undefined, result.workspace);
      toast.success('Workspace settings saved.');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-stack">
      {!canEdit && (
        <div className="notice">
          <Info size={17} />
          <span>Only workspace owners and admins can change these settings. You can still view the current defaults.</span>
        </div>
      )}

      <section className="card settings-card">
        <div className="card__head">
          <div>
            <h2>Workspace</h2>
            <p>Shared defaults that shape dashboards, reports, and formatting for everyone.</p>
          </div>
        </div>
        <form className="form settings-form" onSubmit={handleSubmit} noValidate>
          <FormError message={formError} />
          <div className="form-grid form-grid--2">
            <Field label="Workspace name" htmlFor="workspace-name" required error={errors.name}>
              <input
                id="workspace-name"
                className={`input ${errors.name ? 'has-error' : ''}`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={!canEdit}
                maxLength={100}
              />
            </Field>
            <Field label="Reporting currency" htmlFor="workspace-currency" error={errors.currency}>
              <select
                id="workspace-currency"
                className="select"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                disabled={!canEdit}
              >
                {currencyOptions.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            label="Monthly revenue target"
            htmlFor="workspace-target"
            required
            error={errors.monthly_target}
            hint={
              !Number.isNaN(Number(target)) && target !== ''
                ? `Reports compare closed-won revenue against ${formatCurrency(Number(target), currency)} per month.`
                : 'Used for target attainment on the dashboard and reports.'
            }
          >
            <div className={`input-group ${errors.monthly_target ? 'has-error' : ''}`}>
              <span className="input-group__prefix">{currency}</span>
              <input
                id="workspace-target"
                type="number"
                min="0"
                step="1000"
                className="input"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                disabled={!canEdit}
              />
            </div>
          </Field>

          {canEdit ? (
            <div className="settings-form__foot">
              <span className="settings-form__hint">Workspace created {formatDate(workspace.created_at)}.</span>
              <div className="settings-form__buttons">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!dirty || busy}
                  onClick={() => {
                    setName(workspace.name);
                    setCurrency(workspace.currency);
                    setTarget(String(workspace.monthly_target));
                    setErrors({});
                    setFormError('');
                  }}
                >
                  Reset
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
                  {busy ? <Spinner size={16} /> : <Save size={16} />} Save workspace
                </button>
              </div>
            </div>
          ) : (
            <p className="settings-readonly">Workspace details are read-only for your role.</p>
          )}
        </form>
      </section>

      <section className="card settings-card settings-card--info">
        <span className="info-tile">
          <Info size={18} />
        </span>
        <div>
          <h3>How targets are used</h3>
          <p>
            The monthly target drives the target attainment card on your dashboard and the dashed target line in revenue
            charts. Closed-won deals are bucketed by the month they were won.
          </p>
        </div>
      </section>
    </div>
  );
}

function TeamTab() {
  const { user } = useAuth();
  const currency = useCurrency();
  const toast = useToast();
  const team = useApi<{ items: TeamMember[] }>('/team');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [roleBusy, setRoleBusy] = useState<string | null>(null);

  const isOwner = user?.role === 'owner';
  const canInvite = user?.role === 'owner' || user?.role === 'admin';
  const members = team.data?.items ?? [];

  async function changeRole(member: TeamMember, role: Role) {
    if (roleBusy || member.role === role) return;
    setRoleBusy(member.id);
    try {
      await api.patch(`/team/${member.id}`, { role });
      toast.success(`${member.name} is now ${role === 'admin' ? 'an admin' : 'a member'}.`);
      await team.reload();
    } catch (error) {
      toast.error(errorMessage(error));
      await team.reload();
    } finally {
      setRoleBusy(null);
    }
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    try {
      await api.delete(`/team/${removing.id}`);
      toast.success(`${removing.name} was removed. Their records were reassigned to you.`);
      setRemoving(null);
      await team.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <div className="settings-stack">
      <section className="card settings-card">
        <div className="card__head">
          <div>
            <h2>Team</h2>
            <p>{pluralize(members.length, 'person', 'people')} in this workspace. Roles control who can manage settings and people.</p>
          </div>
          {canInvite && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>
              <UserPlus size={15} /> Add teammate
            </button>
          )}
        </div>

        {team.error && !team.data ? (
          <ErrorState message={team.error} onRetry={() => void team.reload()} />
        ) : team.loading && !team.data ? (
          <div className="team-grid">
            {[0, 1, 2].map((item) => (
              <div className="team-card" key={item}>
                <Skeleton width={48} height={48} radius={16} />
                <Skeleton width="55%" height={16} style={{ marginTop: 14 }} />
                <Skeleton width="70%" height={12} style={{ marginTop: 8 }} />
                <Skeleton width="100%" height={40} radius={12} style={{ marginTop: 18 }} />
              </div>
            ))}
          </div>
        ) : members.length === 0 ? (
          <EmptyState icon={Users} title="No teammates yet" text="Add a teammate to collaborate on deals and contacts." />
        ) : (
          <div className="team-grid">
            {members.map((member) => {
              const meta = ROLE_META[member.role];
              const isSelf = member.id === user?.id;
              const canRemove = isOwner && !isSelf && member.role !== 'owner';
              const canChangeRole = isOwner && member.role !== 'owner';
              return (
                <article className="team-card" key={member.id}>
                  <div className="team-card__top">
                    <Avatar name={member.name} color={member.avatar_color} size="lg" />
                    <div className="team-card__identity">
                      <strong>
                        {member.name}
                        {isSelf && <span className="team-card__you">You</span>}
                      </strong>
                      <span>{member.title || 'Team member'}</span>
                      <a href={`mailto:${member.email}`}>{member.email}</a>
                    </div>
                    <span className="badge" style={{ color: meta.color, backgroundColor: meta.soft }}>
                      {member.role === 'owner' && <Crown size={12} />}
                      {roleLabel(member.role)}
                    </span>
                  </div>

                  <div className="team-card__stats">
                    <div>
                      <span>Open deals</span>
                      <strong>{member.open_deals}</strong>
                    </div>
                    <div>
                      <span>Won revenue</span>
                      <strong>{formatCurrency(member.won_value, currency, true)}</strong>
                    </div>
                  </div>

                  <p className="team-card__blurb">{meta.blurb}</p>

                  {isOwner && (
                    <div className="team-card__foot">
                      {canChangeRole ? (
                        <label className="team-role">
                          <span>Role</span>
                          <select
                            className="select select--compact"
                            value={member.role}
                            disabled={roleBusy === member.id}
                            onChange={(event) => void changeRole(member, event.target.value as Role)}
                            aria-label={`Role for ${member.name}`}
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                        </label>
                      ) : (
                        <span className="team-card__owner-note">
                          <Crown size={13} /> Workspace owner
                        </span>
                      )}
                      {canRemove && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm btn-ghost--danger"
                          onClick={() => setRemoving(member)}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {!isOwner && (
        <div className="notice">
          <Info size={17} />
          <span>
            {user?.role === 'admin'
              ? 'As an admin you can add teammates. Only the workspace owner can change roles or remove people.'
              : 'Only workspace owners and admins can manage teammates.'}
          </span>
        </div>
      )}

      <MemberModal open={adding} onClose={() => setAdding(false)} onSaved={() => team.reload()} />

      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove this teammate?"
        message={
          removing
            ? `${removing.name} will lose access to the workspace. Their contacts, companies, deals, tasks, and activity will be reassigned to you.`
            : ''
        }
        confirmLabel="Remove teammate"
        busy={removeBusy}
        onConfirm={() => void confirmRemove()}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
