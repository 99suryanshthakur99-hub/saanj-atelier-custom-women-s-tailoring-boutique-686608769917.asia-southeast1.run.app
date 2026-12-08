import { useEffect, useState } from 'react';
import { CreditCard, ExternalLink, Lock, ShieldCheck, X } from 'lucide-react';
import { auth } from '../lib/firebase';
import { formatINR, type PaymentPlan, type PaymentStatus, type TailoringOrder } from '../types/atelier';

export interface VerifiedPaymentResult {
  paymentPlan: PaymentPlan;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  depositAmount: number;
  paymentReceiptId: string;
}

interface PaymentModalProps {
  order: TailoringOrder;
  totalAmount: number;
  initialPlan?: 'deposit' | 'full';
  onClose: () => void;
  onPaymentComplete: (result: VerifiedPaymentResult) => Promise<void> | void;
}

export function PaymentModal({
  order,
  totalAmount,
  initialPlan = 'deposit',
  onClose,
  onPaymentComplete,
}: PaymentModalProps) {
  const alreadyPaid = order.amountPaid || 0;
  const remaining = Math.max(0, Math.round(totalAmount - alreadyPaid));
  const depositAmount = Math.round(totalAmount * 0.4);
  const canChooseDeposit = alreadyPaid === 0;

  const [paymentPlan, setPaymentPlan] = useState<'deposit' | 'full'>(
    canChooseDeposit ? initialPlan : 'full'
  );
  const [stripeConfigured, setStripeConfigured] = useState<boolean>(false);
  const [loadingConfig, setLoadingConfig] = useState<boolean>(true);
  const [stripeUrl, setStripeUrl] = useState<string | null>(null);
  const [cardholderName, setCardholderName] = useState<string>(order.customerName || '');
  const [cardNumber, setCardNumber] = useState<string>('4242 4242 4242 4242');
  const [expiry, setExpiry] = useState<string>('08/29');
  const [cvc, setCvc] = useState<string>('424');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const chargeNow =
    paymentPlan === 'deposit' && canChooseDeposit ? Math.min(depositAmount, remaining) : remaining;

  useEffect(() => {
    let active = true;
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((data: { stripeConfigured?: boolean }) => {
        if (active) {
          setStripeConfigured(Boolean(data.stripeConfigured));
          setLoadingConfig(false);
        }
      })
      .catch(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleStartLiveStripe() {
    setError(null);
    setSubmitting(true);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : null;
      const resp = await fetch('/api/payments/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          orderId: order.id,
          orderNumber: order.orderNumber,
          garmentCategory: order.garmentCategory,
          totalAmount,
          alreadyPaid,
          paymentPlan,
          customerEmail: auth.currentUser?.email || undefined,
          customerName: order.customerName,
        }),
      });
      const data = (await resp.json()) as {
        mode?: string;
        url?: string;
        error?: string;
      };
      if (!resp.ok) {
        setError(data.error || 'Unable to start Stripe Checkout.');
        setSubmitting(false);
        return;
      }
      if (data.mode === 'stripe' && data.url) {
        setStripeUrl(data.url);
      } else {
        setStripeConfigured(false);
      }
    } catch {
      setError('Could not connect to the payment server.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSandboxPay(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const digits = cardNumber.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) {
      setError('Enter a valid card number (16 digits for Stripe test cards).');
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(expiry.trim())) {
      setError('Enter expiry in MM/YY format.');
      return;
    }
    if (!/^\d{3,4}$/.test(cvc.trim())) {
      setError('Enter a valid 3 or 4 digit CVC.');
      return;
    }
    if (cardholderName.trim().length < 2) {
      setError('Enter the cardholder name.');
      return;
    }

    setSubmitting(true);
    try {
      const brand = digits.startsWith('4') ? 'Visa' : digits.startsWith('5') ? 'Mastercard' : 'Card';
      const resp = await fetch('/api/payments/sandbox-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          orderNumber: order.orderNumber,
          totalAmount,
          alreadyPaid,
          paymentPlan,
          cardLast4: digits.slice(-4),
          cardBrand: brand,
          cardholderName: cardholderName.trim(),
        }),
      });
      const data = (await resp.json()) as {
        paid?: boolean;
        receiptId?: string;
        paymentPlan?: PaymentPlan;
        paymentStatus?: PaymentStatus;
        amountPaid?: number;
        depositAmount?: number;
        error?: string;
      };

      if (!resp.ok || !data.paid || !data.receiptId) {
        setError(data.error || 'Card authorization was declined.');
        setSubmitting(false);
        return;
      }

      await onPaymentComplete({
        paymentPlan: data.paymentPlan || paymentPlan,
        paymentStatus: data.paymentStatus || (paymentPlan === 'full' ? 'Paid in Full' : 'Deposit Paid'),
        amountPaid: data.amountPaid ?? alreadyPaid + chargeNow,
        depositAmount: data.depositAmount ?? depositAmount,
        paymentReceiptId: data.receiptId,
      });
      onClose();
    } catch {
      setError('Unable to finalize checkout. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Stripe Tailoring Checkout"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E7E2D8] max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1.5 bg-[#E7E2D8] rounded-full mx-auto mt-3" />

        <div className="flex items-start justify-between gap-4 p-6 pb-4 border-b border-[#E7E2D8]">
          <div>
            <p className="text-xs text-[#6B635B] mb-0.5">
              Order {order.orderNumber} · {order.garmentCategory}
            </p>
            <h3 className="font-display text-2xl font-semibold text-[#1F1C19]">
              Secure Atelier Checkout
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B635B] hover:text-[#1F1C19] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Payment Plan Selector */}
          <div>
            <p className="text-xs font-medium text-[#6B635B] mb-2">Choose payment option</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {canChooseDeposit && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentPlan('deposit');
                    setStripeUrl(null);
                  }}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    paymentPlan === 'deposit'
                      ? 'border-[#7C2D3B] bg-[#7C2D3B]/5'
                      : 'border-[#E7E2D8] hover:border-[#C9BFB1]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[#1F1C19]">40% Deposit</span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#7C2D3B]">
                      {formatINR(depositAmount)}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B635B] mt-1">
                    Confirm cutting slot now; pay {formatINR(totalAmount - depositAmount)} upon delivery.
                  </p>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPaymentPlan('full');
                  setStripeUrl(null);
                }}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  !canChooseDeposit ? 'sm:col-span-2' : ''
                } ${
                  paymentPlan === 'full'
                    ? 'border-[#7C2D3B] bg-[#7C2D3B]/5'
                    : 'border-[#E7E2D8] hover:border-[#C9BFB1]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1F1C19]">
                    {alreadyPaid > 0 ? 'Remaining Balance' : 'Pay in Full'}
                  </span>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#7C2D3B]">
                    {formatINR(remaining)}
                  </span>
                </div>
                <p className="text-xs text-[#6B635B] mt-1">
                  {alreadyPaid > 0
                    ? `Total ${formatINR(totalAmount)} minus ${formatINR(alreadyPaid)} deposit already paid.`
                    : 'Complete full stitching payment upfront with instant receipt.'}
                </p>
              </button>
            </div>
          </div>

          {/* Summary Breakdown */}
          <div className="bg-[#FAF9F6] border border-[#E7E2D8] rounded-xl p-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#6B635B]">
              <span>Tailoring total</span>
              <span className="font-mono tabular-nums text-[#1F1C19]">{formatINR(totalAmount)}</span>
            </div>
            {alreadyPaid > 0 && (
              <div className="flex justify-between text-[#6B635B]">
                <span>Already paid</span>
                <span className="font-mono tabular-nums text-emerald-700">-{formatINR(alreadyPaid)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-[#E7E2D8] flex justify-between font-semibold text-[#1F1C19]">
              <span>Due today</span>
              <span className="font-mono tabular-nums text-[#7C2D3B]">{formatINR(chargeNow)}</span>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {loadingConfig ? (
            <p className="text-xs text-[#6B635B] text-center py-4">Connecting to payment gateway...</p>
          ) : stripeConfigured ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#6B635B]">
                <ShieldCheck className="w-4 h-4 text-[#7C2D3B] shrink-0" />
                <span>Encrypted INR checkout powered by Stripe. Card details never touch our servers.</span>
              </div>
              {stripeUrl ? (
                <a
                  href={stripeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-12 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#63222E] transition-colors"
                >
                  Continue to Stripe Checkout ({formatINR(chargeNow)})
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleStartLiveStripe}
                  className="w-full h-12 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#63222E] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {submitting ? 'Creating Stripe Session...' : `Pay ${formatINR(chargeNow)} with Stripe`}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleSandboxPay} className="space-y-4">
              <div className="text-xs text-[#6B635B] bg-[#F3EFE8] rounded-xl p-3 leading-relaxed">
                Stripe Test Sandbox active. Add <span className="font-mono text-[#1F1C19]">STRIPE_SECRET_KEY</span> in
                Secrets to switch to live Stripe Checkout sessions automatically.
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
                  Cardholder Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-white text-sm text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#1F1C19]">Card Number</label>
                  <button
                    type="button"
                    onClick={() => {
                      setCardNumber('4242 4242 4242 4242');
                      setExpiry('08/29');
                      setCvc('424');
                    }}
                    className="text-xs text-[#7C2D3B] hover:underline cursor-pointer"
                  >
                    Fill Stripe test card
                  </button>
                </div>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-[#6B635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={23}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#E7E2D8] bg-white font-mono text-sm tabular-nums text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Expiry</label>
                  <input
                    type="text"
                    required
                    maxLength={5}
                    placeholder="MM/YY"
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-white font-mono text-sm tabular-nums text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">CVC</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="424"
                    value={cvc}
                    onChange={(e) => setCvc(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-white font-mono text-sm tabular-nums text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#63222E] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {submitting ? 'Authorizing Payment...' : `Authorize ${formatINR(chargeNow)} Now`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
