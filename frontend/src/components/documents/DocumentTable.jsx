import { AlertCircle, History } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { formatDateTime } from '../../utils/formatters';

export default function DocumentTable({
  documents = [],
  onViewHistory,
}) {
  if (!documents.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-[#F7F9FC] p-8 text-center">
        <p className="text-sm font-medium text-[#0B3558]">No documents found</p>
        <p className="mt-1 text-xs text-slate-500">
          Upload a policy or product document above, or adjust your filter.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-[#F7F9FC] text-xs font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="whitespace-nowrap px-4 py-3">Document Name</th>
            <th className="whitespace-nowrap px-4 py-3">Category</th>
            <th className="whitespace-nowrap px-4 py-3">Product ID</th>
            <th className="whitespace-nowrap px-4 py-3">Version</th>
            <th className="whitespace-nowrap px-4 py-3">Doc Status</th>
            <th className="whitespace-nowrap px-4 py-3">Version State</th>
            <th className="whitespace-nowrap px-4 py-3">Ingestion</th>
            <th className="whitespace-nowrap px-4 py-3">Updated Date</th>
            <th className="whitespace-nowrap px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {documents.map((doc) => {
            const versionStatus = String(doc.version_status || '').toLowerCase();
            const activeLabel = doc.is_active
              ? 'Active'
              : versionStatus === 'superseded'
              ? 'Superseded'
              : 'Inactive';

            return (
              <tr
                key={`${doc.document_id}-${doc.version_id}`}
                className="transition hover:bg-[#F7F9FC]/70"
              >
                <td className="px-4 py-3.5">
                  <div className="font-medium text-[#0B3558]">{doc.title}</div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    Doc #{doc.document_id} · {doc.chunk_count ?? 0} chunks
                  </div>
                </td>

                <td className="whitespace-nowrap px-4 py-3.5">
                  <span className="rounded bg-[#087E8B]/10 px-2 py-0.5 text-xs font-medium capitalize text-[#087E8B]">
                    {doc.category || 'general'}
                  </span>
                </td>

                <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-[#263445]">
                  {doc.product_id || <span className="text-slate-400">General</span>}
                </td>

                <td className="whitespace-nowrap px-4 py-3.5 font-medium text-[#0B3558]">
                  v{doc.version_number}
                </td>

                <td className="whitespace-nowrap px-4 py-3.5">
                  <StatusBadge status={doc.document_status} dot />
                </td>

                <td className="whitespace-nowrap px-4 py-3.5">
                  <StatusBadge
                    status={doc.is_active ? 'active' : 'superseded'}
                    label={activeLabel}
                  />
                </td>

                <td className="px-4 py-3.5">
                  <StatusBadge status={doc.version_status} dot />
                  {doc.error_message && (
                    <p
                      className="mt-1 flex max-w-[200px] items-start gap-1 text-xs text-red-600"
                      title={doc.error_message}
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{doc.error_message}</span>
                    </p>
                  )}
                </td>

                <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                  {formatDateTime(doc.uploaded_at)}
                </td>

                <td className="whitespace-nowrap px-4 py-3.5 text-right">
                  {onViewHistory && (
                    <button
                      type="button"
                      onClick={() => onViewHistory(doc)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#263445] transition hover:border-[#087E8B] hover:text-[#087E8B]"
                    >
                      <History className="h-3.5 w-3.5" />
                      Versions
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
