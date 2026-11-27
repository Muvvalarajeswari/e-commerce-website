import { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import ErrorMessage from '../common/ErrorMessage';
import { extractApiError } from '../../services/api';
import { upsertProductReview } from '../../services/orderService';

const RATING_LABELS = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export default function ReviewModal({
  open,
  product,
  existingReview = null,
  onClose,
  onSaved,
}) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setRating(existingReview?.rating || 5);
      setHoverRating(0);
      setReviewText(existingReview?.review_text || '');
      setError('');
      setSubmitting(false);
    }
  }, [open, existingReview, product?.product_id]);

  if (!open || !product) return null;

  const displayedRating = hoverRating || rating;
  const isEditing = Boolean(existingReview);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const res = await upsertProductReview(product.product_id, {
        rating,
        review_text: reviewText.trim() || null,
      });
      if (onSaved) {
        onSaved(res);
      }
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Unable to save your review.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3558]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="review-modal-title" className="text-lg font-bold text-[#0B3558]">
              {isEditing ? 'Update Review & Rating' : 'Rate & Review Product'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {product.product_name} ({product.product_id})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B3558]"
            aria-label="Close review modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {error && <ErrorMessage message={error} />}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Your Rating *
            </p>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((value) => {
                const filled = value <= displayedRating;
                return (
                  <button
                    key={value}
                    type="button"
                    onMouseEnter={() => setHoverRating(value)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(value)}
                    className="rounded-md p-1 transition hover:scale-110"
                    aria-label={`Rate ${value} out of 5`}
                  >
                    <Star
                      className={`h-7 w-7 ${
                        filled
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-sm font-semibold text-[#0B3558]">
                {displayedRating}/5 · {RATING_LABELS[displayedRating]}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="product-review-textarea"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Review (Optional)
            </label>
            <textarea
              id="product-review-textarea"
              rows={4}
              maxLength={2000}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Share your experience with quality, performance, or value..."
              className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#263445] hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#066974] disabled:opacity-60"
            >
              <Star className="h-4 w-4" />
              {submitting
                ? 'Saving...'
                : isEditing
                ? 'Update Review'
                : 'Submit Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
