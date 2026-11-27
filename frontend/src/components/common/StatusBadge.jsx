import { formatStatusLabel } from '../../utils/formatters';

const STATUS_STYLES = {
  // Positive / Emerald (#16A36A)
  active: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  delivered: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  in_stock: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  online: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  paid: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  completed: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  processed: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  approved: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  resellable: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',
  ready: 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25',

  // Active / In-progress / Teal (#087E8B)
  processing: 'bg-[#087E8B]/10 text-[#087E8B] border-[#087E8B]/25',
  shipped: 'bg-[#087E8B]/10 text-[#087E8B] border-[#087E8B]/25',
  in_transit: 'bg-[#087E8B]/10 text-[#087E8B] border-[#087E8B]/25',
  out_for_delivery: 'bg-[#087E8B]/10 text-[#087E8B] border-[#087E8B]/25',

  // Neutral / Pending / Superseded
  pending: 'bg-slate-100 text-[#263445] border-slate-200',
  pending_review: 'bg-amber-50 text-amber-800 border-amber-200',
  not_shipped: 'bg-slate-100 text-[#263445] border-slate-200',
  superseded: 'bg-slate-100 text-slate-600 border-slate-200',
  returned: 'bg-slate-100 text-slate-700 border-slate-300',

  // Negative / Error
  failed: 'bg-red-50 text-red-700 border-red-200',
  damaged: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  out_of_stock: 'bg-red-50 text-red-700 border-red-200',
};

export default function StatusBadge({ status, label, dot = false, className = '' }) {
  const key = String(status || 'unknown').toLowerCase().replace(/\s+/g, '_');
  const style = STATUS_STYLES[key] || 'bg-slate-100 text-[#263445] border-slate-200';
  const displayLabel = label || formatStatusLabel(status);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium tracking-tight ${style} ${className}`}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            key === 'active' || key === 'online' || key === 'delivered' || key === 'in_stock'
              ? 'bg-[#16A36A]'
              : key === 'failed' || key === 'cancelled' || key === 'out_of_stock'
              ? 'bg-red-600'
              : key === 'processing' || key === 'in_transit' || key === 'shipped'
              ? 'bg-[#087E8B]'
              : 'bg-slate-400'
          }`}
        />
      )}
      {displayLabel}
    </span>
  );
}
