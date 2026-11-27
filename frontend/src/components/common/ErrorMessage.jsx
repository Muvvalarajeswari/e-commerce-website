import { AlertCircle, RefreshCw } from 'lucide-react';

export default function ErrorMessage({
  title = 'Unable to complete request',
  message,
  onRetry,
  className = '',
}) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={`flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50/90 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          {title && <p className="font-semibold text-red-900">{title}</p>}
          <p className="mt-0.5 text-red-700">{message}</p>
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
