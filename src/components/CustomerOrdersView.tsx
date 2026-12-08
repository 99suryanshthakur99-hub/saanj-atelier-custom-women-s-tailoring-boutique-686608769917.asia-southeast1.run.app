import { CheckCircle2, CreditCard, MessageSquare, Scissors } from 'lucide-react';
import { formatINR, ORDER_STEPS, type TailoringOrder } from '../types/atelier';
import { ResilientImage } from './ResilientImage';

interface CustomerOrdersViewProps {
  orders: TailoringOrder[];
  onConfirmQuoteWithoutPay: (order: TailoringOrder) => Promise<void>;
  onOpenPayment: (order: TailoringOrder, plan?: 'deposit' | 'full') => void;
  onOpenChat: (order: TailoringOrder) => void;
  onZoomImage: (src: string, caption: string) => void;
  onStartNewOrder: () => void;
}

export function CustomerOrdersView({
  orders,
  onConfirmQuoteWithoutPay,
  onOpenPayment,
  onOpenChat,
  onZoomImage,
  onStartNewOrder,
}: CustomerOrdersViewProps) {
  if (orders.length === 0) {
    return (
      <div className="bg-white border border-[#E7E2D8] rounded-2xl p-10 text-center max-w-xl mx-auto">
        <Scissors className="w-8 h-8 text-[#7C2D3B]/70 mx-auto mb-3" />
        <h2 className="font-display text-2xl font-semibold text-[#1F1C19] mb-2">
          No Custom Orders Yet
        </h2>
        <p className="text-sm text-[#6B635B] mb-6 leading-relaxed">
          Commission your first custom kurti, saree blouse, lehenga, or tailored dress to track stitching progress live.
        </p>
        <button
          type="button"
          onClick={onStartNewOrder}
          className="min-h-[44px] px-6 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium hover:bg-[#63222E] transition-colors cursor-pointer"
        >
          Start Custom Order
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1F1C19]">My Custom Orders</h1>
          <p className="text-sm text-[#6B635B] mt-1">
            Follow every stitching milestone, review tailor quotes, settle deposits via Stripe, or chat directly with your tailor.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#6B635B]">
          {orders.length} {orders.length === 1 ? 'order' : 'orders'}
        </span>
      </div>

      <div className="space-y-6">
        {orders.map((order) => {
          const stepIndex = ORDER_STEPS.indexOf(order.status);
          const isDeclined = order.status === 'Declined';
          const allPhotos = [
            ...order.photoUrls,
            ...(order.uploadedPhotos || []).map((a) => a.dataUrl),
          ];
          const remaining = order.quotedPrice
            ? Math.max(0, Math.round(order.quotedPrice - (order.amountPaid || 0)))
            : 0;

          return (
            <article
              key={order.id}
              className="bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-6"
            >
              {/* Top Row: Order Identity + Price/Payment Summary */}
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-[#E7E2D8]">
                <div className="flex items-start gap-4">
                  {allPhotos[0] && (
                    <button
                      type="button"
                      onClick={() => onZoomImage(allPhotos[0], `${order.orderNumber} — ${order.garmentCategory}`)}
                      className="w-20 h-20 rounded-xl overflow-hidden border border-[#E7E2D8] shrink-0 cursor-pointer bg-[#F3EFE8]"
                    >
                      <ResilientImage src={allPhotos[0]} alt={order.garmentCategory} />
                    </button>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B635B]">
                      <span className="font-mono font-medium text-[#1F1C19]">{order.orderNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>{order.garmentCategory}</span>
                      {order.tailorName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#7C2D3B]">{order.tailorName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Due {order.estimatedCompletionDate || order.preferredDeliveryDate}</span>
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[#1F1C19] mt-0.5">
                      {order.status}
                    </h2>
                    <p className="text-xs text-[#6B635B] mt-1 line-clamp-2 max-w-2xl">
                      {order.customInstructions}
                    </p>
                  </div>
                </div>

                {/* Price & Payment Column */}
                <div className="md:text-right shrink-0 space-y-1">
                  {order.quotedPrice !== undefined ? (
                    <>
                      <p className="font-mono text-xl font-semibold tabular-nums text-[#1F1C19]">
                        {formatINR(order.quotedPrice)}
                      </p>
                      <p className="text-xs text-[#6B635B] font-mono tabular-nums">
                        {order.paymentStatus}
                        {order.amountPaid > 0 ? ` · Paid ${formatINR(order.amountPaid)}` : ''}
                      </p>
                      {order.paymentReceiptId && (
                        <p className="text-[11px] font-mono text-[#6B635B]">
                          Ref: {order.paymentReceiptId}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-medium text-[#1F1C19]">Awaiting Tailor Quote</p>
                      <p className="text-xs text-[#6B635B] font-mono tabular-nums">
                        {order.paymentStatus}
                        {order.amountPaid > 0 ? ` · Paid ${formatINR(order.amountPaid)}` : ''}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Step-by-Step Live Progress Timeline */}
              {!isDeclined ? (
                <div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {ORDER_STEPS.map((label, idx) => {
                      const completed = stepIndex >= idx;
                      const current = stepIndex === idx;
                      return (
                        <div
                          key={label}
                          className={`p-3 rounded-xl border transition-colors ${
                            current
                              ? 'border-[#7C2D3B] bg-[#7C2D3B]/5'
                              : completed
                                ? 'border-[#E7E2D8] bg-[#FAF9F6]'
                                : 'border-[#E7E2D8]/60 bg-white opacity-60'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono text-[11px] tabular-nums text-[#6B635B]">
                              0{idx + 1}
                            </span>
                            {completed && (
                              <CheckCircle2
                                className={`w-3.5 h-3.5 ${current ? 'text-[#7C2D3B]' : 'text-[#A6834B]'}`}
                              />
                            )}
                          </div>
                          <p
                            className={`text-xs leading-snug ${
                              current ? 'font-semibold text-[#7C2D3B]' : 'font-medium text-[#1F1C19]'
                            }`}
                          >
                            {label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                  Order declined by studio{order.tailorNotes ? `: ${order.tailorNotes}` : '.'}
                </div>
              )}

              {/* Tailor Note & Delivery Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-[#FAF9F6] border border-[#E7E2D8] rounded-xl p-4">
                <div>
                  <span className="font-medium text-[#1F1C19]">
                    {order.tailorName ? `Note from ${order.tailorName}` : 'Tailor Studio Note'}
                  </span>
                  <p className="text-[#6B635B] mt-1 leading-relaxed">
                    {order.tailorNotes || 'Your tailor is reviewing your fabric and measurements.'}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-[#1F1C19]">Delivery &amp; Measurements</span>
                  <p className="text-[#6B635B] mt-1">
                    {order.deliveryAddress} · {order.customerPhone}
                  </p>
                  <p className="font-mono tabular-nums text-[#1F1C19] mt-1">
                    Bust {order.measurements.bust} · Waist {order.measurements.waist} · Hip{' '}
                    {order.measurements.hip} · Len {order.measurements.garmentLength} ({order.measurementUnit})
                  </p>
                </div>
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  {order.status === 'Accepted & Quoted' && order.quotedPrice !== undefined && !order.quoteConfirmed && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenPayment(order, 'deposit')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-2 hover:bg-[#63222E] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <CreditCard className="w-4 h-4" />
                        Pay 40% Deposit ({formatINR(Math.round(order.quotedPrice * 0.4))})
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPayment(order, 'full')}
                        className="min-h-[44px] px-4 rounded-xl border border-[#7C2D3B] text-[#7C2D3B] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#7C2D3B]/5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Pay Full ({formatINR(order.quotedPrice)})
                      </button>
                      <button
                        type="button"
                        onClick={() => void onConfirmQuoteWithoutPay(order)}
                        className="min-h-[44px] px-4 rounded-xl border border-[#E7E2D8] text-[#1F1C19] text-xs font-medium hover:bg-[#F3EFE8] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Confirm Quote (Pay on Delivery)
                      </button>
                    </>
                  )}

                  {order.quotedPrice !== undefined &&
                    remaining > 0 &&
                    (order.quoteConfirmed || order.status !== 'Accepted & Quoted') &&
                    !isDeclined && (
                      <button
                        type="button"
                        onClick={() => onOpenPayment(order, 'full')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-2 hover:bg-[#63222E] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <CreditCard className="w-4 h-4" />
                        Pay Remaining Balance ({formatINR(remaining)})
                      </button>
                    )}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenChat(order)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#E7E2D8] bg-white text-[#1F1C19] text-xs font-medium inline-flex items-center gap-2 hover:border-[#7C2D3B] hover:text-[#7C2D3B] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MessageSquare className="w-4 h-4" />
                  Chat with Tailor
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
