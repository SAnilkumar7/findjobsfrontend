

// import React, { useState } from 'react';
// import type { Package } from '../types/index.ts';
// import { useAuth } from '../context/AuthContext.tsx';
// import { usePackages } from '../context/PackagesContext.tsx';
// import { getReferral, clearReferral } from '../referral.ts'; // ADDED (creator referral)
// import { notify } from './Notifications.tsx'; // TOAST
// import {
//   X,
//   CheckCircle2,
//   ShieldCheck,
//   Lock,
//   ArrowRight,
//   AlertCircle,
//   Loader2,
//   Sparkles,
//   CreditCard,
// } from 'lucide-react';

// // Loads Razorpay's checkout script only when the user clicks Pay
// const loadRazorpay = (): Promise<boolean> =>
//   new Promise((resolve) => {
//     if ((window as any).Razorpay) return resolve(true);

//     const existing = document.getElementById('razorpay-checkout-script');
//     if (existing) {
//       existing.addEventListener('load', () => resolve(true));
//       existing.addEventListener('error', () => resolve(false));
//       return;
//     }

//     const script = document.createElement('script');
//     script.id = 'razorpay-checkout-script';
//     script.src = 'https://checkout.razorpay.com/v1/checkout.js';
//     script.onload = () => resolve(true);
//     script.onerror = () => resolve(false);
//     document.body.appendChild(script);
//   });

// // TOAST: statuses for which apiBase.ts already shows a global toast
// const GLOBAL_TOASTED_STATUSES = [429, 502, 503, 504];

// interface PaymentModalProps {
//   packageItem: Package;
//   onClose: () => void;
//   onSuccess: (packageSlug: string) => void;
//   navigate: (path: string) => void;
// }

// export const PaymentModal: React.FC<PaymentModalProps> = ({
//   packageItem,
//   onClose,
//   onSuccess,
//   navigate,
// }) => {
//   const { user, token, refreshAccess } = useAuth();
//   const { formatPrice } = usePackages();

//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState<string | null>(null);
//   const [success, setSuccess] = useState(false);
//   const [verifiedPayment, setVerifiedPayment] = useState<any>(null);

//   const isAllAccess = packageItem.slug === 'all';

//   const handleProceedToPayment = async () => {
//     if (!user || !token) {
//       navigate('/login');
//       return;
//     }

//     setLoading(true);
//     setError(null);

//     // TOAST: loading toast shown while the order is being created
//     const loadingToast = notify.loading('Opening secure payment...');
//     // TOAST: becomes true once the user completes payment, so "cancelled" is not shown after success
//     let paid = false;

//     try {
//       // 0. Make sure the Razorpay script is loaded before creating an order
//       const gatewayReady = await loadRazorpay();
//       if (!gatewayReady) {
//         throw new Error('Payment gateway failed to load. Please refresh and try again.');
//       }

//       // 1. Create order on server (server looks up price from DB)
//       const orderRes = await fetch('/api/payments/create-order', {
//         method: 'POST',
//         headers: {
//           'Content-Type': 'application/json',
//           Authorization: `Bearer ${token}`,
//         },
//         body: JSON.stringify({ package_id: packageItem.id, ref_code: getReferral() || undefined }), // ADDED ref_code
//       });

//       if (!orderRes.ok) {
//         const errData = await orderRes.json().catch(() => ({})); // TOAST: safe against non-JSON (cold start) bodies
//         const orderErr: any = new Error(errData.detail || 'Failed to initialize payment order');
//         // TOAST: apiBase.ts already showed a toast for these statuses
//         if (GLOBAL_TOASTED_STATUSES.includes(orderRes.status)) orderErr.__toasted = true;
//         throw orderErr;
//       }

//       const orderData = await orderRes.json();

//       if (!(window as any).Razorpay) {
//         throw new Error('Payment gateway failed to load. Please refresh and try again.');
//       }

//       // TOAST: order is ready, Razorpay window is about to open
//       notify.dismiss(loadingToast);

//       // Real Razorpay checkout flow
//       const options = {
//         key: orderData.key_id,
//         amount: orderData.amount,
//         currency: orderData.currency,
//         name: 'FindMyJobs India',
//         description: `Unlock ${packageItem.name}`,
//         order_id: orderData.order_id,
//         prefill: {
//           name: user.name,
//           email: user.email,
//           contact: user.phone || '',
//         },
//         theme: {
//           color: '#4f46e5',
//         },
//         handler: async function (response: any) {
//           paid = true; // TOAST: user completed payment, so do not show "cancelled"
//           const verifyToast = notify.loading('Verifying your payment...'); // TOAST
//           try {
//             setLoading(true);
//             const verifyRes = await fetch('/api/payments/verify', {
//               method: 'POST',
//               headers: {
//                 'Content-Type': 'application/json',
//                 Authorization: `Bearer ${token}`,
//               },
//               body: JSON.stringify({
//                 package_id: packageItem.id,
//                 razorpay_order_id: response.razorpay_order_id,
//                 razorpay_payment_id: response.razorpay_payment_id,
//                 razorpay_signature: response.razorpay_signature,
//               }),
//             });

//             if (!verifyRes.ok) {
//               const vErr = await verifyRes.json().catch(() => ({})); // TOAST: safe against non-JSON bodies
//               throw new Error(vErr.detail || 'Payment signature verification failed.');
//             }

//             const verifyData = await verifyRes.json();
//             setVerifiedPayment(verifyData);
//             clearReferral(); // ADDED: purchase done, forget the creator code
//             await refreshAccess();
//             setSuccess(true);
//             onSuccess(packageItem.slug);
//             // TOAST: shown only after the backend verified the payment
//             notify.success('Payment successful. Access unlocked 🎉', verifyToast);
//           } catch (verErr: any) {
//             setError(verErr.message || 'Payment verification failed');
//             // TOAST: tell the user what to do if money was deducted
//             notify.error(
//               `${verErr.message || 'Payment verification failed'}. If money was deducted, contact support@findmyjobs.in with your payment ID.`,
//               verifyToast
//             );
//           } finally {
//             setLoading(false);
//           }
//         },
//         modal: {
//           ondismiss: function () {
//             setLoading(false);
//             // TOAST: user closed the Razorpay window without paying
//             if (!paid) notify.info('Payment cancelled', 'pay-cancel');
//           },
//         },
//       };

//       const rzp = new (window as any).Razorpay(options);
//       rzp.on('payment.failed', function (resp: any) {
//         const failMsg = resp.error?.description || 'Payment was declined or cancelled';
//         setError(failMsg);
//         setLoading(false);
//         notify.error(`Payment failed: ${failMsg}. You were not charged.`, 'pay-failed'); // TOAST
//       });
//       rzp.open();
//     } catch (err: any) {
//       console.error('Payment flow error:', err);
//       const msg = err.message || 'Payment processing failed. Please try again.';
//       setError(msg);
//       setLoading(false);
//       // TOAST: replace the loading toast with the error, unless apiBase.ts already toasted it
//       if (err?.__toasted) {
//         notify.dismiss(loadingToast);
//       } else {
//         notify.error(msg, loadingToast);
//       }
//     }
//   };

//   return (
//     <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
//       <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
//         {/* Header */}
//         <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
//           <div className="flex items-center gap-2 text-slate-800 font-semibold text-base">
//             <Lock className="w-4 h-4 text-indigo-600" />
//             <span>{success ? 'Payment Successful' : 'Secure Razorpay Checkout'}</span>
//           </div>
//           <button
//             onClick={onClose}
//             className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
//           >
//             <X className="w-5 h-5" />
//           </button>
//         </div>

//         {/* Content Body */}
//         <div className="p-6">
//           {success ? (
//             /* Success State */
//             <div className="text-center py-4 space-y-4">
//               <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
//                 <CheckCircle2 className="w-10 h-10" />
//               </div>
//               <div>
//                 <h3 className="text-xl font-bold text-slate-900">
//                   Access Unlocked Instantly!
//                 </h3>
//                 <p className="text-sm text-slate-600 mt-1 max-w-sm mx-auto">
//                   Your payment of <strong className="text-slate-900">{formatPrice(packageItem.price)}</strong> has been verified. Access to{' '}
//                   <strong className="text-indigo-600">{packageItem.name}</strong> is now active.
//                 </p>
//               </div>

//               {/* Receipt Summary Box */}
//               <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-left text-xs space-y-1.5 text-slate-600">
//                 <div className="flex justify-between">
//                   <span className="text-slate-400">Payment ID:</span>
//                   <span className="font-mono text-slate-800 font-medium">
//                     {verifiedPayment?.payment_id || 'pay_verified'}
//                   </span>
//                 </div>
//                 <div className="flex justify-between">
//                   <span className="text-slate-400">Category Unlocked:</span>
//                   <span className="font-semibold text-emerald-700">
//                     {isAllAccess ? 'All Categories (IT, Non-IT, Banking)' : packageItem.name}
//                   </span>
//                 </div>
//                 <div className="flex justify-between">
//                   <span className="text-slate-400">Access Duration:</span>
//                   <span className="text-slate-800 font-medium">Unlimited Access</span>
//                 </div>
//               </div>

//               {/* Action Buttons */}
//               <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
//                 {isAllAccess ? (
//                   <>
//                     <button
//                       onClick={() => {
//                         onClose();
//                         navigate('/jobs/it');
//                       }}
//                       className="flex-1 py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
//                     >
//                       IT Jobs <ArrowRight className="w-4 h-4" />
//                     </button>
//                     <button
//                       onClick={() => {
//                         onClose();
//                         navigate('/jobs/banking');
//                       }}
//                       className="flex-1 py-2.5 px-3 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
//                     >
//                       Banking Jobs <ArrowRight className="w-4 h-4" />
//                     </button>
//                   </>
//                 ) : (
//                   <button
//                     onClick={() => {
//                       onClose();
//                       navigate(`/jobs/${packageItem.slug}`);
//                     }}
//                     className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-colors"
//                   >
//                     Browse Unlocked Jobs Now <ArrowRight className="w-4 h-4" />
//                   </button>
//                 )}
//               </div>
//             </div>
//           ) : (
//             /* Order Checkout Details */
//             <div className="space-y-5">
//               {/* Package Banner */}
//               <div className={`p-4 rounded-xl border ${
//                 isAllAccess
//                   ? 'bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200'
//                   : 'bg-slate-50 border-slate-200'
//               }`}>
//                 <div className="flex justify-between items-start">
//                   <div>
//                     {isAllAccess && (
//                       <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded-full mb-1 uppercase tracking-wider">
//                         <Sparkles className="w-3 h-3" /> Best Value Bundle
//                       </span>
//                     )}
//                     <h3 className="font-bold text-slate-900 text-lg">
//                       {packageItem.name}
//                     </h3>
//                     <p className="text-xs text-slate-600 mt-0.5">
//                       {packageItem.description}
//                     </p>
//                   </div>
//                   <div className="text-right pl-3">
//                     <div className="text-2xl font-extrabold text-slate-900">
//                       {formatPrice(packageItem.price)}
//                     </div>
//                     <span className="text-[11px] text-slate-400 font-medium">
//                       One-time fee
//                     </span>
//                   </div>
//                 </div>
//               </div>

//               {/* Inclusions */}
//               <div className="space-y-2">
//                 <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
//                   What&apos;s Included:
//                 </div>
//                 <div className="space-y-1.5 text-xs text-slate-700">
//                   <div className="flex items-center gap-2">
//                     <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
//                     <span>Instant access to verified job listings in this category</span>
//                   </div>
//                   <div className="flex items-center gap-2">
//                     <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
//                     <span>Direct links to original employer application pages</span>
//                   </div>
//                   <div className="flex items-center gap-2">
//                     <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
//                     <span>View full requirements, salary ranges, and eligibility criteria</span>
//                   </div>
//                   {isAllAccess && (
//                     <div className="flex items-center gap-2 font-medium text-indigo-700">
//                       <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
//                       <span>Unlocks all 3 categories (IT + Non-IT + Banking) forever</span>
//                     </div>
//                   )}
//                   <div className="flex items-center gap-2 text-slate-500">
//                     <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
//                     <span>No recurring monthly subscriptions or hidden charges</span>
//                   </div>
//                 </div>
//               </div>

//               {/* Error Message */}
//               {error && (
//                 <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
//                   <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
//                   <div>
//                     <strong className="font-semibold">Payment Failed: </strong>
//                     <span>{error}</span>
//                   </div>
//                 </div>
//               )}

//               {/* Trust badges */}
//               <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 px-3 py-2 rounded-lg border border-slate-100">
//                 <span className="flex items-center gap-1">
//                   <Lock className="w-3.5 h-3.5 text-slate-500" /> 256-bit SSL Encrypted
//                 </span>
//                 <span className="flex items-center gap-1">
//                   <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> 100% Idempotent Access
//                 </span>
//                 <span>Powered by Razorpay</span>
//               </div>

//               {/* Payment Button */}
//               <div className="pt-1">
//                 <button
//                   id="btn-trigger-razorpay"
//                   disabled={loading}
//                   onClick={handleProceedToPayment}
//                   className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
//                 >
//                   {loading ? (
//                     <>
//                       <Loader2 className="w-4 h-4 animate-spin" /> Verifying Payment...
//                     </>
//                   ) : (
//                     <>
//                       <CreditCard className="w-4 h-4" /> Pay {formatPrice(packageItem.price)} via Razorpay
//                     </>
//                   )}
//                 </button>
//               </div>
//             </div>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// };  







































import React, { useEffect, useRef, useState } from 'react';
import type { Package } from '../types/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { usePackages } from '../context/PackagesContext.tsx';
import { getReferral, clearReferral } from '../referral.ts'; // creator referral
import { notify } from './Notifications.tsx'; // TOAST
import {
  X,
  CheckCircle2,
  ShieldCheck,
  Lock,
  ArrowRight,
  AlertCircle,
  Loader2,
  Sparkles,
  CreditCard,
} from 'lucide-react';

// TOAST: statuses for which apiBase.ts already shows a global toast
const GLOBAL_TOASTED_STATUSES = [429, 502, 503, 504];

type Stage = 'details' | 'paying' | 'success';

interface PaymentInfo {
  orderId: string;
  qrCode: string | null;
  paymentLink: string | null;
  paymentUrl: string | null;
  intents: Record<string, string>;
  expiresAt: number | null; // unix seconds
}

// Maps the backend's `payment` object to local state
const toInfo = (orderId: string, p: any): PaymentInfo => ({
  orderId,
  qrCode: p?.qr_code || null,
  paymentLink: p?.payment_link || null,
  paymentUrl: p?.payment_url || null,
  intents: p?.intents && typeof p.intents === 'object' ? p.intents : {},
  expiresAt: typeof p?.expires_at === 'number' ? p.expires_at : null,
});

// Never put a script-like link into an href
const isSafeLink = (u: unknown): u is string =>
  typeof u === 'string' && u.length > 0 && !/^\s*(javascript|data|vbscript):/i.test(u);

const qrSrc = (qr: string) => (qr.startsWith('data:') ? qr : `data:image/png;base64,${qr}`);

const appLabel = (key: string) => {
  const k = key.toLowerCase();
  if (k.includes('phonepe')) return 'PhonePe';
  if (k.includes('gpay') || k.includes('googlepay') || k.includes('tez')) return 'Google Pay';
  if (k.includes('paytm')) return 'Paytm';
  if (k.includes('bhim')) return 'BHIM';
  if (k.includes('cred')) return 'CRED';
  if (k.includes('amazon')) return 'Amazon Pay';
  return key.charAt(0).toUpperCase() + key.slice(1);
};

const formatMmSs = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const IS_MOBILE =
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

interface PaymentModalProps {
  packageItem: Package;
  onClose: () => void;
  onSuccess: (packageSlug: string) => void;
  navigate: (path: string) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  packageItem,
  onClose,
  onSuccess,
  navigate,
}) => {
  const { user, token, refreshAccess } = useAuth();
  const { formatPrice } = usePackages();

  const [stage, setStage] = useState<Stage>('details');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [payFailed, setPayFailed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [paidRef, setPaidRef] = useState<string | null>(null);

  const paidOnce = useRef(false);
  const isAllAccess = packageItem.slug === 'all';

  // Called when the SERVER has confirmed the payment with SMEPay
  const handlePaid = async (orderId: string) => {
    if (paidOnce.current) return;
    paidOnce.current = true;
    try {
      clearReferral(); // purchase done, forget the creator code
      await refreshAccess();
    } catch {
      /* access refresh failure must not hide a successful payment */
    }
    setPaidRef(orderId);
    setStage('success');
    onSuccess(packageItem.slug);
    notify.success('Payment successful. Access unlocked 🎉', 'pay-success'); // TOAST
  };
  // Always-current copy so the polling effect never uses a stale closure
  const handlePaidRef = useRef(handlePaid);
  handlePaidRef.current = handlePaid;

  // 1-second clock for the QR countdown (only while waiting for payment)
  useEffect(() => {
    if (stage !== 'paying') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stage]);

  // Poll OUR backend; the backend verifies with SMEPay. The browser never decides success.
  // Fast at the start (most people pay within a minute), slower later to spare the server.
  // The server checks SMEPay at most once per 2 seconds per order, so polling faster is pointless.
  useEffect(() => {
    if (stage !== 'paying' || !info || !token) return;
    let stopped = false;
    let inFlight = false;
    const controller = new AbortController();
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const nextDelay = () => {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 60_000) return 2000;
      if (elapsed < 120_000) return 3000;
      return 5000;
    };

    const tick = async () => {
      if (stopped || inFlight) return;
      inFlight = true;
      if (timer) clearTimeout(timer);
      try {
        const r = await fetch(`/api/payments/status/${encodeURIComponent(info.orderId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (r.ok) {
          const data = await r.json();
          if (stopped) return;
          if (data.status === 'SUCCESS') {
            await handlePaidRef.current(info.orderId);
            return;
          }
          setPayFailed(data.status === 'FAILED');
        }
      } catch {
        /* network blip: keep polling */
      } finally {
        inFlight = false;
      }
      if (stopped) return;
      if (Date.now() - startedAt > 10 * 60_000) {
        setTimedOut(true);
        return;
      }
      timer = setTimeout(tick, nextDelay());
    };

    // Phones pause or slow a page while the user is inside their UPI app. Check immediately
    // when the user comes back, instead of waiting for the next timer.
    const wake = () => {
      if (stopped || inFlight || document.visibilityState !== 'visible') return;
      if (timer) clearTimeout(timer);
      void tick();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);

    timer = setTimeout(tick, 1500);
    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
    };
  }, [stage, info, token]);

  const handleProceedToPayment = async () => {
    if (!user || !token) {
      navigate('/login');
      return;
    }

    setLoading(true);
    setError(null);

    // TOAST: loading toast shown while the order is being created
    const loadingToast = notify.loading('Preparing secure payment...');

    try {
      // Create + start the order on the server (server looks up the price from the DB)
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ package_id: packageItem.id, ref_code: getReferral() || undefined }),
      });

      if (!orderRes.ok) {
        const errData = await orderRes.json().catch(() => ({})); // safe against non-JSON (cold start) bodies
        const orderErr: any = new Error(errData.detail || 'Failed to initialize payment order');
        // TOAST: apiBase.ts already showed a toast for these statuses
        if (GLOBAL_TOASTED_STATUSES.includes(orderRes.status)) orderErr.__toasted = true;
        throw orderErr;
      }

      const orderData = await orderRes.json();
      notify.dismiss(loadingToast);

      paidOnce.current = false;
      setInfo(toInfo(orderData.order_id, orderData.payment));
      setPayFailed(false);
      setTimedOut(false);
      setNow(Date.now());
      setStage('paying');
    } catch (err: any) {
      console.error('Payment flow error:', err);
      const msg = err.message || 'Payment processing failed. Please try again.';
      setError(msg);
      // TOAST: replace the loading toast with the error, unless apiBase.ts already toasted it
      if (err?.__toasted) {
        notify.dismiss(loadingToast);
      } else {
        notify.error(msg, loadingToast);
      }
    } finally {
      setLoading(false);
    }
  };

  // New QR for an expired / failed attempt of the SAME order
  const handleRestart = async () => {
    if (!info || !token) return;
    setRestarting(true);
    try {
      const r = await fetch(`/api/payments/restart/${encodeURIComponent(info.orderId)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(data.detail || 'Could not generate a new QR. Please try again.');
      }
      if (data.status === 'SUCCESS') {
        await handlePaid(info.orderId);
        return;
      }
      setInfo(toInfo(info.orderId, data.payment));
      setPayFailed(false);
      setTimedOut(false);
      setNow(Date.now());
    } catch (e: any) {
      notify.error(e.message || 'Could not generate a new QR.', 'pay-restart');
    } finally {
      setRestarting(false);
    }
  };

  const handleClose = () => {
    if (stage === 'paying') {
      // The payment may still complete after the window is closed; the server unlocks it anyway.
      notify.info('If you already paid, your access will unlock automatically within a minute.', 'pay-pending');
    }
    onClose();
  };

  const remainingMs = info?.expiresAt ? info.expiresAt * 1000 - now : null;
  const qrExpired = remainingMs !== null && remainingMs <= 0;
  const intentLinks = info
    ? Object.entries(info.intents).filter(([, v]) => isSafeLink(v))
    : [];
  const mainLink = info && isSafeLink(info.paymentLink) ? info.paymentLink : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[95vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2 text-slate-800 font-semibold text-base">
            <Lock className="w-4 h-4 text-indigo-600" />
            <span>
              {stage === 'success'
                ? 'Payment Successful'
                : stage === 'paying'
                ? 'Complete Your UPI Payment'
                : 'Secure UPI Checkout'}
            </span>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6">
          {stage === 'success' ? (
            /* Success State */
            <div className="text-center py-4 space-y-4">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  Access Unlocked Instantly!
                </h3>
                <p className="text-sm text-slate-600 mt-1 max-w-sm mx-auto">
                  Your payment of <strong className="text-slate-900">{formatPrice(packageItem.price)}</strong> has been verified. Access to{' '}
                  <strong className="text-indigo-600">{packageItem.name}</strong> is now active.
                </p>
              </div>

              {/* Receipt Summary Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-left text-xs space-y-1.5 text-slate-600">
                <div className="flex justify-between">
                  <span className="text-slate-400">Payment Reference:</span>
                  <span className="font-mono text-slate-800 font-medium">
                    {paidRef || 'verified'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Category Unlocked:</span>
                  <span className="font-semibold text-emerald-700">
                    {isAllAccess ? 'All Categories (IT, Non-IT, Banking)' : packageItem.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Access Duration:</span>
                  <span className="text-slate-800 font-medium">Unlimited Access</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                {isAllAccess ? (
                  <>
                    <button
                      onClick={() => {
                        onClose();
                        navigate('/jobs/it');
                      }}
                      className="flex-1 py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                    >
                      IT Jobs <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        onClose();
                        navigate('/jobs/banking');
                      }}
                      className="flex-1 py-2.5 px-3 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                    >
                      Banking Jobs <ArrowRight className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      onClose();
                      navigate(`/jobs/${packageItem.slug}`);
                    }}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    Browse Unlocked Jobs Now <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ) : stage === 'paying' && info ? (
            /* Waiting for the UPI payment */
            <div className="space-y-4 text-center">
              <div>
                <div className="text-xs text-slate-500">You are paying</div>
                <div className="text-3xl font-extrabold text-slate-900">
                  {formatPrice(packageItem.price)}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">for {packageItem.name}</div>
              </div>

              {/* Mobile: open a UPI app directly */}
              {IS_MOBILE && (mainLink || intentLinks.length > 0) && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Pay with your UPI app</div>
                  <div className="grid grid-cols-2 gap-2">
                    {intentLinks.map(([key, link]) => (
                      <a
                        key={key}
                        href={link}
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl transition-colors"
                      >
                        {appLabel(key)}
                      </a>
                    ))}
                  </div>
                  {mainLink && (
                    <a
                      href={mainLink}
                      rel="noopener noreferrer"
                      className="block w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl transition-colors"
                    >
                      Other UPI apps
                    </a>
                  )}
                </div>
              )}

              {/* Desktop: scan the QR with any UPI app */}
              {!IS_MOBILE && info.qrCode && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Scan this QR with any UPI app (Google Pay, PhonePe, Paytm, BHIM)
                  </div>
                  <img
                    src={qrSrc(info.qrCode)}
                    alt="UPI payment QR code"
                    className={`w-52 h-52 mx-auto rounded-xl border border-slate-200 p-2 bg-white ${
                      qrExpired || payFailed ? 'opacity-30' : ''
                    }`}
                  />
                </div>
              )}

              {/* Expiry / status line */}
              {qrExpired || payFailed ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-2">
                  <div>
                    {payFailed
                      ? 'This payment attempt did not go through. You can try again.'
                      : 'This QR code has expired. Generate a new one to continue.'}
                  </div>
                  <button
                    onClick={handleRestart}
                    disabled={restarting}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5"
                  >
                    {restarting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Please wait...
                      </>
                    ) : (
                      'Get a new QR / try again'
                    )}
                  </button>
                </div>
              ) : timedOut ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                  We are still waiting for confirmation. If you have paid, your access will unlock automatically,
                  or open <strong>My Access</strong> in a minute. If money was deducted and access does not
                  unlock, contact support@findmyjobs.in with reference{' '}
                  <span className="font-mono">{info.orderId}</span>.
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 text-xs text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>
                    Waiting for payment confirmation
                    {remainingMs !== null ? ` · valid for ${formatMmSs(remainingMs)}` : ''}
                  </span>
                </div>
              )}

              <div className="text-[11px] text-slate-500">
                Please keep this window open until the payment is confirmed. If you have already paid, your
                access unlocks automatically.
              </div>

              <button
                onClick={handleClose}
                className="text-xs text-slate-500 hover:text-slate-800 underline"
              >
                Close
              </button>
            </div>
          ) : (
            /* Order Checkout Details */
            <div className="space-y-5">
              {/* Package Banner */}
              <div className={`p-4 rounded-xl border ${
                isAllAccess
                  ? 'bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200'
                  : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex justify-between items-start">
                  <div>
                    {isAllAccess && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded-full mb-1 uppercase tracking-wider">
                        <Sparkles className="w-3 h-3" /> Best Value Bundle
                      </span>
                    )}
                    <h3 className="font-bold text-slate-900 text-lg">
                      {packageItem.name}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {packageItem.description}
                    </p>
                  </div>
                  <div className="text-right pl-3">
                    <div className="text-2xl font-extrabold text-slate-900">
                      {formatPrice(packageItem.price)}
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium">
                      One-time fee
                    </span>
                  </div>
                </div>
              </div>

              {/* Inclusions */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  What&apos;s Included:
                </div>
                <div className="space-y-1.5 text-xs text-slate-700">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Instant access to verified job listings in this category</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Direct links to original employer application pages</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>View full requirements, salary ranges, and eligibility criteria</span>
                  </div>
                  {isAllAccess && (
                    <div className="flex items-center gap-2 font-medium text-indigo-700">
                      <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>Unlocks all 3 categories (IT + Non-IT + Banking) forever</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-slate-500">
                    <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>No recurring monthly subscriptions or hidden charges</span>
                  </div>
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold">Payment Failed: </strong>
                    <span>{error}</span>
                  </div>
                </div>
              )}

              {/* Trust badges */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 px-3 py-2 rounded-lg border border-slate-100">
                <span className="flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-slate-500" /> 256-bit SSL Encrypted
                </span>
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> 100% Idempotent Access
                </span>
                <span>Powered by SMEPay (UPI)</span>
              </div>

              {/* Payment Button */}
              <div className="pt-1">
                <button
                  id="btn-trigger-smepay"
                  disabled={loading}
                  onClick={handleProceedToPayment}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Preparing Payment...
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" /> Pay {formatPrice(packageItem.price)} via UPI
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};