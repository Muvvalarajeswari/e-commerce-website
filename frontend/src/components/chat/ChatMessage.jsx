import { AlertTriangle, Bot, FileText, User } from 'lucide-react';
import {
  formatDateTime,
  getSourceTitle,
  parseAnswerSampleWarning,
} from '../../utils/formatters';

function renderInlineBold(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0B3558]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

const ORDER_DETAIL_KEYS = new Set([
  'order',
  'order status',
  'payment status',
  'courier',
  'tracking number',
  'delivery date',
  'estimated delivery',
  'shipment status',
  'order date',
  'total amount paid',
  'order total',
  'lower-priced option',
]);

function renderLineContent(text) {
  const keyValMatch = String(text).match(/^([^:]{2,28}):\s+(.+)$/);
  if (keyValMatch && ORDER_DETAIL_KEYS.has(keyValMatch[1].trim().toLowerCase())) {
    return (
      <>
        <span className="font-semibold text-[#0B3558]">{keyValMatch[1]}:</span>{' '}
        <span>{renderInlineBold(keyValMatch[2])}</span>
      </>
    );
  }
  return renderInlineBold(text);
}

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
              {renderLineContent(item)}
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
            {renderLineContent(trimmed)}
          </p>
        );
      }
    }
  });

  flushList('end');

  return <div className="space-y-1.5">{blocks}</div>;
}

function tryParseOrderOptionLine(line) {
  const trimmed = line.trim();
  if (!/^Order:\s+/i.test(trimmed) || !trimmed.includes('|')) {
    return null;
  }

  const order = {};
  for (const part of trimmed.split('|')) {
    const match = part.trim().match(/^([^:]+):\s*(.+)$/);
    if (!match) continue;
    const key = match[1].trim().toLowerCase();
    const value = match[2].trim();

    if (key === 'order') order.orderNumber = value;
    else if (key === 'status') order.status = value;
    else if (key === 'date') order.date = value;
    else if (key === 'products') order.products = value;
    else if (key === 'return') order.returnInfo = value;
    else if (key === 'refund') order.refundInfo = value;
  }

  if (!order.orderNumber) return null;
  return order;
}

function tryParseProductCard(block) {
  const lines = block
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 3 || !/^Product:\s+/i.test(lines[0])) {
    return null;
  }

  const product = {};
  for (const line of lines) {
    const match = line.match(/^([^:]+):\s*(.+)$/);
    if (!match) return null;
    const key = match[1].trim().toLowerCase();
    const value = match[2].trim();

    if (key === 'product') product.name = value;
    else if (key === 'product id') product.productId = value;
    else if (key === 'category') product.category = value;
    else if (key === 'price') product.price = value;
    else if (key === 'available quantity') product.quantity = value;
    else if (key === 'availability') product.availability = value;
  }

  if (!product.name || (!product.productId && !product.price)) {
    return null;
  }

  return product;
}

function pushTextSegment(segments, text) {
  const trimmed = text.trim();
  if (!trimmed) return;
  const lastSegment = segments[segments.length - 1];
  if (lastSegment && lastSegment.type === 'text') {
    lastSegment.content += `\n\n${trimmed}`;
  } else {
    segments.push({ type: 'text', content: trimmed });
  }
}

function buildAnswerSegments(text) {
  if (!text) return [];
  const blocks = String(text).replace(/\r\n/g, '\n').split(/\n\s*\n/);
  const segments = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    const product = tryParseProductCard(trimmed);
    if (product) {
      const lastSegment = segments[segments.length - 1];
      if (lastSegment && lastSegment.type === 'products') {
        lastSegment.items.push(product);
      } else {
        segments.push({ type: 'products', items: [product] });
      }
      continue;
    }

    const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
    const hasOrderOptions = lines.some((l) => tryParseOrderOptionLine(l) !== null);
    if (hasOrderOptions) {
      let textBuffer = [];
      for (const line of lines) {
        const parsedOrder = tryParseOrderOptionLine(line);
        if (parsedOrder) {
          if (textBuffer.length > 0) {
            pushTextSegment(segments, textBuffer.join('\n'));
            textBuffer = [];
          }
          const lastSegment = segments[segments.length - 1];
          if (lastSegment && lastSegment.type === 'orders') {
            lastSegment.items.push(parsedOrder);
          } else {
            segments.push({ type: 'orders', items: [parsedOrder] });
          }
        } else {
          textBuffer.push(line);
        }
      }
      if (textBuffer.length > 0) {
        pushTextSegment(segments, textBuffer.join('\n'));
      }
      continue;
    }

    pushTextSegment(segments, trimmed);
  }

  return segments;
}

function ProductInventoryTable({ items }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
        <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Product</th>
            <th className="px-3 py-2">ID</th>
            <th className="px-3 py-2">Category</th>
            <th className="px-3 py-2 text-right">Price</th>
            <th className="px-3 py-2 text-right">Stock</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {items.map((product, idx) => {
            const isInStock =
              !product.availability ||
              product.availability.toLowerCase().includes('in stock');

            return (
              <tr key={`${product.productId || product.name}-${idx}`}>
                <td className="px-3 py-2 font-medium text-[#0B3558]">
                  {product.name}
                </td>
                <td className="px-3 py-2 font-mono text-slate-600">
                  {product.productId || '—'}
                </td>
                <td className="px-3 py-2 text-slate-600">
                  {product.category && product.category !== 'None'
                    ? product.category
                    : '—'}
                </td>
                <td className="px-3 py-2 text-right font-semibold text-[#0B3558]">
                  {product.price || '—'}
                </td>
                <td
                  className={`px-3 py-2 text-right font-medium ${
                    isInStock ? 'text-[#16A36A]' : 'text-red-600'
                  }`}
                >
                  {product.availability || (isInStock ? 'In stock' : 'Out of stock')}
                  {product.quantity != null ? ` (${product.quantity})` : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function getOrderStatusTextClass(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'delivered') return 'text-[#16A36A]';
  if (s === 'cancelled' || s === 'failed') return 'text-red-600';
  if (s === 'processing' || s === 'shipped' || s === 'in_transit' || s === 'out_for_delivery') {
    return 'text-[#087E8B]';
  }
  return 'text-slate-600';
}

function OrderListTable({ items }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
        <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Order</th>
            <th className="px-3 py-2">Products</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {items.map((order, idx) => (
            <tr key={`${order.orderNumber}-${idx}`}>
              <td className="px-3 py-2 align-top font-mono font-semibold text-[#0B3558]">
                {order.orderNumber}
              </td>
              <td className="px-3 py-2 align-top text-[#263445]">
                <p>{order.products || '—'}</p>
                {(order.returnInfo || order.refundInfo) && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {order.returnInfo ? `Return: ${order.returnInfo}` : ''}
                    {order.returnInfo && order.refundInfo ? ' · ' : ''}
                    {order.refundInfo ? `Refund: ${order.refundInfo}` : ''}
                  </p>
                )}
              </td>
              <td
                className={`px-3 py-2 align-top font-semibold capitalize ${getOrderStatusTextClass(
                  order.status
                )}`}
              >
                {order.status || '—'}
              </td>
              <td className="px-3 py-2 align-top whitespace-nowrap text-slate-500">
                {order.date || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StructuredAnswerBody({ text }) {
  const segments = buildAnswerSegments(text);
  if (segments.length === 0) return null;

  return (
    <div className="space-y-3">
      {segments.map((segment, idx) => {
        if (segment.type === 'products') {
          return <ProductInventoryTable key={`products-${idx}`} items={segment.items} />;
        }

        if (segment.type === 'orders') {
          return <OrderListTable key={`orders-${idx}`} items={segment.items} />;
        }

        return <FormattedAnswerText key={`text-${idx}`} text={segment.content} />;
      })}
    </div>
  );
}

function getSourceKey(src) {
  return `doc-${src.document_id ?? ''}-${src.version_id ?? ''}-${src.chunk_id ?? ''}`;
}

export default function ChatMessage({
  sender = 'assistant',
  content,
  sources = [],
  timestamp,
  showSources = true,
}) {
  const isUser = sender === 'user';
  const { isSampleData, cleanAnswer } = isUser
    ? { isSampleData: false, cleanAnswer: content }
    : parseAnswerSampleWarning(content);

  // Deduplicate retrieved policy document chunks (skip live DB product/order entries)
  const uniqueSources = [];
  const seen = new Set();
  for (const src of sources || []) {
    if (!src || typeof src !== 'object') continue;
    if (src.document_id == null && !src.document_title) continue;
    const key = getSourceKey(src);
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

              <StructuredAnswerBody text={cleanAnswer} />
            </div>
          )}
        </div>

        {/* Retrieved Document Sources */}
        {showSources && !isUser && uniqueSources.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-3">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0B3558]">
              <FileText className="h-3.5 w-3.5 text-[#087E8B]" />
              Retrieved Source Documents ({uniqueSources.length})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {uniqueSources.map((src, idx) => (
                <div
                  key={`${getSourceKey(src)}-${idx}`}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <p className="truncate font-semibold text-[#0B3558]">
                    {getSourceTitle(src)}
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
