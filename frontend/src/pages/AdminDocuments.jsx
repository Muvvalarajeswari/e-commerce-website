import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  FileUp,
  FolderKanban,
  RefreshCw,
  Search,
  Shield,
  X,
} from 'lucide-react';
import PageLayout from '../components/layout/PageLayout';
import DocumentTable from '../components/documents/DocumentTable';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import {
  getDocumentVersionHistory,
  listDocumentHistory,
  uploadDocument,
} from '../services/documentService';
import { formatDateTime } from '../utils/formatters';

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.xlsx', '.txt'];
const CATEGORY_SUGGESTIONS = [
  'warranty',
  'return',
  'refund',
  'exchange',
  'delivery',
  'cancellation',
  'extended_warranty',
  'general',
];

export default function AdminDocuments() {
  const { isAdmin, user } = useAuth();

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [productFilter, setProductFilter] = useState('');

  // Upload form state
  const [showUploadPanel, setShowUploadPanel] = useState(true);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('warranty');
  const [productId, setProductId] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);

  // Version history modal state
  const [versionModalDoc, setVersionModalDoc] = useState(null);
  const [versionHistory, setVersionHistory] = useState(null);
  const [versionLoading, setVersionLoading] = useState(false);
  const [versionError, setVersionError] = useState('');

  const loadDocuments = useCallback(
    async (filterValue = productFilter) => {
      if (!isAdmin) return;
      setLoading(true);
      setError('');
      try {
        const data = await listDocumentHistory(filterValue);
        setDocuments(data?.documents || []);
      } catch (err) {
        setError(extractApiError(err, 'Unable to load document history.'));
      } finally {
        setLoading(false);
      }
    },
    [isAdmin, productFilter]
  );

  useEffect(() => {
    loadDocuments('');
  }, [isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  // Automatically poll while any document version is still ingesting
  const hasProcessing = useMemo(
    () => documents.some((d) => String(d.version_status).toLowerCase() === 'processing'),
    [documents]
  );

  useEffect(() => {
    if (!isAdmin || !hasProcessing) return;
    const timer = setInterval(() => {
      loadDocuments(productFilter);
    }, 3500);
    return () => clearInterval(timer);
  }, [isAdmin, hasProcessing, loadDocuments, productFilter]);

  const stats = useMemo(() => {
    const uniqueDocs = new Set(documents.map((d) => d.document_id)).size;
    const activeVersions = documents.filter((d) => d.is_active).length;
    const processingCount = documents.filter(
      (d) => String(d.version_status).toLowerCase() === 'processing'
    ).length;
    const failedCount = documents.filter(
      (d) => String(d.version_status).toLowerCase() === 'failed'
    ).length;
    return { uniqueDocs, activeVersions, processingCount, failedCount };
  }, [documents]);

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadError('');
    setUploadSuccess('');

    const cleanTitle = title.trim();
    const cleanCategory = category.trim();
    const cleanProductId = productId.trim();

    if (!cleanTitle || !cleanCategory || !file) {
      setUploadError('Please provide a document title, category, and file.');
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
      setUploadError('Unsupported file format. Upload PDF, DOCX, XLSX, or TXT.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    try {
      const res = await uploadDocument(
        {
          title: cleanTitle,
          category: cleanCategory,
          product_id: cleanProductId || null,
          file,
        },
        (progressEvent) => {
          if (progressEvent.total) {
            setUploadProgress(
              Math.round((progressEvent.loaded * 100) / progressEvent.total)
            );
          }
        }
      );

      setUploadSuccess(
        `${res.message} Document #${res.document_id} · Version ${res.version_number} (${res.status}).`
      );
      setTitle('');
      setProductId('');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      await loadDocuments(productFilter);
    } catch (err) {
      setUploadError(extractApiError(err, 'Document upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleViewHistory = async (doc) => {
    setVersionModalDoc(doc);
    setVersionHistory(null);
    setVersionError('');
    setVersionLoading(true);

    try {
      const data = await getDocumentVersionHistory(doc.document_id);
      setVersionHistory(data);
    } catch (err) {
      setVersionError(extractApiError(err, 'Unable to load version history.'));
    } finally {
      setVersionLoading(false);
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    loadDocuments(productFilter);
  };

  return (
    <PageLayout
      title="Admin · Document Management"
      subtitle="Upload policy documents, monitor background ingestion jobs, and manage active/superseded versions"
      statusBadge={
        isAdmin
          ? { status: 'active', label: `Admin: ${user?.username || 'admin'}` }
          : null
      }
      actions={
        isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowUploadPanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#066974]"
            >
              <FileUp className="h-3.5 w-3.5" />
              {showUploadPanel ? 'Hide Upload Form' : 'Upload Document'}
            </button>
            <button
              type="button"
              onClick={() => loadDocuments(productFilter)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#263445] hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        )
      }
    >
      {!isAdmin ? (
        <div className="mx-auto mt-8 max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B3558]/10 text-[#0B3558]">
            <Shield className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[#0B3558]">
            Administrator Authentication Required
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Document ingestion and version history endpoints require an administrator
            session. Sign in with your admin credentials to continue.
          </p>
          <Link
            to="/login"
            state={{ mode: 'admin' }}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#066974]"
          >
            <Shield className="h-4 w-4" />
            Sign In as Administrator
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Metrics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Total Documents
              </p>
              <p className="mt-2 text-2xl font-bold text-[#0B3558]">
                {stats.uniqueDocs}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Active Versions
              </p>
              <p className="mt-2 text-2xl font-bold text-[#16A36A]">
                {stats.activeVersions}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Ingestion Running
              </p>
              <p className="mt-2 text-2xl font-bold text-[#087E8B]">
                {stats.processingCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Failed Jobs
              </p>
              <p className="mt-2 text-2xl font-bold text-red-600">
                {stats.failedCount}
              </p>
            </div>
          </div>

          {/* Upload Document Card */}
          {showUploadPanel && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#0B3558]">
                    Upload New Document or Version
                  </h2>
                  <p className="text-xs text-slate-500">
                    Re-uploading with the same title and product ID creates a new version
                    and supersedes the previous active version once ingestion succeeds.
                  </p>
                </div>
              </div>

              {uploadSuccess && (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-4 py-3 text-xs font-medium text-[#16A36A]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{uploadSuccess}</span>
                </div>
              )}

              <ErrorMessage message={uploadError} className="mb-4" />

              <form onSubmit={handleUploadSubmit} className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="doc-title"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                  >
                    Document Title *
                  </label>
                  <input
                    id="doc-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Samsung Galaxy Warranty Policy"
                    required
                    maxLength={200}
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="doc-category"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                  >
                    Category *
                  </label>
                  <input
                    id="doc-category"
                    list="policy-category-list"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. warranty, return, refund, exchange"
                    required
                    maxLength={100}
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                  <datalist id="policy-category-list">
                    {CATEGORY_SUGGESTIONS.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="doc-product-id"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                  >
                    Product ID (Optional for general policies)
                  </label>
                  <input
                    id="doc-product-id"
                    type="text"
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    placeholder="e.g. MOB-1001"
                    maxLength={100}
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="doc-file"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                  >
                    Document File * (PDF, DOCX, XLSX, TXT)
                  </label>
                  <input
                    ref={fileInputRef}
                    id="doc-file"
                    type="file"
                    accept=".pdf,.docx,.xlsx,.txt"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] file:mr-3 file:rounded-md file:border-0 file:bg-[#0B3558] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-[#087E8B]"
                  />
                </div>

                {uploading && (
                  <div className="sm:col-span-2">
                    <div className="mb-1 flex justify-between text-xs font-medium text-[#0B3558]">
                      <span>Uploading document to ingestion pipeline...</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-[#087E8B] transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3 sm:col-span-2">
                  <button
                    type="submit"
                    disabled={uploading}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974] disabled:opacity-60"
                  >
                    <FileUp className="h-4 w-4" />
                    {uploading ? 'Uploading...' : 'Upload & Schedule Ingestion'}
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setTitle('');
                      setCategory('warranty');
                      setProductId('');
                      setFile(null);
                      setUploadError('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-[#263445] hover:bg-slate-50"
                  >
                    Clear
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Document Listing Table Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-5 w-5 text-[#087E8B]" />
                <h2 className="text-base font-semibold text-[#0B3558]">
                  Document Versions &amp; Ingestion Status
                </h2>
                {hasProcessing && (
                  <StatusBadge status="processing" label="Auto-refreshing" dot />
                )}
              </div>

              <form onSubmit={handleFilterSubmit} className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={productFilter}
                    onChange={(e) => setProductFilter(e.target.value)}
                    placeholder="Filter by Product ID..."
                    className="rounded-lg border border-slate-200 bg-[#F7F9FC] py-1.5 pl-8 pr-3 text-xs text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0B3558] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#087E8B]"
                >
                  Filter
                </button>
              </form>
            </div>

            {error && (
              <ErrorMessage
                message={error}
                onRetry={() => loadDocuments(productFilter)}
                className="mb-4"
              />
            )}

            {loading && documents.length === 0 ? (
              <div className="py-12 text-center">
                <LoadingSpinner size="md" label="Loading documents..." />
              </div>
            ) : (
              <DocumentTable
                documents={documents}
                onViewHistory={handleViewHistory}
              />
            )}
          </section>
        </div>
      )}

      {/* Version History Modal */}
      {versionModalDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3558]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-[#0B3558]">
                  Version History · {versionModalDoc.title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Document #{versionModalDoc.document_id} · Category:{' '}
                  {versionModalDoc.category} · Product:{' '}
                  {versionModalDoc.product_id || 'General'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVersionModalDoc(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B3558]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              {versionLoading ? (
                <div className="py-8 text-center">
                  <LoadingSpinner size="sm" label="Loading version history..." />
                </div>
              ) : versionError ? (
                <ErrorMessage message={versionError} />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-[#F7F9FC] font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Version</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5">Active</th>
                        <th className="px-3.5 py-2.5">Chunks</th>
                        <th className="px-3.5 py-2.5">Uploaded</th>
                        <th className="px-3.5 py-2.5">Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {(versionHistory?.versions || []).map((v) => (
                        <tr key={v.version_id}>
                          <td className="px-3.5 py-2.5 font-semibold text-[#0B3558]">
                            v{v.version_number}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <StatusBadge status={v.status} dot />
                          </td>
                          <td className="px-3.5 py-2.5">
                            <StatusBadge
                              status={v.is_active ? 'active' : 'superseded'}
                              label={v.is_active ? 'Active' : 'Superseded'}
                            />
                          </td>
                          <td className="px-3.5 py-2.5">{v.chunk_count ?? 0}</td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            {formatDateTime(v.uploaded_at)}
                          </td>
                          <td className="px-3.5 py-2.5 text-red-600">
                            {v.error_message || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </PageLayout>
  );
}
