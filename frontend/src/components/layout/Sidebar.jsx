import { NavLink } from 'react-router-dom';
import {
  Banknote,
  FileText,
  FolderKanban,
  Headphones,
  LogIn,
  LogOut,
  MessageSquare,
  Package,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const PRIMARY_NAV = [
  { to: '/chat', label: 'Chat Support', icon: MessageSquare },
  { to: '/orders', label: 'Order Tracking', icon: Truck },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/policies', label: 'Policies & RAG', icon: FileText },
];

const ADMIN_NAV = [
  { to: '/admin/documents', label: 'Document Management', icon: FolderKanban },
  { to: '/admin/products', label: 'Products & Inventory', icon: ShoppingBag },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/orders', label: 'All Orders', icon: Package },
  { to: '/admin/returns', label: 'Returns', icon: RotateCcw },
  { to: '/admin/refunds', label: 'Refunds', icon: Banknote },
];

export default function Sidebar({ mobileOpen = false, onClose }) {
  const { user, role, isAuthenticated, isAdmin, logout } = useAuth();

  const renderLinks = (items) =>
    items.map(({ to, label, icon: Icon }) => (
      <NavLink
        key={to}
        to={to}
        onClick={onClose}
        className={({ isActive }) =>
          `group flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
            isActive
              ? 'bg-[#087E8B] text-white shadow-sm'
              : 'text-slate-200 hover:bg-white/10 hover:text-white'
          }`
        }
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
      </NavLink>
    ));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B3558] text-white">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#087E8B] text-white">
            <Headphones className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-white">
              ShopAssist India
            </p>
            <p className="truncate text-[11px] text-slate-300">
              AI Support Portal
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Main navigation">
        {!isAdmin && (
          <div>
            <p className="mb-2 px-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Customer Support
            </p>
            <div className="space-y-1">{renderLinks(PRIMARY_NAV)}</div>
          </div>
        )}

        {isAdmin && (
          <div>
            <p className="mb-2 px-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Administration
            </p>
            <div className="space-y-1">{renderLinks(ADMIN_NAV)}</div>
          </div>
        )}
      </nav>

      {/* Account footer */}
      <div className="border-t border-white/10 p-4">
        {isAuthenticated ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#087E8B] text-xs font-semibold uppercase text-white">
                {(user?.full_name || user?.username || 'U').slice(0, 2)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {user?.full_name || user?.username}
                </p>
                <p className="flex items-center gap-1 truncate text-[11px] text-slate-300">
                  <ShieldCheck className="h-3 w-3 text-[#16A36A]" />
                  <span className="capitalize">{role}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                logout();
                if (onClose) onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <NavLink
            to="/login"
            onClick={onClose}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#087E8B] px-3 py-2.5 text-sm font-medium text-white transition hover:bg-[#066974]"
          >
            <LogIn className="h-4 w-4" />
            Sign In
          </NavLink>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B3558]/50 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] shrink-0 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
