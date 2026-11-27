import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  LogIn,
  Minus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import PageLayout from '../components/layout/PageLayout';
import OrderStatusTimeline from '../components/orders/OrderStatusTimeline';
import ReviewModal from '../components/products/ReviewModal';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import {
  cancelCustomerOrder,
  createReturnRequest,
  getCustomerOrders,
  getCustomerRefunds,
  getCustomerReturns,
  getCustomerReviews,
  simulateCustomerPayment,
  trackCustomerOrder,
} from '../services/orderService';
import { formatDateOnly, formatDateTime, formatINR } from '../utils/formatters';

export default function OrderTracking() {
  const { isCustomer } = useAuth();

  const [orders, setOrders] = useState([]);
  const [customerReturns, setCustomerReturns] = useState([]);
  const [customerRefunds, setCustomerRefunds] = useState([]);
  const [myReviewsByProductId, setMyReviewsByProductId] = useState({});
  const [reviewTargetProduct, setReviewTargetProduct] = useState(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [trackingData, setTrackingData] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [noShipmentNotice, setNoShipmentNotice] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [simulatingPayment, setSimulatingPayment] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  const [returnTarget, setReturnTarget] = useState(null);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [returnReason, setReturnReason] = useState('');
  const [returnComments, setReturnComments] = useState('');
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [returnError, setReturnError] = useState('');
  const selectedOrderIdRef = useRef(null);

  useEffect(() => {
    selectedOrderIdRef.current = selectedOrder?.id ?? null;
  }, [selectedOrder?.id]);

  const inspectOrder = useCallback(async (order) => {
    if (!order) return;
    setSelectedOrder(order);
    setTrackingData(null);
    setTrackingError('');
    setNoShipmentNotice('');
    setTrackingLoading(true);

    try {
      const data = await trackCustomerOrder(order.id);
      setTrackingData(data);
    } catch (err) {
      if (err.response?.status === 404) {
        setNoShipmentNotice(
          err.response?.data?.detail ||
            'Shipment has not been created for this order yet.'
        );
      } else {
        setTrackingError(extractApiError(err, 'Unable to retrieve tracking details.'));
      }
    } finally {
      setTrackingLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!isCustomer) return;
    if (!silent) {
      setOrdersLoading(true);
      setOrdersError('');
    }

    try {
      const [ordersData, returnsData, refundsData, reviewsData] = await Promise.all([
        getCustomerOrders({ limit: 50, offset: 0 }),
        getCustomerReturns().catch(() => ({ returns: [] })),
        getCustomerRefunds().catch(() => ({ refunds: [] })),
        getCustomerReviews().catch(() => ({ reviews: [] })),
      ]);
      const fetched = ordersData?.orders || [];
      setOrders(fetched);
      setCustomerReturns(returnsData?.returns || []);
      setCustomerRefunds(refundsData?.refunds || []);
      const reviewMap = {};
      (reviewsData?.reviews || []).forEach((rev) => {
        reviewMap[rev.product_id] = rev;
      });
      setMyReviewsByProductId(reviewMap);

      const currentSelectedId = selectedOrderIdRef.current;
      if (currentSelectedId != null) {
        const refreshedSelected = fetched.find((o) => o.id === currentSelectedId);
        if (refreshedSelected) {
          setSelectedOrder(refreshedSelected);
          if (refreshedSelected.shipment) {
            trackCustomerOrder(refreshedSelected.id)
              .then((data) => {
                setTrackingData(data);
                setNoShipmentNotice('');
              })
              .catch(() => {});
          }
        }
      } else if (fetched.length > 0) {
        inspectOrder(fetched[0]);
      }
    } catch (err) {
      if (!silent) {
        setOrdersError(extractApiError(err, 'Unable to load your orders.'));
      }
    } finally {
      if (!silent) {
        setOrdersLoading(false);
      }
    }
  }, [isCustomer, inspectOrder]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!isCustomer) return undefined;

    const refresh = () => loadOrders({ silent: true });
    const intervalId = setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', refresh);
    };
  }, [isCustomer, loadOrders]);

  const handleTrackSubmit = async (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setTrackingError('');
    setNoShipmentNotice('');
    setActionMessage('');

    const normalized = q.toUpperCase();
    const matchedOrder = orders.find(
      (o) =>
        String(o.id) === q ||
        String(o.order_number || '').toUpperCase() === normalized
    );

    if (matchedOrder) {
      inspectOrder(matchedOrder);
      return;
    }

    // If numeric ID wasn't in the first 50 orders, try direct backend tracking endpoint
    if (/^\d+$/.test(q)) {
      setSelectedOrder({
        id: Number(q),
        order_number: `Order #${q}`,
        products: [],
      });
      setTrackingLoading(true);
      try {
        const data = await trackCustomerOrder(q);
        setTrackingData(data);
        setSelectedOrder((prev) => ({
          ...prev,
          order_number: data.order_number,
          order_status: data.order_status,
        }));
      } catch (err) {
        setSelectedOrder(null);
        setTrackingError(
          extractApiError(err, `No order found matching "${q}".`)
        );
      } finally {
        setTrackingLoading(false);
      }
      return;
    }

    setTrackingError(
      `Order "${q}" was not found in your account orders. Check the order number (e.g. ORD-...) or numeric ID.`
    );
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setTrackingError('');

    try {
      const res = await cancelCustomerOrder(cancelTarget.id);
      setActionMessage(res.message || 'Order cancelled successfully.');
      setCancelTarget(null);

      const refreshed = await getCustomerOrders({ limit: 50, offset: 0 });
      const fetched = refreshed?.orders || [];
      setOrders(fetched);
      const updated = fetched.find((o) => o.id === cancelTarget.id);
      if (updated) {
        inspectOrder(updated);
      }
    } catch (err) {
      setTrackingError(extractApiError(err, 'Unable to cancel this order.'));
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const handleSimulatePayment = async (outcome) => {
    if (!selectedOrder) return;
    setSimulatingPayment(true);
    setTrackingError('');
    setActionMessage('');

    try {
      const res = await simulateCustomerPayment(selectedOrder.id, outcome);
      setActionMessage(res.message || 'Simulated payment processed.');

      const refreshed = await getCustomerOrders({ limit: 50, offset: 0 });
      const fetched = refreshed?.orders || [];
      setOrders(fetched);
      const updated = fetched.find((o) => o.id === selectedOrder.id);
      if (updated) {
        inspectOrder(updated);
      }
    } catch (err) {
      setTrackingError(extractApiError(err, 'Unable to simulate payment for this order.'));
    } finally {
      setSimulatingPayment(false);
    }
  };

  const openReturnModal = (order) => {
    if (!order?.products?.length) return;
    const initialQuantities = {};
    order.products.forEach((item) => {
      if (item.id != null) {
        initialQuantities[item.id] = item.quantity;
      }
    });
    setReturnTarget(order);
    setReturnQuantities(initialQuantities);
    setReturnReason('');
    setReturnComments('');
    setReturnError('');
  };

  const handleReturnItemToggle = (item) => {
    setReturnQuantities((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = item.quantity;
      }
      return next;
    });
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!returnTarget) return;

    const selectedItems = Object.entries(returnQuantities)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([orderItemId, quantity]) => ({
        order_item_id: Number(orderItemId),
        quantity: Number(quantity),
      }));

    if (selectedItems.length === 0) {
      setReturnError('Select at least one item to return.');
      return;
    }

    const trimmedReason = returnReason.trim();
    if (trimmedReason.length < 3) {
      setReturnError('Please provide a return reason (at least 3 characters).');
      return;
    }

    setReturnSubmitting(true);
    setReturnError('');
    setTrackingError('');
    setActionMessage('');

    try {
      const res = await createReturnRequest(returnTarget.id, {
        reason: trimmedReason,
        comments: returnComments.trim() || null,
        items: selectedItems,
      });
      setActionMessage(
        `${res.message || 'Return request submitted successfully.'} Return Number: ${res.return_number}`
      );
      const orderId = returnTarget.id;
      setReturnTarget(null);

      await loadOrders();
      const updated = orders.find((o) => o.id === orderId);
      if (updated) {
        inspectOrder(updated);
      }
    } catch (err) {
      setReturnError(extractApiError(err, 'Unable to submit return request.'));
    } finally {
      setReturnSubmitting(false);
    }
  };

  const effectiveOrderStatus =
    trackingData?.order_status || selectedOrder?.order_status;

  const canCancelOrder =
    selectedOrder &&
    effectiveOrderStatus === 'processing' &&
    selectedOrder.payment_status === 'pending' &&
    (!selectedOrder.shipment || selectedOrder.shipment.shipment_status === 'not_shipped');

  const canSimulatePayment =
    selectedOrder &&
    selectedOrder.payment_method === 'simulated_online' &&
    selectedOrder.payment_status === 'pending' &&
    effectiveOrderStatus === 'processing';

  const canReturnOrder =
    selectedOrder &&
    String(effectiveOrderStatus || '').toLowerCase() === 'delivered' &&
    (selectedOrder.products?.length ?? 0) > 0;

  const selectedOrderReturns = selectedOrder
    ? customerReturns.filter((r) => r.order_id === selectedOrder.id)
    : [];

  const selectedOrderRefunds = selectedOrder
    ? customerRefunds.filter((rf) => rf.order_id === selectedOrder.id)
    : [];

  const returnedQtyByItemId = {};
  selectedOrderReturns.forEach((ret) => {
    if (ret.return_status === 'rejected') return;
    (ret.items || []).forEach((it) => {
      returnedQtyByItemId[it.order_item_id] =
        (returnedQtyByItemId[it.order_item_id] || 0) + Number(it.quantity || 0);
    });
  });

  const activeShipment = trackingData?.shipment || selectedOrder?.shipment || null;

  return (
    <PageLayout
      title="Order Tracking"
      subtitle="Search by Order Number or Order ID to view live order details and shipment events"
      actions={
        isCustomer && (
          <button
            type="button"
            onClick={loadOrders}
            disabled={ordersLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#263445] transition hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
            Refresh Orders
          </button>
        )
      }
    >
      {!isCustomer ? (
        <div className="mx-auto mt-8 max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <Truck className="mx-auto h-9 w-9 text-[#087E8B]" />
          <h2 className="mt-3 text-lg font-semibold text-[#0B3558]">
            Sign In to Track Your Orders
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Order and shipment records are private to your customer account. Please sign in
            to track your orders.
          </p>
          <Link
            to="/login"
            state={{ mode: 'customer' }}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#066974]"
          >
            <LogIn className="h-4 w-4" />
            Sign In as Customer
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Search Bar Card */}
          <form
            onSubmit={handleTrackSubmit}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-card"
          >
            <label
              htmlFor="order-search-input"
              className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#0B3558]"
            >
              Order ID or Order Number
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="order-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Enter Order Number (e.g. ORD-ABC123DEF456) or Order ID"
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-4 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974]"
              >
                <Truck className="h-4 w-4" />
                Track Order
              </button>
            </div>
          </form>

          {ordersError && <ErrorMessage message={ordersError} onRetry={loadOrders} />}
          {actionMessage && (
            <div className="rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-4 py-3 text-sm font-medium text-[#16A36A]">
              {actionMessage}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Customer Orders Selector List */}
            <aside className="space-y-3 lg:col-span-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#0B3558]">
                Your Orders ({orders.length})
              </h2>

              {ordersLoading && orders.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-card">
                  <LoadingSpinner size="sm" label="Loading orders..." />
                </div>
              ) : orders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                  No orders found for your account.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {orders.map((order) => {
                    const isSelected = selectedOrder?.id === order.id;
                    const orderReturns = customerReturns.filter((r) => r.order_id === order.id);
                    const latestReturn = orderReturns[0];
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => inspectOrder(order)}
                        className={`w-full rounded-xl border p-4 text-left transition shadow-card ${
                          isSelected
                            ? 'border-[#087E8B] bg-white ring-2 ring-[#087E8B]/15'
                            : 'border-slate-200 bg-white hover:border-[#087E8B]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#0B3558]">
                            {order.order_number}
                          </span>
                          <StatusBadge status={order.order_status} dot />
                        </div>
                        {latestReturn && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <StatusBadge
                              status={latestReturn.return_status}
                              label={`Return: ${latestReturn.return_status.replace(/_/g, ' ')}`}
                            />
                          </div>
                        )}
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                          <span>{formatDateOnly(order.created_at)}</span>
                          <span className="font-semibold text-[#263445]">
                            {formatINR(order.total_amount)}
                          </span>
                        </div>
                        {order.products?.length > 0 && (
                          <p className="mt-1.5 truncate text-xs text-slate-500">
                            {order.products.map((p) => p.product_name).join(', ')}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Selected Order Details & Shipment Timeline */}
            <section className="space-y-6 lg:col-span-8">
              {trackingError && (
                <ErrorMessage title="Tracking error" message={trackingError} />
              )}

              {!selectedOrder && !trackingLoading ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
                  <Package className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-[#0B3558]">
                    Select an order or enter an Order ID above to view tracking details.
                  </p>
                </div>
              ) : (
                selectedOrder && (
                  <>
                    {/* Order Summary Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="text-lg font-bold text-[#0B3558]">
                              {selectedOrder.order_number}
                            </h2>
                            <StatusBadge
                              status={
                                trackingData?.order_status || selectedOrder.order_status
                              }
                              dot
                            />
                            {selectedOrder.payment_status && (
                              <StatusBadge
                                status={selectedOrder.payment_status}
                                label={`Payment: ${selectedOrder.payment_status}`}
                              />
                            )}
                            {selectedOrderReturns[0] && (
                              <StatusBadge
                                status={selectedOrderReturns[0].return_status}
                                label={`Return: ${selectedOrderReturns[0].return_status.replace(/_/g, ' ')}`}
                              />
                            )}
                          </div>
                          {selectedOrder.created_at && (
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                              <Calendar className="h-3.5 w-3.5" />
                              Placed on {formatDateTime(selectedOrder.created_at)}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          {selectedOrder.total_amount != null && (
                            <div className="text-right">
                              <span className="text-xs text-slate-500">Order Total</span>
                              <p className="text-lg font-bold text-[#0B3558]">
                                {formatINR(selectedOrder.total_amount)}
                              </p>
                            </div>
                          )}

                          {canCancelOrder && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(selectedOrder)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel Order
                            </button>
                          )}

                          {canReturnOrder && (
                            <button
                              type="button"
                              onClick={() => openReturnModal(selectedOrder)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#066974]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Request Return
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Shipment Metadata Grid */}
                      {canSimulatePayment && (
                        <div className="mt-4 rounded-lg border border-[#087E8B]/25 bg-[#087E8B]/5 p-4">
                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <div className="flex items-start gap-2.5">
                              <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-[#087E8B]" />
                              <div>
                                <p className="text-sm font-semibold text-[#0B3558]">
                                  Awaiting Simulated Online Payment
                                </p>
                                <p className="text-xs text-slate-600">
                                  Simulate payment success to confirm and create shipment, or failure to cancel and restore stock.
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={simulatingPayment}
                                onClick={() => handleSimulatePayment('success')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A36A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#128758] disabled:opacity-60"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {simulatingPayment ? 'Processing...' : 'Pay (Success)'}
                              </button>
                              <button
                                type="button"
                                disabled={simulatingPayment}
                                onClick={() => handleSimulatePayment('failure')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Simulate Failure
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {activeShipment && (
                        <div className="mt-4 grid gap-4 rounded-lg border border-slate-200 bg-[#F7F9FC] p-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Courier
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-[#0B3558]">
                              {activeShipment.courier_name || '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Tracking Number
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-[#0B3558]">
                              {activeShipment.tracking_number || '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Shipment Status
                            </p>
                            <div className="mt-1">
                              <StatusBadge status={activeShipment.shipment_status} dot />
                            </div>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Expected Delivery
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-[#0B3558]">
                              {activeShipment.estimated_delivery
                                ? formatDateOnly(activeShipment.estimated_delivery)
                                : 'Not provided'}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Ordered Products Table */}
                      {selectedOrder.products?.length > 0 && (
                        <div className="mt-5">
                          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Ordered Items
                          </h3>
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                              <thead className="bg-[#F7F9FC] text-xs font-semibold text-slate-500">
                                <tr>
                                  <th className="px-4 py-2.5">Product</th>
                                  <th className="px-4 py-2.5">Product ID</th>
                                  <th className="px-4 py-2.5">Qty</th>
                                  <th className="px-4 py-2.5">Unit Price</th>
                                  <th className="px-4 py-2.5 text-right">Subtotal</th>
                                  {effectiveOrderStatus !== 'cancelled' && (
                                    <th className="px-4 py-2.5 text-right">Review &amp; Rating</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 bg-white">
                                {selectedOrder.products.map((item) => {
                                  const existingRev = myReviewsByProductId[item.product_id];
                                  return (
                                    <tr key={item.id || item.product_id}>
                                      <td className="px-4 py-2.5 font-medium text-[#0B3558]">
                                        <span>{item.product_name}</span>
                                        {returnedQtyByItemId[item.id] > 0 && (
                                          <span className="ml-2 inline-block rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                            Returned: {returnedQtyByItemId[item.id]}
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-4 py-2.5 text-xs text-slate-600">
                                        {item.product_id}
                                      </td>
                                      <td className="px-4 py-2.5">{item.quantity}</td>
                                      <td className="px-4 py-2.5">
                                        {formatINR(item.unit_price)}
                                      </td>
                                      <td className="px-4 py-2.5 text-right font-semibold text-[#0B3558]">
                                        {formatINR(item.subtotal)}
                                      </td>
                                      {effectiveOrderStatus !== 'cancelled' && (
                                        <td className="px-4 py-2.5 text-right">
                                          <button
                                            type="button"
                                            onClick={() => setReviewTargetProduct(item)}
                                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                              existingRev
                                                ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                                : 'border border-slate-200 bg-white text-[#0B3558] hover:border-[#087E8B] hover:text-[#087E8B]'
                                            }`}
                                          >
                                            <Star
                                              className={`h-3.5 w-3.5 ${
                                                existingRev
                                                  ? 'fill-amber-400 text-amber-400'
                                                  : 'text-slate-400'
                                              }`}
                                            />
                                            {existingRev
                                              ? `Edit (${existingRev.rating}/5)`
                                              : 'Rate / Review'}
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Return & Refund Status Card */}
                    {(selectedOrderReturns.length > 0 || selectedOrderRefunds.length > 0) && (
                      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
                        <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-[#0B3558]">
                          <RotateCcw className="h-4 w-4 text-[#087E8B]" />
                          Return &amp; Refund Details
                        </h3>

                        <div className="space-y-4">
                          {selectedOrderReturns.map((ret) => (
                            <div
                              key={ret.return_id}
                              className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-sm font-bold text-[#0B3558]">
                                  {ret.return_number}
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  <StatusBadge status={ret.return_status} dot />
                                  {ret.inspection_status && (
                                    <StatusBadge
                                      status={ret.inspection_status}
                                      label={`Inspection: ${ret.inspection_status}`}
                                    />
                                  )}
                                </div>
                              </div>

                              <p className="mt-2 text-xs text-[#263445]">
                                <span className="font-semibold">Reason:</span> {ret.reason}
                              </p>
                              {ret.comments && (
                                <p className="mt-1 text-xs text-slate-600">
                                  <span className="font-semibold">Comments:</span> {ret.comments}
                                </p>
                              )}
                              {ret.admin_note && (
                                <p className="mt-1 text-xs text-slate-600">
                                  <span className="font-semibold">Admin Note:</span> {ret.admin_note}
                                </p>
                              )}
                              {ret.items?.length > 0 && (
                                <p className="mt-1.5 text-xs text-slate-600">
                                  <span className="font-semibold">Returned Items:</span>{' '}
                                  {ret.items
                                    .map((it) => `${it.product_name || it.product_id} × ${it.quantity}`)
                                    .join(', ')}
                                </p>
                              )}
                              {ret.restocked_at && (
                                <p className="mt-1 text-xs font-medium text-[#16A36A]">
                                  Restocked to inventory on {formatDateTime(ret.restocked_at)}
                                </p>
                              )}
                            </div>
                          ))}

                          {selectedOrderRefunds.map((rf) => (
                            <div
                              key={rf.refund_id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4"
                            >
                              <div>
                                <p className="text-sm font-bold text-[#0B3558]">
                                  Refund {rf.refund_number}
                                </p>
                                <p className="text-xs text-slate-500">
                                  Amount: <span className="font-semibold text-[#0B3558]">{formatINR(rf.refund_amount)}</span>
                                  {rf.payment_reference ? ` · Ref: ${rf.payment_reference}` : ''}
                                </p>
                              </div>
                              <StatusBadge status={rf.refund_status} dot />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Shipment Timeline Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
                      <h3 className="mb-4 text-base font-semibold text-[#0B3558]">
                        Shipment Tracking Timeline
                      </h3>

                      {trackingLoading ? (
                        <div className="py-6">
                          <LoadingSpinner size="sm" label="Loading shipment events..." />
                        </div>
                      ) : noShipmentNotice ? (
                        <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-4 text-sm text-slate-600">
                          {noShipmentNotice}
                        </div>
                      ) : (
                        <OrderStatusTimeline
                          shipment={activeShipment}
                          orderStatus={
                            trackingData?.order_status || selectedOrder.order_status
                          }
                        />
                      )}
                    </div>
                  </>
                )
              )}
            </section>
          </div>
        </div>
      )}

      <ReviewModal
        open={Boolean(reviewTargetProduct)}
        product={reviewTargetProduct}
        existingReview={
          reviewTargetProduct
            ? myReviewsByProductId[reviewTargetProduct.product_id] || null
            : null
        }
        onClose={() => setReviewTargetProduct(null)}
        onSaved={(res) => {
          setActionMessage(res?.message || 'Review saved successfully.');
          loadOrders();
        }}
      />

      <ConfirmationDialog
        open={Boolean(cancelTarget)}
        title="Cancel this order?"
        description={`Are you sure you want to cancel ${cancelTarget?.order_number}? Stock quantities will be restored immediately.`}
        confirmLabel="Yes, Cancel Order"
        variant="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Return Request Modal */}
      {returnTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3558]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#087E8B]/10 text-[#087E8B]">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="return-modal-title" className="text-lg font-bold text-[#0B3558]">
                    Request Return
                  </h2>
                  <p className="text-xs text-slate-500">
                    Order {returnTarget.order_number}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B3558]"
                aria-label="Close return dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="mt-5 space-y-5">
              {returnError && <ErrorMessage message={returnError} />}

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Select Items to Return
                </p>
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                  {returnTarget.products.map((item) => {
                    const selectedQty = returnQuantities[item.id] || 0;
                    const isChecked = selectedQty > 0;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleReturnItemToggle(item)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#087E8B] focus:ring-[#087E8B]"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#0B3558]">
                              {item.product_name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.product_id} · Purchased: {item.quantity} · {formatINR(item.unit_price)} each
                            </p>
                          </div>
                        </label>

                        {isChecked && (
                          <div className="inline-flex items-center self-end rounded-lg border border-slate-200 bg-[#F7F9FC] sm:self-auto">
                            <button
                              type="button"
                              onClick={() =>
                                setReturnQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(1, selectedQty - 1),
                                }))
                              }
                              disabled={selectedQty <= 1}
                              className="p-1.5 text-[#263445] hover:bg-slate-200/60 disabled:opacity-40"
                              aria-label={`Decrease return quantity for ${item.product_name}`}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[2.25rem] text-center text-sm font-semibold text-[#0B3558]">
                              {selectedQty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setReturnQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Math.min(item.quantity, selectedQty + 1),
                                }))
                              }
                              disabled={selectedQty >= item.quantity}
                              className="p-1.5 text-[#263445] hover:bg-slate-200/60 disabled:opacity-40"
                              aria-label={`Increase return quantity for ${item.product_name}`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="return-reason-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Return Reason *
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {[
                    'Defective or damaged item',
                    'Wrong item received',
                    'Product not as described',
                    'No longer needed',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReturnReason(preset)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                        returnReason === preset
                          ? 'border-[#087E8B] bg-[#087E8B]/10 text-[#087E8B]'
                          : 'border-slate-200 bg-[#F7F9FC] text-[#263445] hover:border-[#087E8B]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  id="return-reason-input"
                  type="text"
                  required
                  minLength={3}
                  maxLength={100}
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Enter reason for return (3-100 characters)"
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="return-comments-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Additional Comments (Optional)
                </label>
                <textarea
                  id="return-comments-input"
                  rows={3}
                  maxLength={1000}
                  value={returnComments}
                  onChange={(e) => setReturnComments(e.target.value)}
                  placeholder="Add any extra details about the item condition or issue..."
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3.5 py-2 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  disabled={returnSubmitting}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#263445] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={returnSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#066974] disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  {returnSubmitting ? 'Submitting...' : 'Submit Return Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageLayout>
  );
}
