import { useState } from 'react';
import { Send, Tag, X } from 'lucide-react';

export default function MessageInput({
  onSend,
  disabled = false,
  placeholder = 'Ask about order tracking, product prices, warranty, returns, or refunds...',
  productId = '',
  onClearProductId,
}) {
  const [text, setText] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-200 bg-white p-3 sm:p-4"
    >
      {productId && (
        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#087E8B]/25 bg-[#087E8B]/10 px-2.5 py-1 text-xs font-medium text-[#087E8B]">
            <Tag className="h-3 w-3" />
            Product context: {productId}
            {onClearProductId && (
              <button
                type="button"
                onClick={onClearProductId}
                className="ml-0.5 rounded hover:bg-[#087E8B]/20"
                aria-label="Clear product context"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        </div>
      )}

      <div className="flex items-end gap-2.5">
        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          maxLength={2000}
          placeholder={placeholder}
          aria-label="Chat message input"
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20 disabled:cursor-not-allowed disabled:opacity-60"
        />

        <button
          type="submit"
          disabled={disabled || !text.trim()}
          className="inline-flex h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#087E8B] px-4 text-sm font-medium text-white transition hover:bg-[#066974] focus:outline-none focus:ring-2 focus:ring-[#087E8B] focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </div>
    </form>
  );
}
