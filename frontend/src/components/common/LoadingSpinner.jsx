import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ size = 'md', label = '', className = '' }) {
  const sizeClass =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-8 w-8' : 'h-5 w-5';

  return (
    <div className={`inline-flex items-center gap-2.5 text-[#263445] ${className}`}>
      <Loader2 className={`${sizeClass} animate-spin text-[#087E8B]`} />
      {label && <span className="text-sm font-medium text-slate-600">{label}</span>}
    </div>
  );
}
