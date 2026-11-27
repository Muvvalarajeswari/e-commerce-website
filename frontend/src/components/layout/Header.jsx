import { Menu } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';

export default function Header({
  title,
  subtitle,
  onMenuClick,
  statusBadge,
  actions,
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onMenuClick}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-[#263445] transition hover:bg-slate-50 lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="truncate text-lg font-semibold tracking-tight text-[#0B3558] sm:text-xl">
                {title}
              </h1>
              {statusBadge && (
                <StatusBadge
                  status={statusBadge.status}
                  label={statusBadge.label}
                  dot={statusBadge.dot ?? true}
                />
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500 sm:text-sm">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {actions && <div className="flex items-center gap-2.5">{actions}</div>}
      </div>
    </header>
  );
}
