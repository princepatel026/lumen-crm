import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CornerDownLeft,
  Handshake,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Search,
  Settings,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../../lib/api';
import { formatCurrency, getDueMeta } from '../../lib/format';
import { STAGE_META } from '../../lib/constants';
import { useCurrency } from '../../context/AuthContext';
import type { SearchResults } from '../../types';
import { Spinner } from '../ui/States';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteItem {
  key: string;
  group: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  iconColor: string;
  iconSoft: string;
  to: string;
}

const QUICK_ACTIONS: PaletteItem[] = [
  { key: 'new-contact', group: 'Quick actions', title: 'New contact', subtitle: 'Add a person to your CRM', icon: UserPlus, iconColor: '#23897d', iconSoft: '#e6f4f1', to: '/contacts?new=1' },
  { key: 'new-company', group: 'Quick actions', title: 'New company', subtitle: 'Create an account record', icon: Building2, iconColor: '#4f73e8', iconSoft: '#edf1fe', to: '/companies?new=1' },
  { key: 'new-deal', group: 'Quick actions', title: 'New deal', subtitle: 'Add an opportunity to the pipeline', icon: Handshake, iconColor: '#cf8226', iconSoft: '#fbf1e2', to: '/deals?new=1' },
  { key: 'new-task', group: 'Quick actions', title: 'New task', subtitle: 'Capture a follow-up', icon: ListChecks, iconColor: '#7c5ce0', iconSoft: '#f0ecfd', to: '/tasks?new=1' },
  { key: 'log-activity', group: 'Quick actions', title: 'Log activity', subtitle: 'Record a call, email, meeting, or note', icon: MessageSquare, iconColor: '#c54c3c', iconSoft: '#fbeae7', to: '/activity?new=1' },
  { key: 'go-reports', group: 'Jump to', title: 'Reports', subtitle: 'Revenue and pipeline analytics', icon: BarChart3, iconColor: '#2c8a58', iconSoft: '#e5f3eb', to: '/reports' },
  { key: 'go-dashboard', group: 'Jump to', title: 'Dashboard', subtitle: 'Your daily overview', icon: LayoutDashboard, iconColor: '#2c8a58', iconSoft: '#e5f3eb', to: '/' },
  { key: 'go-settings', group: 'Jump to', title: 'Settings', subtitle: 'Profile, workspace, team, and security', icon: Settings, iconColor: '#6e7b74', iconSoft: '#f0f2ef', to: '/settings' },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const currency = useCurrency();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults(null);
    setSelected(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 1) {
      setResults(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const data = await api.get<SearchResults>('/search', { q });
        if (!cancelled) setResults(data);
      } catch {
        if (!cancelled) setResults(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim();
    if (!q) return QUICK_ACTIONS;
    if (!results) return [];
    const list: PaletteItem[] = [];
    for (const contact of results.contacts) {
      list.push({
        key: `contact-${contact.id}`,
        group: 'Contacts',
        title: contact.name,
        subtitle: [contact.title, contact.company_name].filter(Boolean).join(' · ') || contact.email || 'Contact',
        icon: Users,
        iconColor: '#23897d',
        iconSoft: '#e6f4f1',
        to: `/contacts?open=${contact.id}`,
      });
    }
    for (const company of results.companies) {
      list.push({
        key: `company-${company.id}`,
        group: 'Companies',
        title: company.name,
        subtitle: [company.industry, company.location || company.domain].filter(Boolean).join(' · ') || 'Company',
        icon: Building2,
        iconColor: '#4f73e8',
        iconSoft: '#edf1fe',
        to: `/companies?open=${company.id}`,
      });
    }
    for (const deal of results.deals) {
      list.push({
        key: `deal-${deal.id}`,
        group: 'Deals',
        title: deal.title,
        subtitle: `${deal.company_name || 'No company'} · ${formatCurrency(deal.value, currency, true)} · ${STAGE_META[deal.stage].label}`,
        icon: Handshake,
        iconColor: '#cf8226',
        iconSoft: '#fbf1e2',
        to: `/deals?open=${deal.id}`,
      });
    }
    for (const task of results.tasks) {
      list.push({
        key: `task-${task.id}`,
        group: 'Tasks',
        title: task.title,
        subtitle: `${task.status === 'done' ? 'Completed' : getDueMeta(task.due_date).label}${task.deal_name ? ` · ${task.deal_name}` : ''}`,
        icon: ListChecks,
        iconColor: '#7c5ce0',
        iconSoft: '#f0ecfd',
        to: `/tasks?open=${task.id}`,
      });
    }
    return list;
  }, [query, results, currency]);

  useEffect(() => {
    setSelected(0);
  }, [items.length, query]);

  useEffect(() => {
    if (selected >= items.length) setSelected(0);
  }, [selected, items.length]);

  if (!open) return null;

  function go(item: PaletteItem) {
    onClose();
    navigate(item.to);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((current) => (items.length ? (current + 1) % items.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((current) => (items.length ? (current - 1 + items.length) % items.length : 0));
    } else if (event.key === 'Enter') {
      const item = items[selected];
      if (item) {
        event.preventDefault();
        go(item);
      }
    }
  }

  const trimmed = query.trim();
  let lastGroup = '';
  let runningIndex = -1;

  return createPortal(
    <div
      className="palette-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search Lumen CRM">
        <div className="palette__search">
          <Search size={19} className="palette__search-icon" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search contacts, companies, deals, tasks…"
            aria-label="Search"
            autoComplete="off"
            spellCheck={false}
          />
          {loading && <Spinner size={17} />}
          <button type="button" className="palette__esc" onClick={onClose} aria-label="Close search">
            <X size={15} />
          </button>
        </div>

        <div className="palette__results">
          {trimmed && !loading && items.length === 0 && (
            <div className="palette__empty">
              <span className="palette__empty-icon">
                <Search size={20} />
              </span>
              <p>
                No results for <strong>&ldquo;{trimmed}&rdquo;</strong>
              </p>
              <span>Try a name, company, email, or deal keyword.</span>
            </div>
          )}

          {trimmed && loading && items.length === 0 && (
            <div className="palette__empty">
              <Spinner size={22} />
              <span>Searching your workspace…</span>
            </div>
          )}

          {items.map((item) => {
            runningIndex += 1;
            const index = runningIndex;
            const showHeader = item.group !== lastGroup;
            lastGroup = item.group;
            const Icon = item.icon;
            return (
              <div key={item.key}>
                {showHeader && <div className="palette__group">{item.group}</div>}
                <button
                  type="button"
                  className={`palette__item ${selected === index ? 'is-selected' : ''}`}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => go(item)}
                >
                  <span className="palette__item-icon" style={{ backgroundColor: item.iconSoft, color: item.iconColor }}>
                    <Icon size={17} />
                  </span>
                  <span className="palette__item-text">
                    <span className="palette__item-title">{item.title}</span>
                    <span className="palette__item-subtitle">{item.subtitle}</span>
                  </span>
                  <ArrowRight size={15} className="palette__item-arrow" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="palette__footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>
              <CornerDownLeft size={11} />
            </kbd>{' '}
            Open
          </span>
          <span>
            <kbd>esc</kbd> Close
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
