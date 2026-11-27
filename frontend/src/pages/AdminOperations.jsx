import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import PageLayout from '../components/layout/PageLayout';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import {
  approveAdminReturn,
  completeAdminReturn,
  createAdminOrderShipment,
  createAdminReturnRefund,
  failAdminRefund,
  inspectAdminReturn,
  listAdminCustomers,
  listAdminOrders,
  listAdminRefunds,
  listAdminReturns,
  processAdminRefund,
  rejectAdminReturn,
  updateAdminShipmentStatus,
} from '../services/adminService';
import { formatDateTime, formatINR } from '../utils/formatters';

const TABS = [
  { id: 'customers', label: 'Customers', route: '/admin/customers', icon: Users },
  { id: 'orders', label: 'Orders', route: '/admin/orders', icon: Package },
  { id: 'returns', label: 'Returns', route: '/admin/returns', icon: RotateCcw },
  { id: 'refunds', label: 'Refunds', route: '/admin/refunds', icon: Banknote },
];

export default function AdminOperations({ initialTab = 'customers' }) {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [searchQuery, setSearchQuery] = useState('');

  const [customers, setCustomers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [returnsList, setReturnsList] = useState([]);
  const [refunds, setRefunds] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Modal state for Reject / Inspect / Process Refund / Fail Refund
  const [modalState, setModalState] = useState(null);
  const [modalInput, setModalInput] = useState('');
  const [modalNote, setModalNote] = useState('');
  const [modalResellable, setModalResellable] = useState(true);

  useEffect(() => {
    setActiveTab(initialTab);
    setSearchQuery('');
    setActionMessage('');
    setError('');
  }, [initialTab]);

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');

    try {
      if (activeTab === 'customers') {
        const res = await listAdminCustomers({ limit: 100, offset: 0 });
        setCustomers(res?.customers || []);
      } else if (activeTab === 'orders') {
        const res = await listAdminOrders({ limit: 100, offset: 0 });
        setOrders(res?.orders || []);
      } else if (activeTab === 'returns') {
        const res = await listAdminReturns({ limit: 100, offset: 0 });
        setReturnsList(res?.returns || []);
      } else if (activeTab === 'refunds') {
        const res = await listAdminRefunds({ limit: 100, offset: 0 });
        setRefunds(res?.refunds || []);
      }
    } catch (err) {
      setError(extractApiError(err, `Unable to load ${activeTab}.`));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, activeTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleTabSwitch = (tab) => {
    setActiveTab(tab.id);
    navigate(tab.route);
  };

  const runDirectAction = async (key, fn) => {
    setBusyId(key);
    setError('');
    setActionMessage('');
    try {
      const res = await fn();
      setActionMessage(res?.message || 'Action completed successfully.');
      await loadData();
    } catch (err) {
      setError(extractApiError(err, 'Unable to complete admin action.'));
    } finally {
      setBusyId(null);
    }
  };

  const openModal = (type, item) => {
    setModalState({ type, item });
    setModalInput('');
    setModalNote('');
    setModalResellable(true);
    setError('');
  };

  const handleModalSubmit = async (e) => {
    e.preventDefault();
    if (!modalState) return;
    const { type, item } = modalState;

    setBusyId(`${type}-${item.return_id || item.refund_id}`);
    setError('');
    setActionMessage('');

    try {
      let res;
      if (type === 'reject_return') {
        res = await rejectAdminReturn(item.return_id, modalInput.trim());
      } else if (type === 'inspect_return') {
        res = await inspectAdminReturn(item.return_id, {
          resellable: modalResellable,
          note: modalNote.trim() || null,
        });
      } else if (type === 'process_refund') {
        res = await processAdminRefund(item.refund_id, modalInput.trim());
      } else if (type === 'fail_refund') {
        res = await failAdminRefund(item.refund_id, modalInput.trim());
      }
      setActionMessage(res?.message || 'Action completed successfully.');
      setModalState(null);
      await loadData();
    } catch (err) {
      setError(extractApiError(err, 'Unable to complete admin action.'));
    } finally {
      setBusyId(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCustomers = useMemo(() => {
    if (!normalizedQuery) return customers;
    return customers.filter((c) =>
      [c.full_name, c.username, c.email, String(c.id)]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(normalizedQuery))
    );
  }, [customers, normalizedQuery]);

  const filteredOrders = useMemo(() => {
    if (!normalizedQuery) return orders;
    return orders.filter((o) =>
      [
        o.order_number,
        o.order_status,
        o.payment_status,
        o.customer?.email,
        o.customer?.full_name,
        o.shipment?.tracking_number,
      ]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(normalizedQuery))
    );
  }, [orders, normalizedQuery]);

  const filteredReturns = useMemo(() => {
    if (!normalizedQuery) return returnsList;
    return returnsList.filter((r) =>
      [
        r.return_number,
        r.order_number,
        r.customer_email,
        r.reason,
        r.return_status,
        r.inspection_status,
      ]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(normalizedQuery))
    );
  }, [returnsList, normalizedQuery]);

  const filteredRefunds = useMemo(() => {
    if (!normalizedQuery) return refunds;
    return refunds.filter((rf) =>
      [
        rf.refund_number,
        rf.return_number,
        rf.order_number,
        rf.customer_email,
        rf.customer_name,
        rf.refund_status,
        rf.payment_reference,
      ]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(normalizedQuery))
    );
  }, [refunds, normalizedQuery]);

  const activeTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <PageLayout
      title={`Admin · ${activeTabMeta.label}`}
      subtitle="View customers, manage orders, approve or inspect returns, and process refunds"
      actions={
        isAdmin && (
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#263445] transition hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )
      }
    >
      {!isAdmin ? (
        <div className="mx-auto mt-8 max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <Shield className="mx-auto h-9 w-9 text-[#087E8B]" />
          <h2 className="mt-3 text-lg font-semibold text-[#0B3558]">
            Administrator Sign-In Required
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Customers, orders, returns, and refunds are restricted to administrator accounts.
          </p>
          <Link
            to="/login"
            state={{ mode: 'admin' }}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#066974]"
          >
            <Shield className="h-4 w-4" />
            Sign In as Admin
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Tabs + Search Bar */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-2">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleTabSwitch(tab)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-[#0B3558] text-white'
                        : 'border border-slate-200 bg-[#F7F9FC] text-[#263445] hover:border-[#087E8B]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter ${activeTabMeta.label.toLowerCase()}...`}
                className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2 pl-9 pr-3 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
              />
            </div>
          </div>

          {error && <ErrorMessage message={error} onRetry={loadData} />}
          {actionMessage && (
            <div className="rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-4 py-3 text-sm font-medium text-[#16A36A]">
              {actionMessage}
            </div>
          )}

          {loading ? (
            <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-16 shadow-card">
              <LoadingSpinner size="lg" label={`Loading ${activeTabMeta.label.toLowerCase()}...`} />
            </div>
          ) : (
            <>
              {/* CUSTOMERS TABLE */}
              {activeTab === 'customers' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      No customers found.
                    </div>
                  ) : (
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-[#F7F9FC] text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Username</th>
                          <th className="px-4 py-3">Email</th>
                          <th className="px-4 py-3">Account</th>
                          <th className="px-4 py-3">Email Verified</th>
                          <th className="px-4 py-3">Joined</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {filteredCustomers.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-semibold text-[#0B3558]">
                              {c.full_name} <span className="text-xs font-normal text-slate-400">#{c.id}</span>
                            </td>
                            <td className="px-4 py-3 text-[#263445]">{c.username}</td>
                            <td className="px-4 py-3 text-[#263445]">{c.email}</td>
                            <td className="px-4 py-3">
                              <StatusBadge status={c.is_active ? 'active' : 'failed'} label={c.is_active ? 'Active' : 'Inactive'} dot />
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={c.is_email_verified ? 'approved' : 'pending'} label={c.is_email_verified ? 'Verified' : 'Unverified'} />
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {formatDateTime(c.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* ORDERS TABLE */}
              {activeTab === 'orders' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
                  {filteredOrders.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      No orders found.
                    </div>
                  ) : (
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-[#F7F9FC] text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Order</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Items</th>
                          <th className="px-4 py-3">Total</th>
                          <th className="px-4 py-3">Order Status</th>
                          <th className="px-4 py-3">Payment</th>
                          <th className="px-4 py-3">Shipment</th>
                          <th className="px-4 py-3">Created</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {filteredOrders.map((o) => {
                          const shipStatus = o.shipment?.shipment_status;
                          const shipId = o.shipment?.id;
                          const isOnlinePending =
                            !o.shipment &&
                            o.payment_method === 'simulated_online' &&
                            o.payment_status === 'pending';

                          return (
                            <tr key={o.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-semibold text-[#0B3558]">
                                {o.order_number}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium text-[#263445]">{o.customer?.full_name}</p>
                                <p className="text-xs text-slate-500">{o.customer?.email}</p>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                {(o.items || []).map((it) => `${it.product_name} × ${it.quantity}`).join(', ') || '—'}
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#0B3558]">
                                {formatINR(o.total_amount)}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge status={o.order_status} dot />
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge status={o.payment_status} />
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                {o.shipment ? (
                                  <div className="space-y-1">
                                    <StatusBadge status={shipStatus} dot />
                                    <p className="text-[11px] text-slate-500">{o.shipment.tracking_number}</p>
                                  </div>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500">
                                {formatDateTime(o.created_at)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {o.order_status === 'cancelled' ? (
                                  <span className="text-xs text-slate-400">Cancelled</span>
                                ) : isOnlinePending ? (
                                  <span className="text-xs text-slate-400">Awaiting payment</span>
                                ) : !o.shipment ? (
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() =>
                                      runDirectAction(`create-ship-${o.id}`, () =>
                                        createAdminOrderShipment(o.id, {
                                          courier_name: 'ShopAssist Express',
                                          tracking_number: `TRK-${o.order_number}`,
                                        })
                                      )
                                    }
                                    className="rounded-md bg-[#0B3558] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#082945] disabled:opacity-50"
                                  >
                                    Create Shipment
                                  </button>
                                ) : shipStatus === 'not_shipped' && shipId ? (
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() =>
                                      runDirectAction(`ship-${shipId}-shipped`, () =>
                                        updateAdminShipmentStatus(shipId, 'shipped')
                                      )
                                    }
                                    className="rounded-md bg-[#087E8B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#066974] disabled:opacity-50"
                                  >
                                    Shipped
                                  </button>
                                ) : shipStatus === 'shipped' && shipId ? (
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() =>
                                      runDirectAction(`ship-${shipId}-in_transit`, () =>
                                        updateAdminShipmentStatus(shipId, 'in_transit')
                                      )
                                    }
                                    className="rounded-md bg-[#087E8B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#066974] disabled:opacity-50"
                                  >
                                    In Transit
                                  </button>
                                ) : shipStatus === 'in_transit' && shipId ? (
                                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() =>
                                        runDirectAction(`ship-${shipId}-out`, () =>
                                          updateAdminShipmentStatus(shipId, 'out_for_delivery')
                                        )
                                      }
                                      className="rounded-md border border-[#087E8B] bg-white px-2.5 py-1 text-xs font-semibold text-[#087E8B] hover:bg-[#087E8B]/10 disabled:opacity-50"
                                    >
                                      Out for Delivery
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() =>
                                        runDirectAction(`ship-${shipId}-delivered`, () =>
                                          updateAdminShipmentStatus(shipId, 'delivered')
                                        )
                                      }
                                      className="rounded-md bg-[#16A36A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#128758] disabled:opacity-50"
                                    >
                                      Delivered
                                    </button>
                                  </div>
                                ) : shipStatus === 'out_for_delivery' && shipId ? (
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() =>
                                      runDirectAction(`ship-${shipId}-delivered`, () =>
                                        updateAdminShipmentStatus(shipId, 'delivered')
                                      )
                                    }
                                    className="rounded-md bg-[#16A36A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#128758] disabled:opacity-50"
                                  >
                                    Delivered
                                  </button>
                                ) : (
                                  <span className="text-xs font-medium text-slate-500">
                                    {shipStatus === 'delivered' ? 'Completed' : 'Returned'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* RETURNS TABLE */}
              {activeTab === 'returns' && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-[#087E8B]/20 bg-[#087E8B]/5 px-4 py-2.5 text-xs text-[#263445]">
                    Return workflow: <span className="font-semibold">Approve</span> →{' '}
                    <span className="font-semibold">Complete</span> →{' '}
                    <span className="font-semibold">Inspect</span> (choosing{' '}
                    <span className="font-semibold text-[#16A36A]">Resellable</span> automatically increases product stock) →{' '}
                    <span className="font-semibold">Create Refund</span>.
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
                  {filteredReturns.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      No return requests found.
                    </div>
                  ) : (
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-[#F7F9FC] text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Return</th>
                          <th className="px-4 py-3">Order &amp; Customer</th>
                          <th className="px-4 py-3">Reason</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Inspection</th>
                          <th className="px-4 py-3">Created</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {filteredReturns.map((r) => (
                          <tr key={r.return_id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-semibold text-[#0B3558]">
                              {r.return_number}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#0B3558]">{r.order_number}</p>
                              <p className="text-xs text-slate-500">{r.customer_email}</p>
                            </td>
                            <td className="max-w-xs px-4 py-3">
                              <p className="text-sm text-[#263445]">{r.reason}</p>
                              {r.comments && (
                                <p className="mt-0.5 truncate text-xs text-slate-500" title={r.comments}>
                                  {r.comments}
                                </p>
                              )}
                              {r.admin_note && (
                                <p className="mt-0.5 text-xs text-slate-500">
                                  Note: {r.admin_note}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={r.return_status} dot />
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={r.inspection_status || 'pending'} />
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {formatDateTime(r.created_at)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {r.return_status === 'pending_review' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyId === `approve-${r.return_id}`}
                                      onClick={() =>
                                        runDirectAction(`approve-${r.return_id}`, () =>
                                          approveAdminReturn(r.return_id)
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md bg-[#16A36A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#128758] disabled:opacity-60"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openModal('reject_return', r)}
                                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      Reject
                                    </button>
                                  </>
                                )}
                                {r.return_status === 'approved' && (
                                  <button
                                    type="button"
                                    disabled={busyId === `complete-${r.return_id}`}
                                    onClick={() =>
                                      runDirectAction(`complete-${r.return_id}`, () =>
                                        completeAdminReturn(r.return_id)
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-md bg-[#087E8B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#066974] disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Complete
                                  </button>
                                )}
                                {r.return_status === 'completed' &&
                                  (r.inspection_status || 'pending') === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() => openModal('inspect_return', r)}
                                      className="inline-flex items-center gap-1 rounded-md bg-[#0B3558] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#082945]"
                                    >
                                      <ClipboardCheck className="h-3.5 w-3.5" />
                                      Inspect
                                    </button>
                                  )}
                                {r.return_status === 'completed' &&
                                  r.inspection_status &&
                                  r.inspection_status !== 'pending' && (
                                    <button
                                      type="button"
                                      disabled={busyId === `refund-${r.return_id}`}
                                      onClick={() =>
                                        runDirectAction(`refund-${r.return_id}`, () =>
                                          createAdminReturnRefund(r.return_id)
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md bg-[#16A36A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#128758] disabled:opacity-60"
                                    >
                                      <Banknote className="h-3.5 w-3.5" />
                                      Create Refund
                                    </button>
                                  )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  </div>
                </div>
              )}

              {/* REFUNDS TABLE */}
              {activeTab === 'refunds' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
                  {filteredRefunds.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      No refunds found.
                    </div>
                  ) : (
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-[#F7F9FC] text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Refund</th>
                          <th className="px-4 py-3">Order &amp; Return</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Reference / Note</th>
                          <th className="px-4 py-3">Created</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {filteredRefunds.map((rf) => (
                          <tr key={rf.refund_id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-semibold text-[#0B3558]">
                              {rf.refund_number}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#0B3558]">{rf.order_number}</p>
                              <p className="text-xs text-slate-500">{rf.return_number}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#263445]">{rf.customer_name}</p>
                              <p className="text-xs text-slate-500">{rf.customer_email}</p>
                            </td>
                            <td className="px-4 py-3 font-bold text-[#0B3558]">
                              {formatINR(rf.refund_amount)}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={rf.refund_status} dot />
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {rf.payment_reference || rf.admin_note || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {formatDateTime(rf.created_at)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {rf.refund_status === 'pending' && (
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openModal('process_refund', rf)}
                                    className="inline-flex items-center gap-1 rounded-md bg-[#16A36A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#128758]"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Process
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openModal('fail_refund', rf)}
                                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Fail
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Action Modal */}
      {modalState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3558]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B3558]">
                {modalState.type === 'reject_return' && `Reject ${modalState.item.return_number}`}
                {modalState.type === 'inspect_return' && `Inspect ${modalState.item.return_number}`}
                {modalState.type === 'process_refund' && `Process ${modalState.item.refund_number}`}
                {modalState.type === 'fail_refund' && `Fail ${modalState.item.refund_number}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0B3558]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="mt-4 space-y-4">
              {modalState.type === 'inspect_return' ? (
                <>
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Inspection Outcome
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setModalResellable(true)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                          modalResellable
                            ? 'border-[#16A36A] bg-[#16A36A]/10 text-[#16A36A]'
                            : 'border-slate-200 text-[#263445]'
                        }`}
                      >
                        Resellable (Restock)
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalResellable(false)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                          !modalResellable
                            ? 'border-red-300 bg-red-50 text-red-700'
                            : 'border-slate-200 text-[#263445]'
                        }`}
                      >
                        Damaged (No Restock)
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Inspection Note (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={modalNote}
                      onChange={(e) => setModalNote(e.target.value)}
                      placeholder="Condition notes..."
                      className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {modalState.type === 'process_refund'
                      ? 'Payment Reference *'
                      : modalState.type === 'reject_return'
                      ? 'Rejection Reason *'
                      : 'Failure Reason *'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={modalState.type === 'process_refund' ? 1 : 3}
                    value={modalInput}
                    onChange={(e) => setModalInput(e.target.value)}
                    placeholder={
                      modalState.type === 'process_refund'
                        ? 'e.g. TXN-987654321'
                        : 'Enter reason...'
                    }
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalState(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-[#263445] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busyId)}
                  className="rounded-lg bg-[#087E8B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066974] disabled:opacity-60"
                >
                  {busyId ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageLayout>
  );
}
