import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  LogIn,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import ErrorMessage from '../common/ErrorMessage';
import StatusBadge from '../common/StatusBadge';
import { extractApiError } from '../../services/api';
import {
  createCustomerOrder,
  simulateCustomerPayment,
} from '../../services/orderService';
import { formatINR } from '../../utils/formatters';

export default function CheckoutModal({
  open,
  onClose,
  cartItems,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOrderCompleted,
  isCustomer,
}) {
  const navigate = useNavigate();

  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [submitting, setSubmitting] = useState(false);
  const [simulatingPayment, setSimulatingPayment] = useState(false);
  const [error, setError] = useState('');
  const [createdOrder, setCreatedOrder] = useState(null);
  const [paymentResult, setPaymentResult] = useState(null);

  useEffect(() => {
    if (!open) {
      setError('');
      setSubmitting(false);
      setSimulatingPayment(false);
      setCreatedOrder(null);
      setPaymentResult(null);
    }
  }, [open]);

  const totalAmount = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + Number(item.price || 0) * item.quantity,
        0
      ),
    [cartItems]
  );

  const totalUnits = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  if (!open) return null;

  const formatOrderError = (err, fallback) => {
    const detail = err?.response?.data?.detail;
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      if (detail.product_id && detail.available_stock != null) {
        return `${detail.message || 'Insufficient stock.'} (${detail.product_id}: ${detail.available_stock} available, ${detail.requested_quantity} requested)`;
      }
    }
    return extractApiError(err, fallback);
  };

  const handlePlaceOrder = async () => {
    if (!isCustomer || cartItems.length === 0) return;
    setSubmitting(true);
    setError('');

    try {
      const payload = {
        payment_method: paymentMethod,
        items: cartItems.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        })),
      };
      const res = await createCustomerOrder(payload);
      setCreatedOrder(res);
      onClearCart();
      if (onOrderCompleted) {
        onOrderCompleted();
      }
    } catch (err) {
      setError(formatOrderError(err, 'Unable to place your order.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulatePayment = async (outcome) => {
    if (!createdOrder?.order_id) return;
    setSimulatingPayment(true);
    setError('');

    try {
      const res = await simulateCustomerPayment(createdOrder.order_id, outcome);
      setPaymentResult(res);
      if (onOrderCompleted) {
        onOrderCompleted();
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to process simulated payment.'));
    } finally {
      setSimulatingPayment(false);
    }
  };

  const handleGoToOrders = () => {
    onClose();
    navigate('/orders');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3558]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#087E8B]/10 text-[#087E8B]">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <div>
              <h2 id="checkout-modal-title" className="text-lg font-bold text-[#0B3558]">
                {createdOrder ? 'Order Confirmation' : 'Your Cart & Checkout'}
              </h2>
              <p className="text-xs text-slate-500">
                {createdOrder
                  ? `Order ${createdOrder.order_number}`
                  : `${totalUnits} ${totalUnits === 1 ? 'item' : 'items'} selected`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B3558]"
            aria-label="Close checkout"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && <ErrorMessage message={error} className="mt-4" />}

        {/* Order Placed View */}
        {createdOrder ? (
          <div className="mt-5 space-y-5">
            {paymentResult ? (
              <div
                className={`rounded-xl border p-4 ${
                  paymentResult.payment_result === 'success'
                    ? 'border-[#16A36A]/30 bg-[#16A36A]/10'
                    : 'border-red-200 bg-red-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  {paymentResult.payment_result === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A36A]" />
                  ) : (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  )}
                  <div className="space-y-1">
                    <p
                      className={`text-sm font-semibold ${
                        paymentResult.payment_result === 'success'
                          ? 'text-[#16A36A]'
                          : 'text-red-700'
                      }`}
                    >
                      {paymentResult.message}
                    </p>
                    {paymentResult.tracking_number && (
                      <p className="text-xs text-[#263445]">
                        Tracking Number:{' '}
                        <span className="font-semibold">
                          {paymentResult.tracking_number}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#16A36A]/30 bg-[#16A36A]/10 p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A36A]" />
                  <div>
                    <p className="text-sm font-semibold text-[#16A36A]">
                      {createdOrder.message || 'Order placed successfully.'}
                    </p>
                    <p className="mt-0.5 text-xs text-[#263445]">
                      {createdOrder.payment_method === 'cod'
                        ? 'Your Cash on Delivery shipment has been scheduled and delivery updates will appear in Order Tracking.'
                        : 'Complete the simulated online payment below to confirm shipment, or complete it later from Order Tracking.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 rounded-lg border border-slate-200 bg-[#F7F9FC] p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Order Number</p>
                <p className="mt-0.5 text-sm font-bold text-[#0B3558]">
                  {createdOrder.order_number}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <StatusBadge
                    status={paymentResult?.order_status || createdOrder.order_status}
                    dot
                  />
                  <StatusBadge
                    status={paymentResult?.payment_status || createdOrder.payment_status}
                    label={`Payment: ${paymentResult?.payment_status || createdOrder.payment_status}`}
                  />
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Amount</p>
                <p className="mt-0.5 text-base font-bold text-[#0B3558]">
                  {formatINR(createdOrder.total_amount)}
                </p>
              </div>
            </div>

            {createdOrder.products?.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-[#F7F9FC] text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Product</th>
                      <th className="px-4 py-2.5">Qty</th>
                      <th className="px-4 py-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {createdOrder.products.map((item) => (
                      <tr key={item.product_id}>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-[#0B3558]">{item.product_name}</p>
                          <p className="text-xs text-slate-500">{item.product_id}</p>
                        </td>
                        <td className="px-4 py-2.5">{item.quantity}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#0B3558]">
                          {formatINR(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {createdOrder.payment_method === 'simulated_online' && !paymentResult && (
              <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#0B3558]">
                  Simulated Online Payment Gateway
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Choose a payment outcome to test confirmation or automatic stock restoration.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={simulatingPayment}
                    onClick={() => handleSimulatePayment('success')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#128758] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {simulatingPayment ? 'Processing...' : 'Simulate Payment Success'}
                  </button>
                  <button
                    type="button"
                    disabled={simulatingPayment}
                    onClick={() => handleSimulatePayment('failure')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" />
                    Simulate Payment Failure
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#263445] hover:bg-slate-50"
              >
                Continue Shopping
              </button>
              <button
                type="button"
                onClick={handleGoToOrders}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066974]"
              >
                <Truck className="h-4 w-4" />
                Track Order
              </button>
            </div>
          </div>
        ) : cartItems.length === 0 ? (
          /* Empty Cart View */
          <div className="py-12 text-center">
            <ShoppingCart className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-[#0B3558]">
              Your cart is empty
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Add products from the catalogue to place an order.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 rounded-lg bg-[#087E8B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066974]"
            >
              Browse Products
            </button>
          </div>
        ) : (
          /* Active Cart & Checkout Form */
          <div className="mt-5 space-y-5">
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
              {cartItems.map((item) => {
                const maxQty = Math.min(Number(item.stock_quantity || 1), 1000);
                return (
                  <div
                    key={item.product_id}
                    className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#0B3558]">
                        {item.product_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.product_id} · {formatINR(item.price)} each · {item.stock_quantity} in stock
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-[#F7F9FC]">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.product_id, Math.max(1, item.quantity - 1))
                          }
                          disabled={item.quantity <= 1}
                          className="p-1.5 text-[#263445] hover:bg-slate-200/60 disabled:opacity-40"
                          aria-label={`Decrease quantity of ${item.product_name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[2.25rem] text-center text-sm font-semibold text-[#0B3558]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.product_id, Math.min(maxQty, item.quantity + 1))
                          }
                          disabled={item.quantity >= maxQty}
                          className="p-1.5 text-[#263445] hover:bg-slate-200/60 disabled:opacity-40"
                          aria-label={`Increase quantity of ${item.product_name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="w-24 text-right text-sm font-bold text-[#0B3558]">
                        {formatINR(Number(item.price || 0) * item.quantity)}
                      </p>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.product_id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove ${item.product_name} from cart`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Payment Method Selector */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Payment Method
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                    paymentMethod === 'cod'
                      ? 'border-[#087E8B] bg-[#087E8B]/5 ring-2 ring-[#087E8B]/15'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-[#087E8B]" />
                  <div>
                    <p className="text-sm font-semibold text-[#0B3558]">
                      Cash on Delivery (COD)
                    </p>
                    <p className="text-xs text-slate-500">
                      Pay on delivery; shipment is scheduled immediately.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('simulated_online')}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                    paymentMethod === 'simulated_online'
                      ? 'border-[#087E8B] bg-[#087E8B]/5 ring-2 ring-[#087E8B]/15'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-[#087E8B]" />
                  <div>
                    <p className="text-sm font-semibold text-[#0B3558]">
                      Simulated Online Payment
                    </p>
                    <p className="text-xs text-slate-500">
                      Test online payment success or failure after checkout.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Order Total */}
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-[#F7F9FC] px-4 py-3">
              <span className="text-sm font-medium text-[#263445]">
                Order Total ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'})
              </span>
              <span className="text-xl font-bold text-[#0B3558]">
                {formatINR(totalAmount)}
              </span>
            </div>

            {!isCustomer ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
                <p className="text-xs font-medium text-amber-900">
                  Sign in with a customer account to place this order. Your cart items will stay saved.
                </p>
                <Link
                  to="/login"
                  state={{ mode: 'customer' }}
                  onClick={onClose}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066974]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In as Customer
                </Link>
              </div>
            ) : null}

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClearCart}
                disabled={submitting}
                className="text-xs font-medium text-slate-500 hover:text-red-600"
              >
                Clear Cart
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#263445] hover:bg-slate-50"
                >
                  Keep Browsing
                </button>
                <button
                  type="button"
                  onClick={handlePlaceOrder}
                  disabled={submitting || !isCustomer}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3558] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#082945] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShoppingCart className="h-4 w-4" />
                  {submitting ? 'Placing Order...' : 'Place Order'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
