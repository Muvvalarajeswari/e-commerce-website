export function formatINR(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateOnly(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatStatusLabel(status) {
  if (!status) return 'Unknown';
  return String(status)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const SAMPLE_WARNING_PREFIX =
  'Important: The retrieved information comes from sample, fictional or testing documents.';

export function parseAnswerSampleWarning(answerText) {
  if (!answerText) {
    return { isSampleData: false, cleanAnswer: '' };
  }

  const normalized = answerText.toLowerCase();
  const isSample =
    normalized.includes('sample, fictional or testing documents') ||
    normalized.includes('not been verified as an official store policy');

  if (!isSample) {
    return { isSampleData: false, cleanAnswer: answerText };
  }

  // Strip the exact backend SAMPLE_WARNING prefix so we can render it in a dedicated banner
  const fullPrefix =
    'Important: The retrieved information comes from sample, fictional or testing documents. It has not been verified as an official store policy.';
  const cleaned = answerText.replace(fullPrefix, '').trim();

  return {
    isSampleData: true,
    cleanAnswer: cleaned || answerText,
  };
}

/**
 * Format a chat source entry (policy chunk or live database source) into a readable label.
 */
export function getSourceTitle(src, { includeVersion = false } = {}) {
  if (!src || typeof src !== 'object') return 'Database Source';
  if (src.document_title) {
    return includeVersion && src.version_number != null
      ? `${src.document_title} (v${src.version_number})`
      : src.document_title;
  }
  if (src.document_id != null) return `Document #${src.document_id}`;
  if (src.source_type === 'products') return 'Live Product Inventory';
  if (src.source_type === 'customer_orders') return 'Live Customer Orders';
  return src.source_type || 'Database Source';
}
