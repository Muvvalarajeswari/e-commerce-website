import { AlertTriangle, Bot, FileText, User } from 'lucide-react';
import { formatDateTime, parseAnswerSampleWarning } from '../../utils/formatters';

function FormattedAnswerText({ text }) {
  if (!text) return null;

  const lines = text.split('\n');
  const blocks = [];
  let listItems = [];

  const flushList = (keyPrefix) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`list-${keyPrefix}`} className="my-2 space-y-1.5 pl-4">
          {listItems.map((item, idx) => (
            <li key={idx} className="list-disc text-sm leading-relaxed text-[#263445]">
              {item}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);

    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
    } else {
      flushList(index);
      if (trimmed) {
        blocks.push(
          <p key={`p-${index}`} className="text-sm leading-relaxed text-[#263445]">
            {trimmed}
          </p>
        );
      }
    }
  });

  flushList('end');

  return <div className="space-y-2">{blocks}</div>;
}

export default function ChatMessage({
  sender = 'assistant',
  content,
  sources = [],
  timestamp,
}) {
  const isUser = sender === 'user';
  const { isSampleData, cleanAnswer } = isUser
    ? { isSampleData: false, cleanAnswer: content }
    : parseAnswerSampleWarning(content);

  // Deduplicate source documents by document_id + version_id + chunk_id
  const uniqueSources = [];
  const seen = new Set();
  for (const src of sources || []) {
    const key = `${src.document_id ?? ''}-${src.version_id ?? ''}-${src.chunk_id ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueSources.push(src);
    }
  }

  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B3558] text-white">
          <Bot className="h-4 w-4" />
        </div>
      )}

      <div
        className={`max-w-2xl space-y-2 ${
          isUser ? 'items-end text-right' : 'items-start text-left'
        }`}
      >
        <div
          className={`rounded-xl px-4 py-3 text-left shadow-card ${
            isUser
              ? 'bg-[#087E8B] text-white'
              : 'border border-slate-200 bg-white text-[#263445]'
          }`}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-white">
              {content}
            </p>
          ) : (
            <div className="space-y-3">
              {isSampleData && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span>
                    <strong className="font-semibold">Sample / Test Policy Data:</strong>{' '}
                    Retrieved from sample or testing documents, not an official store policy.
                  </span>
                </div>
              )}

              <FormattedAnswerText text={cleanAnswer} />
            </div>
          )}
        </div>

        {/* Retrieved Document Sources */}
        {!isUser && uniqueSources.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-3">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0B3558]">
              <FileText className="h-3.5 w-3.5 text-[#087E8B]" />
              Retrieved Source Documents ({uniqueSources.length})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {uniqueSources.map((src, idx) => (
                <div
                  key={`${src.document_id}-${src.chunk_id}-${idx}`}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <p className="truncate font-semibold text-[#0B3558]">
                    {src.document_title || `Document #${src.document_id}`}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                    {src.category && (
                      <span className="rounded bg-[#087E8B]/10 px-1.5 py-0.5 font-medium capitalize text-[#087E8B]">
                        {src.category}
                      </span>
                    )}
                    {src.product_id && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-[#263445]">
                        {src.product_id}
                      </span>
                    )}
                    {src.version_number != null && (
                      <span>v{src.version_number}</span>
                    )}
                    {src.chunk_id != null && (
                      <span className="text-slate-400">Chunk #{src.chunk_id}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {timestamp && (
          <p className="px-1 text-[11px] text-slate-400">
            {formatDateTime(timestamp)}
          </p>
        )}
      </div>

      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#087E8B]/15 text-[#087E8B]">
          <User className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}
