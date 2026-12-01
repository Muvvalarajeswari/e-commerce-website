import { useEffect, useRef } from 'react';
import { Bot, Sparkles } from 'lucide-react';
import ChatMessage from './ChatMessage';
import MessageInput from './MessageInput';
import LoadingSpinner from '../common/LoadingSpinner';
import ErrorMessage from '../common/ErrorMessage';
import StatusBadge from '../common/StatusBadge';

export default function ChatWindow({
  title = 'AI Support Assistant',
  subtitle = 'Connected to live orders, product catalogue, and RAG policy knowledge base',
  isOnline = true,
  messages = [],
  sending = false,
  error = '',
  onDismissError,
  onSendMessage,
  quickPrompts = [],
  productId = '',
  onClearProductId,
  inputPlaceholder,
  showSources = true,
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      {/* Assistant Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B3558] text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#0B3558] sm:text-base">
                {title}
              </h2>
              <StatusBadge
                status={isOnline ? 'online' : 'failed'}
                label={isOnline ? 'Online' : 'Offline'}
                dot
              />
            </div>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 space-y-5 overflow-y-auto bg-[#F7F9FC] p-4 sm:p-6">
        {messages.length === 0 && !sending ? (
          <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B3558]/10 text-[#0B3558]">
              <Sparkles className="h-6 w-6 text-[#087E8B]" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[#0B3558]">
              How can we assist you today?
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Ask about your orders, product prices and stock, warranty coverage, returns, refunds, or exchanges.
            </p>

            {quickPrompts.length > 0 && (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-[#263445] transition hover:border-[#087E8B] hover:text-[#087E8B]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => (
            <ChatMessage
              key={msg.id}
              sender={msg.sender}
              content={msg.content}
              sources={msg.sources}
              timestamp={msg.timestamp}
              showSources={showSources}
            />
          ))
        )}

        {sending && (
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B3558] text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
              <LoadingSpinner size="sm" label="Retrieving records and generating response..." />
            </div>
          </div>
        )}

        {error && (
          <ErrorMessage
            title="Chat request failed"
            message={error}
            onRetry={onDismissError}
          />
        )}

        <div ref={bottomRef} />
      </div>

      {/* Bottom Input */}
      <MessageInput
        onSend={onSendMessage}
        disabled={sending}
        productId={productId}
        onClearProductId={onClearProductId}
        placeholder={inputPlaceholder}
      />
    </div>
  );
}
