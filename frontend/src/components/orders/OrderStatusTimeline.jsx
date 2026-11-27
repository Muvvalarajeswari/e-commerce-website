import { CheckCircle2, Clock, MapPin, PackageCheck, Truck } from 'lucide-react';
import { formatDateTime, formatStatusLabel } from '../../utils/formatters';

const SHIPMENT_STEPS = [
  { key: 'not_shipped', label: 'Order Confirmed' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'in_transit', label: 'In Transit' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
];

export default function OrderStatusTimeline({ shipment, orderStatus }) {
  if (!shipment) {
    return (
      <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-4 text-sm text-slate-600">
        Shipment details have not been created for this order yet.
        {orderStatus ? ` Current order status: ${formatStatusLabel(orderStatus)}.` : ''}
      </div>
    );
  }

  const events = Array.isArray(shipment.events) ? shipment.events : [];
  const currentIndex = SHIPMENT_STEPS.findIndex(
    (s) => s.key === String(shipment.shipment_status || '').toLowerCase()
  );

  return (
    <div className="space-y-6">
      {/* Progress Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {SHIPMENT_STEPS.map((step, index) => {
          const isReached = currentIndex >= index && currentIndex !== -1;
          const isCurrent = currentIndex === index;

          return (
            <div
              key={step.key}
              className={`flex flex-col items-start rounded-lg border p-3 transition ${
                isCurrent
                  ? 'border-[#087E8B] bg-[#087E8B]/5'
                  : isReached
                  ? 'border-[#16A36A]/30 bg-[#16A36A]/5'
                  : 'border-slate-200 bg-[#F7F9FC]'
              }`}
            >
              <div className="flex items-center gap-2">
                {isReached ? (
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      isCurrent ? 'text-[#087E8B]' : 'text-[#16A36A]'
                    }`}
                  />
                ) : (
                  <Clock className="h-4 w-4 text-slate-400" />
                )}
                <span
                  className={`text-xs font-semibold ${
                    isReached ? 'text-[#0B3558]' : 'text-slate-500'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Shipment Events from backend */}
      <div>
        <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Truck className="h-4 w-4 text-[#087E8B]" />
          Tracking History
        </h4>

        {events.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] p-4 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0B3558]">
                <PackageCheck className="h-4 w-4 text-[#087E8B]" />
                Status: {formatStatusLabel(shipment.shipment_status)}
              </span>
              {shipment.shipped_at && (
                <span>Shipped: {formatDateTime(shipment.shipped_at)}</span>
              )}
              {shipment.delivered_at && (
                <span>Delivered: {formatDateTime(shipment.delivered_at)}</span>
              )}
            </div>
          </div>
        ) : (
          <ol className="relative ml-2.5 space-y-4 border-l-2 border-slate-200 pl-5">
            {events.map((event, idx) => {
              const isLatest = idx === events.length - 1;
              return (
                <li key={`${event.status}-${idx}`} className="relative">
                  <span
                    className={`absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-4 ring-white ${
                      isLatest ? 'bg-[#16A36A]' : 'bg-[#087E8B]'
                    }`}
                  />
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0B3558]">
                        {formatStatusLabel(event.status)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatDateTime(event.created_at)}
                      </span>
                    </div>
                    {event.description && (
                      <p className="mt-1 text-sm text-[#263445]">{event.description}</p>
                    )}
                    {event.location && (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-[#087E8B]" />
                        {event.location}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
