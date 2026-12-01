import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  X,
} from 'lucide-react';
import PageLayout from '../components/layout/PageLayout';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import {
  createAdminProduct,
  listAdminProducts,
  updateAdminProduct,
  uploadAdminProductsCsv,
} from '../services/adminService';
import { formatDateTime, formatINR } from '../utils/formatters';

const CATEGORY_SUGGESTIONS = ['Mobiles', 'Laptops', 'Accessories', 'Audio', 'Electronics'];

const INITIAL_PRODUCT_FORM = {
  product_id: '',
  product_name: '',
  category: '',
  price: '',
  stock_quantity: '',
  description: '',
};

function formatCsvApiError(err) {
  const detail = err?.response?.data?.detail;
  if (detail && typeof detail === 'object') {
    const base = detail.message || 'CSV upload failed.';
    if (Array.isArray(detail.missing_columns) && detail.missing_columns.length > 0) {
      return `${base} Missing columns: ${detail.missing_columns.join(', ')}.`;
    }
    if (Array.isArray(detail.unexpected_columns) && detail.unexpected_columns.length > 0) {
      return `${base} Unexpected columns: ${detail.unexpected_columns.join(', ')}.`;
    }
    if (Array.isArray(detail.invalid_rows) && detail.invalid_rows.length > 0) {
      const sample = detail.invalid_rows
        .slice(0, 3)
        .map((r) => `Row ${r.row}`)
        .join(', ');
      return `${base} Check ${sample}${detail.invalid_rows.length > 3 ? ' and others' : ''}.`;
    }
  }
  return extractApiError(err, 'CSV upload failed.');
}

export default function AdminProducts() {
  const { isAdmin, user } = useAuth();

  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Upload/Create panel state
  const [showCreatePanel, setShowCreatePanel] = useState(true);
  const [activeMode, setActiveMode] = useState('single'); // 'single' | 'csv'

  // Single product form
  const [form, setForm] = useState(INITIAL_PRODUCT_FORM);
  const [creating, setCreating] = useState(false);
  const [createSuccess, setCreateSuccess] = useState('');
  const [createError, setCreateError] = useState('');

  // CSV bulk upload form
  const [csvFile, setCsvFile] = useState(null);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvProgress, setCsvProgress] = useState(0);
  const [csvSuccess, setCsvSuccess] = useState('');
  const [csvError, setCsvError] = useState('');
  const csvInputRef = useRef(null);

  // Edit product modal
  const [editingProduct, setEditingProduct] = useState(null);
  const [editForm, setEditForm] = useState({
    product_name: '',
    category: '',
    price: '',
    stock_quantity: '',
    description: '',
    is_active: true,
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const loadProducts = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const data = await listAdminProducts({ limit: 100, offset: 0 });
      setProducts(data?.products || []);
      setTotalProducts(data?.total ?? (data?.products?.length || 0));
    } catch (err) {
      setError(extractApiError(err, 'Unable to load products.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const stats = useMemo(() => {
    const activeCount = products.filter((p) => p.is_active).length;
    const inStockCount = products.filter((p) => p.is_active && Number(p.stock_quantity) > 0).length;
    const outOfStockCount = products.filter((p) => Number(p.stock_quantity) <= 0).length;
    return { activeCount, inStockCount, outOfStockCount };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.product_id?.toLowerCase().includes(q) ||
        p.product_name?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreateSuccess('');

    const productId = form.product_id.trim().toUpperCase();
    const productName = form.product_name.trim();
    const price = Number(form.price);
    const stock = Number(form.stock_quantity);

    if (!productId || !productName) {
      setCreateError('Product ID and product name are required.');
      return;
    }
    if (Number.isNaN(price) || price < 0) {
      setCreateError('Price must be 0 or greater.');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setCreateError('Stock quantity must be a whole number (0 or greater).');
      return;
    }

    setCreating(true);
    try {
      const created = await createAdminProduct({
        product_id: productId,
        product_name: productName,
        category: form.category.trim() || null,
        description: form.description.trim() || null,
        price: form.price.toString().trim(),
        stock_quantity: stock,
      });

      setCreateSuccess(
        `Product ${created.product_id} (${created.product_name}) added successfully.`
      );
      setForm(INITIAL_PRODUCT_FORM);
      await loadProducts();
    } catch (err) {
      setCreateError(extractApiError(err, 'Unable to add product.'));
    } finally {
      setCreating(false);
    }
  };

  const handleCsvSubmit = async (e) => {
    e.preventDefault();
    setCsvError('');
    setCsvSuccess('');

    if (!csvFile) {
      setCsvError('Please select a CSV file to upload.');
      return;
    }

    if (!csvFile.name.toLowerCase().endsWith('.csv')) {
      setCsvError('Please upload a valid .csv file.');
      return;
    }

    setUploadingCsv(true);
    setCsvProgress(0);
    try {
      const res = await uploadAdminProductsCsv(csvFile, (progressEvent) => {
        if (progressEvent.total) {
          setCsvProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
        }
      });

      setCsvSuccess(
        `${res.message} Inserted: ${res.inserted_count ?? 0}, Skipped existing: ${res.skipped_existing_count ?? 0}, Duplicate rows in CSV: ${res.skipped_csv_duplicate_count ?? 0}.`
      );
      setCsvFile(null);
      if (csvInputRef.current) csvInputRef.current.value = '';
      await loadProducts();
    } catch (err) {
      setCsvError(formatCsvApiError(err));
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'product_id,product_name,description,category,price,stock_quantity',
      'MOB-1005,Pixel Smartphone,128GB 5G smartphone,Mobiles,32999.00,15',
      'ACC-1004,Laptop Stand,Foldable aluminum stand,Accessories,1299.00,25',
    ].join('\n');

    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample_products.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setEditError('');
    setEditForm({
      product_name: product.product_name || '',
      category: product.category || '',
      price: String(product.price ?? ''),
      stock_quantity: String(product.stock_quantity ?? 0),
      description: product.description || '',
      is_active: Boolean(product.is_active),
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;
    setEditError('');

    const stock = Number(editForm.stock_quantity);
    const price = Number(editForm.price);
    if (!editForm.product_name.trim()) {
      setEditError('Product name is required.');
      return;
    }
    if (Number.isNaN(price) || price < 0) {
      setEditError('Price must be 0 or greater.');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setEditError('Stock quantity must be a whole number (0 or greater).');
      return;
    }

    setSavingEdit(true);
    try {
      await updateAdminProduct(editingProduct.product_id, {
        product_name: editForm.product_name.trim(),
        category: editForm.category.trim() || null,
        description: editForm.description.trim() || null,
        price: editForm.price.toString().trim(),
        stock_quantity: stock,
        is_active: editForm.is_active,
      });
      setEditingProduct(null);
      await loadProducts();
    } catch (err) {
      setEditError(extractApiError(err, 'Unable to update product.'));
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <PageLayout
      title="Admin · Products & Inventory"
      subtitle="Add new products individually, bulk upload via CSV, and manage pricing, stock, and availability"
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
              onClick={() => setShowCreatePanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#066974]"
            >
              <Plus className="h-3.5 w-3.5" />
              {showCreatePanel ? 'Hide Upload Panel' : 'Add / Upload Products'}
            </button>
            <button
              type="button"
              onClick={loadProducts}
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
            Adding and managing catalogue products requires an administrator session.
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
                Total Products
              </p>
              <p className="mt-2 text-2xl font-bold text-[#0B3558]">{totalProducts}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Active Listing
              </p>
              <p className="mt-2 text-2xl font-bold text-[#16A36A]">{stats.activeCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                In Stock
              </p>
              <p className="mt-2 text-2xl font-bold text-[#087E8B]">{stats.inStockCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Out of Stock
              </p>
              <p className="mt-2 text-2xl font-bold text-red-600">{stats.outOfStockCount}</p>
            </div>
          </div>

          {/* Add / Upload Panel */}
          {showCreatePanel && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[#0B3558]">
                    Add New Products
                  </h2>
                  <p className="text-xs text-slate-500">
                    Create a single product or bulk import multiple products from a CSV file.
                  </p>
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-[#F7F9FC] p-1">
                  <button
                    type="button"
                    onClick={() => setActiveMode('single')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      activeMode === 'single'
                        ? 'bg-[#0B3558] text-white'
                        : 'text-[#263445] hover:bg-white'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Single Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMode('csv')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      activeMode === 'csv'
                        ? 'bg-[#0B3558] text-white'
                        : 'text-[#263445] hover:bg-white'
                    }`}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Bulk CSV Upload
                  </button>
                </div>
              </div>

              {activeMode === 'single' ? (
                <>
                  {createSuccess && (
                    <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-4 py-3 text-xs font-medium text-[#16A36A]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{createSuccess}</span>
                    </div>
                  )}

                  <ErrorMessage message={createError} className="mb-4" />

                  <form onSubmit={handleCreateSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label
                        htmlFor="prod-id"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                      >
                        Product ID *
                      </label>
                      <input
                        id="prod-id"
                        type="text"
                        value={form.product_id}
                        onChange={(e) => setForm((f) => ({ ...f, product_id: e.target.value }))}
                        placeholder="e.g. MOB-1005"
                        required
                        maxLength={100}
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm uppercase text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="prod-name"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                      >
                        Product Name *
                      </label>
                      <input
                        id="prod-name"
                        type="text"
                        value={form.product_name}
                        onChange={(e) => setForm((f) => ({ ...f, product_name: e.target.value }))}
                        placeholder="e.g. Pixel Smartphone"
                        required
                        maxLength={255}
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="prod-category"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                      >
                        Category
                      </label>
                      <input
                        id="prod-category"
                        list="product-category-list"
                        value={form.category}
                        onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                        placeholder="e.g. Mobiles, Laptops, Accessories"
                        maxLength={100}
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                      />
                      <datalist id="product-category-list">
                        {CATEGORY_SUGGESTIONS.map((cat) => (
                          <option key={cat} value={cat} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label
                        htmlFor="prod-price"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                      >
                        Price (₹) *
                      </label>
                      <input
                        id="prod-price"
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.price}
                        onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                        placeholder="e.g. 24999.00"
                        required
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="prod-stock"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                      >
                        Stock Quantity *
                      </label>
                      <input
                        id="prod-stock"
                        type="number"
                        step="1"
                        min="0"
                        value={form.stock_quantity}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, stock_quantity: e.target.value }))
                        }
                        placeholder="e.g. 15"
                        required
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="prod-desc"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                      >
                        Description
                      </label>
                      <input
                        id="prod-desc"
                        type="text"
                        value={form.description}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        placeholder="Short product summary"
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3 flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={creating}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0B3558] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#082945] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Plus className="h-4 w-4" />
                        {creating ? 'Adding Product...' : 'Add Product'}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <>
                  {csvSuccess && (
                    <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-4 py-3 text-xs font-medium text-[#16A36A]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{csvSuccess}</span>
                    </div>
                  )}

                  <ErrorMessage message={csvError} className="mb-4" />

                  <div className="mb-4 rounded-lg border border-slate-200 bg-[#F7F9FC] p-3.5 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0B3558]">CSV Format Requirements</p>
                        <p className="mt-0.5">
                          Required columns:{' '}
                          <code className="rounded bg-white px-1 py-0.5 text-[#0B3558]">
                            product_id, product_name, price, stock_quantity
                          </code>{' '}
                          · Optional:{' '}
                          <code className="rounded bg-white px-1 py-0.5 text-[#0B3558]">
                            description, category
                          </code>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadSampleCsv}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B3558] hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Sample CSV
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleCsvSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="products-csv-file"
                        className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                      >
                        Products CSV File * (UTF-8, max 5 MB)
                      </label>
                      <input
                        ref={csvInputRef}
                        id="products-csv-file"
                        type="file"
                        accept=".csv"
                        onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                        required
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] file:mr-3 file:rounded-md file:border-0 file:bg-[#0B3558] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-[#087E8B]"
                      />
                    </div>

                    {uploadingCsv && (
                      <div>
                        <div className="mb-1 flex justify-between text-xs text-slate-600">
                          <span>Uploading CSV...</span>
                          <span>{csvProgress}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full bg-[#087E8B] transition-all"
                            style={{ width: `${csvProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={uploadingCsv}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <FileSpreadsheet className="h-4 w-4" />
                        {uploadingCsv ? 'Uploading CSV...' : 'Upload Products CSV'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </section>
          )}

          {/* Search & Inventory Table */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by product ID, name, or category..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-[#263445] focus:border-[#087E8B] focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
              </div>
              <p className="text-xs text-slate-500">
                Showing <strong className="text-[#0B3558]">{filteredProducts.length}</strong> of{' '}
                {totalProducts} products
              </p>
            </div>

            <ErrorMessage message={error} />

            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 shadow-card">
                <LoadingSpinner label="Loading product catalogue..." />
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
                {filteredProducts.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    No products match your filter.
                  </div>
                ) : (
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-[#F7F9FC] text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Price</th>
                        <th className="px-4 py-3">Stock</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Updated</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {filteredProducts.map((p) => (
                        <tr key={p.product_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#0B3558]">{p.product_name}</p>
                            <p className="text-xs text-slate-500">{p.product_id}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#263445]">
                            {p.category || '—'}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#0B3558]">
                            {formatINR(p.price)}
                          </td>
                          <td className="px-4 py-3 text-sm text-[#263445]">
                            {p.stock_quantity}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              status={p.is_active ? 'active' : 'failed'}
                              label={p.is_active ? 'Active' : 'Inactive'}
                              dot
                            />
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {formatDateTime(p.updated_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B3558] hover:bg-slate-50"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#0B3558]">
                  Edit Product · {editingProduct.product_id}
                </h3>
                <p className="text-xs text-slate-500">
                  Update name, category, price, stock quantity, or active status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close edit product dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ErrorMessage message={editError} className="mb-4" />

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#263445]">
                  Product Name *
                </label>
                <input
                  type="text"
                  value={editForm.product_name}
                  onChange={(e) => setEditForm((f) => ({ ...f, product_name: e.target.value }))}
                  required
                  maxLength={255}
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#263445]">
                    Category
                  </label>
                  <input
                    type="text"
                    value={editForm.category}
                    onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                    maxLength={100}
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#263445]">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editForm.price}
                    onChange={(e) => setEditForm((f) => ({ ...f, price: e.target.value }))}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#263445]">
                    Stock *
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={editForm.stock_quantity}
                    onChange={(e) => setEditForm((f) => ({ ...f, stock_quantity: e.target.value }))}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#263445]">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#263445]">
                <input
                  type="checkbox"
                  checked={editForm.is_active}
                  onChange={(e) => setEditForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-[#087E8B] focus:ring-[#087E8B]"
                />
                <span>Product is active and visible to customers</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#263445] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-[#0B3558] px-4 py-2 text-sm font-semibold text-white hover:bg-[#082945] disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageLayout>
  );
}
