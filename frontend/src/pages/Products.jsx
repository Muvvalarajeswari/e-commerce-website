import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Star,
  X,
} from 'lucide-react';
import PageLayout from '../components/layout/PageLayout';
import ProductCard from '../components/products/ProductCard';
import CheckoutModal from '../components/products/CheckoutModal';
import ReviewModal from '../components/products/ReviewModal';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import { sendChatMessage } from '../services/chatService';
import { getCustomerOrders, getCustomerReviews } from '../services/orderService';
import { getProductById, getProductReviews, listProducts } from '../services/productService';
import { formatDateTime, formatINR, getSourceTitle } from '../utils/formatters';
import { getProductImage } from '../utils/productImages';

const CART_STORAGE_KEY = 'shopassist_cart';

function loadStoredCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function Products() {
  const { isCustomer } = useAuth();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  const [detailProduct, setDetailProduct] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [policyAnswer, setPolicyAnswer] = useState(null);
  const [policyLoading, setPolicyLoading] = useState(false);
  const [policyError, setPolicyError] = useState('');

  const [cartItems, setCartItems] = useState(loadStoredCart);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [detailReviews, setDetailReviews] = useState([]);
  const [detailReviewsLoading, setDetailReviewsLoading] = useState(false);
  const [purchasedProductIds, setPurchasedProductIds] = useState(() => new Set());
  const [myReviewsByProductId, setMyReviewsByProductId] = useState({});
  const [reviewModalProduct, setReviewModalProduct] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems]);

  const cartQuantities = useMemo(() => {
    const map = {};
    cartItems.forEach((item) => {
      map[item.product_id] = item.quantity;
    });
    return map;
  }, [cartItems]);

  const totalCartUnits = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const handleAddToCart = (product) => {
    if (!product || (product.stock_quantity ?? 0) <= 0) return;

    setCartItems((prev) => {
      const existing = prev.find((item) => item.product_id === product.product_id);
      const maxQty = Math.min(Number(product.stock_quantity || 0), 1000);
      if (existing) {
        if (existing.quantity >= maxQty) return prev;
        return prev.map((item) =>
          item.product_id === product.product_id
            ? {
                ...item,
                price: product.price,
                stock_quantity: product.stock_quantity,
                quantity: Math.min(maxQty, item.quantity + 1),
              }
            : item
        );
      }

      if (prev.length >= 50) return prev;
      return [
        ...prev,
        {
          product_id: product.product_id,
          product_name: product.product_name,
          price: product.price,
          stock_quantity: product.stock_quantity,
          quantity: 1,
        },
      ];
    });
  };

  const handleBuyNow = (product) => {
    if (!product || (product.stock_quantity ?? 0) <= 0) return;
    handleAddToCart(product);
    setCheckoutOpen(true);
  };

  const handleUpdateCartQuantity = (productId, nextQty) => {
    setCartItems((prev) =>
      prev.map((item) =>
        item.product_id === productId ? { ...item, quantity: nextQty } : item
      )
    );
  };

  const handleRemoveCartItem = (productId) => {
    setCartItems((prev) => prev.filter((item) => item.product_id !== productId));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listProducts({
        category: selectedCategory,
        search: appliedSearch,
        limit: 50,
        offset: 0,
      });
      setProducts(data?.products || []);
      setTotal(data?.total ?? 0);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load product catalogue.'));
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, appliedSearch]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const loadCustomerPurchaseAndReviewState = useCallback(async () => {
    if (!isCustomer) {
      setPurchasedProductIds(new Set());
      setMyReviewsByProductId({});
      return;
    }
    try {
      const [ordersRes, reviewsRes] = await Promise.all([
        getCustomerOrders({ limit: 50, offset: 0 }).catch(() => ({ orders: [] })),
        getCustomerReviews().catch(() => ({ reviews: [] })),
      ]);
      const purchased = new Set();
      (ordersRes?.orders || []).forEach((order) => {
        if (String(order.order_status || '').toLowerCase() === 'cancelled') return;
        (order.products || []).forEach((item) => {
          if (item.product_id) purchased.add(item.product_id);
        });
      });
      setPurchasedProductIds(purchased);

      const revMap = {};
      (reviewsRes?.reviews || []).forEach((rev) => {
        revMap[rev.product_id] = rev;
      });
      setMyReviewsByProductId(revMap);
    } catch {
      // Ignore optional customer review hydration failure
    }
  }, [isCustomer]);

  useEffect(() => {
    loadCustomerPurchaseAndReviewState();
  }, [loadCustomerPurchaseAndReviewState]);

  const categories = useMemo(() => {
    const set = new Set();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort();
  }, [products]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const loadProductReviews = async (productId) => {
    setDetailReviewsLoading(true);
    try {
      const revData = await getProductReviews(productId);
      setDetailReviews(revData?.reviews || []);
      setDetailProduct((prev) =>
        prev && prev.product_id === productId
          ? {
              ...prev,
              average_rating: revData?.average_rating ?? prev.average_rating,
              review_count: revData?.review_count ?? prev.review_count,
            }
          : prev
      );
    } catch {
      setDetailReviews([]);
    } finally {
      setDetailReviewsLoading(false);
    }
  };

  const handleOpenDetail = async (product) => {
    setDetailProduct(product);
    setPolicyAnswer(null);
    setPolicyError('');
    setDetailReviews([]);
    setDetailLoading(true);

    try {
      const fresh = await getProductById(product.product_id);
      setDetailProduct(fresh);
    } catch {
      // Keep card data if detail fetch fails
    } finally {
      setDetailLoading(false);
    }

    loadProductReviews(product.product_id);
  };

  const handleFetchProductPolicies = async (product) => {
    if (!isCustomer) {
      setPolicyError('Sign in as a customer to query product warranty, return, and exchange policies.');
      return;
    }
    setPolicyLoading(true);
    setPolicyError('');
    try {
      const res = await sendChatMessage({
        question: `What are the warranty, return, and exchange policies for ${product.product_name} (${product.product_id})?`,
        product_id: product.product_id,
      });
      setPolicyAnswer(res);
    } catch (err) {
      setPolicyError(extractApiError(err, 'Unable to retrieve policy details for this product.'));
    } finally {
      setPolicyLoading(false);
    }
  };

  const handleAskInChat = (product) => {
    navigate('/chat', { state: { productId: product.product_id } });
  };

  return (
    <PageLayout
      title="Product Information"
      subtitle="Live product catalogue with INR pricing, stock levels, and policy lookup"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3558] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#082945]"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Cart ({totalCartUnits})
          </button>
          <button
            type="button"
            onClick={fetchProducts}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#263445] transition hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Search & Category Filter Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search products by name, product ID, or description..."
                aria-label="Search products"
                className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-4 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
              />
            </div>

            <button
              type="submit"
              className="rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974]"
            >
              Search
            </button>

            {(appliedSearch || selectedCategory) && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                  setSelectedCategory('');
                }}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-[#263445] hover:bg-slate-50"
              >
                Clear
              </button>
            )}
          </form>

          {categories.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Categories:
              </span>
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  selectedCategory === ''
                    ? 'bg-[#0B3558] text-white'
                    : 'border border-slate-200 bg-[#F7F9FC] text-[#263445] hover:border-[#087E8B]'
                }`}
              >
                All ({total})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                    selectedCategory === cat
                      ? 'bg-[#087E8B] text-white'
                      : 'border border-slate-200 bg-[#F7F9FC] text-[#263445] hover:border-[#087E8B]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && <ErrorMessage message={error} onRetry={fetchProducts} />}

        {/* Product Grid */}
        {loading ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner size="lg" label="Loading product catalogue..." />
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Package className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-[#0B3558]">
              No matching products found
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Try a different search term or clear your category filter.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product.product_id}
                product={product}
                onSelect={handleOpenDetail}
                onAskSupport={handleAskInChat}
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                cartQuantity={cartQuantities[product.product_id] || 0}
              />
            ))}
          </div>
        )}
      </div>

      {/* Product Detail & Policy Lookup Modal */}
      {detailProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3558]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#087E8B]/10 px-2 py-0.5 text-xs font-semibold text-[#087E8B]">
                    {detailProduct.product_id}
                  </span>
                  {detailProduct.category && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-[#263445]">
                      {detailProduct.category}
                    </span>
                  )}
                  <StatusBadge
                    status={(detailProduct.stock_quantity ?? 0) > 0 ? 'in_stock' : 'out_of_stock'}
                    label={
                      (detailProduct.stock_quantity ?? 0) > 0
                        ? `In Stock (${detailProduct.stock_quantity})`
                        : 'Out of Stock'
                    }
                    dot
                  />
                </div>
                <h2 className="mt-2 text-xl font-bold text-[#0B3558]">
                  {detailProduct.product_name}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B3558]"
                aria-label="Close product details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-6">
                <LoadingSpinner size="sm" label="Refreshing product data..." />
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                {getProductImage(detailProduct) && (
                  <div className="flex h-52 items-center justify-center rounded-lg border border-slate-200 bg-[#F7F9FC] p-4">
                    <img
                      src={getProductImage(detailProduct)}
                      alt={detailProduct.product_name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}

                <div className="grid gap-4 rounded-lg border border-slate-200 bg-[#F7F9FC] p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-slate-500">Price (INR)</p>
                    <p className="mt-0.5 text-lg font-bold text-[#0B3558]">
                      {formatINR(detailProduct.price)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Available Stock</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#263445]">
                      {detailProduct.stock_quantity} units
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Last Updated</p>
                    <p className="mt-0.5 text-xs font-medium text-[#263445]">
                      {formatDateTime(detailProduct.updated_at)}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Product Description
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#263445]">
                    {detailProduct.description || 'No description provided in catalogue.'}
                  </p>
                </div>

                {/* Customer Reviews & Ratings */}
                <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#0B3558]">
                        <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                        Customer Reviews &amp; Ratings
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {(detailProduct.review_count ?? 0) > 0
                          ? `Average ${detailProduct.average_rating}/5 from ${detailProduct.review_count} verified ${
                              detailProduct.review_count === 1 ? 'buyer' : 'buyers'
                            }`
                          : 'No customer reviews yet.'}
                      </p>
                    </div>

                    {isCustomer && purchasedProductIds.has(detailProduct.product_id) && (
                      <button
                        type="button"
                        onClick={() => setReviewModalProduct(detailProduct)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3558] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#082945]"
                      >
                        <Star className="h-3.5 w-3.5" />
                        {myReviewsByProductId[detailProduct.product_id]
                          ? 'Update Your Review'
                          : 'Write a Review'}
                      </button>
                    )}
                  </div>

                  {detailReviewsLoading ? (
                    <div className="mt-3">
                      <LoadingSpinner size="sm" label="Loading reviews..." />
                    </div>
                  ) : detailReviews.length > 0 ? (
                    <div className="mt-3 space-y-2.5">
                      {detailReviews.map((rev) => (
                        <div
                          key={rev.review_id}
                          className="rounded-lg border border-slate-200 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-[#0B3558]">
                                {rev.customer_name}
                              </span>
                              <span className="rounded bg-[#16A36A]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#16A36A]">
                                Verified Purchase
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                              {rev.rating}/5
                            </span>
                          </div>
                          {rev.review_text && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[#263445]">
                              {rev.review_text}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* Live RAG Warranty / Return / Exchange Lookup */}
                <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#0B3558]">
                        <ShieldCheck className="h-4 w-4 text-[#087E8B]" />
                        Warranty, Return &amp; Exchange Policy
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Retrieved directly from uploaded policy documents for this product.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleFetchProductPolicies(detailProduct)}
                      disabled={policyLoading}
                      className="rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066974] disabled:opacity-60"
                    >
                      {policyLoading ? 'Checking...' : 'Check Policy Documents'}
                    </button>
                  </div>

                  {policyError && (
                    <ErrorMessage message={policyError} className="mt-3" />
                  )}

                  {policyAnswer && (
                    <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3.5 text-sm text-[#263445]">
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {policyAnswer.answer}
                      </p>
                      {policyAnswer.sources?.length > 0 && (
                        <div className="border-t border-slate-100 pt-2 text-xs text-slate-500">
                          Sources:{' '}
                          {policyAnswer.sources
                            .map((s) => getSourceTitle(s, { includeVersion: true }))
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setDetailProduct(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#263445] hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleAddToCart(detailProduct);
                      setDetailProduct(null);
                      setCheckoutOpen(true);
                    }}
                    disabled={(detailProduct.stock_quantity ?? 0) <= 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3558] px-4 py-2 text-sm font-semibold text-white hover:bg-[#082945] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {(detailProduct.stock_quantity ?? 0) <= 0 ? 'Out of Stock' : 'Buy Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAskInChat(detailProduct)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066974]"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Ask in Support Chat
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        cartItems={cartItems}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
        onOrderCompleted={() => {
          fetchProducts();
          loadCustomerPurchaseAndReviewState();
        }}
        isCustomer={isCustomer}
      />

      <ReviewModal
        open={Boolean(reviewModalProduct)}
        product={reviewModalProduct}
        existingReview={
          reviewModalProduct
            ? myReviewsByProductId[reviewModalProduct.product_id] || null
            : null
        }
        onClose={() => setReviewModalProduct(null)}
        onSaved={() => {
          fetchProducts();
          loadCustomerPurchaseAndReviewState();
          if (detailProduct) {
            loadProductReviews(detailProduct.product_id);
          }
        }}
      />
    </PageLayout>
  );
}
