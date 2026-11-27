import { useState } from 'react';
import { MessageSquare, Package, ShieldCheck, ShoppingBag, ShoppingCart, Star } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { formatINR } from '../../utils/formatters';
import { getProductImage } from '../../utils/productImages';

export default function ProductCard({
  product,
  onSelect,
  onAskSupport,
  onAddToCart,
  onBuyNow,
  cartQuantity = 0,
}) {
  const [imgError, setImgError] = useState(false);
  const inStock = (product.stock_quantity ?? 0) > 0;
  const reachedStockLimit = cartQuantity >= (product.stock_quantity ?? 0);
  const imageSrc = !imgError ? getProductImage(product) : null;

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-card transition hover:border-[#087E8B]/40">
      <div>
        {/* Product Image & Category Header */}
        <div className="mb-4 overflow-hidden rounded-lg border border-slate-100 bg-[#F7F9FC]">
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {product.category || 'General'}
              </span>
              <p className="text-xs font-medium text-[#0B3558]">
                ID: {product.product_id}
              </p>
            </div>

            <StatusBadge
              status={inStock ? 'in_stock' : 'out_of_stock'}
              label={inStock ? `In Stock (${product.stock_quantity})` : 'Out of Stock'}
              dot
            />
          </div>

          <div className="flex h-44 items-center justify-center p-4">
            {imageSrc ? (
              <img
                src={imageSrc}
                alt={product.product_name}
                loading="lazy"
                onError={() => setImgError(true)}
                className="h-full w-full object-contain transition-transform duration-200 hover:scale-105"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#0B3558]/10 text-[#0B3558]">
                <Package className="h-8 w-8" />
              </div>
            )}
          </div>
        </div>

        <h3 className="text-base font-semibold text-[#0B3558]">
          {product.product_name}
        </h3>

        <div className="mt-1 flex items-center gap-1.5 text-xs">
          {(product.review_count ?? 0) > 0 ? (
            <>
              <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {product.average_rating}
              </span>
              <span className="text-slate-500">
                ({product.review_count} {product.review_count === 1 ? 'review' : 'reviews'})
              </span>
            </>
          ) : (
            <span className="text-slate-400">No reviews yet</span>
          )}
        </div>

        <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-slate-600">
          {product.description || 'No additional product description available.'}
        </p>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-xs text-slate-500">Price</span>
            <p className="text-lg font-bold text-[#0B3558]">
              {formatINR(product.price)}
            </p>
          </div>

          {cartQuantity > 0 && (
            <span className="rounded-md bg-[#087E8B]/10 px-2 py-0.5 text-xs font-semibold text-[#087E8B]">
              In cart: {cartQuantity}
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onBuyNow && (
            <button
              type="button"
              onClick={() => onBuyNow(product)}
              disabled={!inStock}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#16A36A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#128758] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {inStock ? 'Buy Now' : 'Out of Stock'}
            </button>
          )}
          {onAddToCart && (
            <button
              type="button"
              onClick={() => onAddToCart(product)}
              disabled={!inStock || reachedStockLimit}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B3558] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#082945] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              {!inStock
                ? 'Out of Stock'
                : reachedStockLimit
                ? 'Max in Cart'
                : 'Add to Cart'}
            </button>
          )}
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(product)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#263445] transition hover:border-[#087E8B] hover:text-[#087E8B]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Details &amp; Policy
            </button>
          )}
          {onAskSupport && (
            <button
              type="button"
              onClick={() => onAskSupport(product)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#066974]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Ask AI
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
