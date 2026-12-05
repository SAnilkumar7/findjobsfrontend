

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
// import { getReferral, clearReferral } from '../referral.ts'; // creator referral
import { getReferral, clearReferral, setReturnTo } from '../referral.ts'; // creator referral
import { notify } from './Notifications.tsx'; // TOAST
import {
  X,
  ShieldCheck,
  Lock,
  AlertCircle,
  Loader2,
  ChevronRight,
  ChevronUp,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';

// TOAST: statuses for which apiBase.ts already shows a global toast
const GLOBAL_TOASTED_STATUSES = [429, 502, 503, 504];

type Stage = 'details' | 'paying' | 'success' | 'failed';

interface PaymentInfo {
  orderId: string;
  qrCode: string | null;
  paymentLink: string | null;
  paymentUrl: string | null;
  intents: Record<string, string>;
  expiresAt: number | null; // unix seconds
}

const toInfo = (orderId: string, p: any): PaymentInfo => ({
  orderId,
  qrCode: p?.qr_code || null,
  paymentLink: p?.payment_link || null,
  paymentUrl: p?.payment_url || null,
  intents: p?.intents && typeof p.intents === 'object' ? p.intents : {},
  expiresAt: typeof p?.expires_at === 'number' ? p.expires_at : null,
});

// Our order references look exactly like this (set by the backend)
const REF_RE = /^FMJ-[A-Za-z0-9_-]{16}$/;
// A half-finished order is only resumed if it is this fresh
const SAVED_MAX_AGE_MS = 15 * 60_000;

// Never put a script-like link into an href
const isSafeLink = (u: unknown): u is string =>
  typeof u === 'string' && u.length > 0 && !/^\s*(javascript|data|vbscript):/i.test(u);

// Build a generic upi://pay link. Android shows ALL installed UPI apps for it.
// payment_link is an https page, so reuse the UPI params from any app intent.
const buildGenericUpiLink = (info: PaymentInfo): string | null => {
  const candidates = [info.paymentLink, info.paymentUrl, ...Object.values(info.intents)].filter(isSafeLink);

  // 1. A raw upi:// link is already what we want
  const direct = candidates.find((u) => /^upi:\/\//i.test(u));
  if (direct) return direct;

  // 2. Rebuild from an app intent (phonepe://pay?pa=..., tez://upi/pay?pa=..., paytmmp://pay?pa=...)
  for (const u of candidates) {
    if (/^https?:/i.test(u)) continue;
    if (/[?&]pa=/i.test(u)) return `upi://pay?${u.slice(u.indexOf('?') + 1)}`;
  }
  return null;
};

const qrSrc = (qr: string) => (qr.startsWith('data:') ? qr : `data:image/png;base64,${qr}`);

const formatMmSs = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

const IS_MOBILE =
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/* ------------------------------------------------------------------ */
/* UPI app helpers + logos                                             */
/* ------------------------------------------------------------------ */

type UpiId = 'phonepe' | 'gpay' | 'paytm' | 'bhim' | 'cred' | 'amazon' | 'upi';

interface UpiApp {
  id: UpiId;
  label: string;
}

const getUpiApp = (key: string): UpiApp => {
  const k = key.toLowerCase();
  if (k.includes('phonepe')) return { id: 'phonepe', label: 'PhonePe' };
  if (k.includes('gpay') || k.includes('googlepay') || k.includes('tez'))
    return { id: 'gpay', label: 'Google Pay' };
  if (k.includes('paytm')) return { id: 'paytm', label: 'Paytm' };
  if (k.includes('bhim')) return { id: 'bhim', label: 'BHIM' };
  if (k.includes('cred')) return { id: 'cred', label: 'CRED' };
  if (k.includes('amazon')) return { id: 'amazon', label: 'Amazon Pay' };
  return { id: 'upi', label: key.charAt(0).toUpperCase() + key.slice(1) };
};

const UpiAppIcon: React.FC<{ app: UpiApp; size?: number }> = ({ app, size = 40 }) => {
  // UPI app icons are drawn inline so no separate image files are required.
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    className: 'shrink-0 bg-white',
    style: { borderRadius: size * 0.24, boxShadow: '0 0 0 1px rgba(15,23,42,0.08)' } as React.CSSProperties,
    role: 'img' as const,
    'aria-label': app.label,
  };

  switch (app.id) {
    case 'phonepe':
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#5f259f" />
          <svg x="9" y="9" width="30" height="30" viewBox="0 0 24 24">
            <path fill="#fff" d="M10.206 9.941h2.949v4.692c-.402.201-.938.268-1.34.268-1.072 0-1.609-.536-1.609-1.743V9.941zm13.47 4.816c-1.523 6.449-7.985 10.442-14.433 8.919C2.794 22.154-1.199 15.691.324 9.243 1.847 2.794 8.309-1.199 14.757.324c6.449 1.523 10.442 7.985 8.919 14.433zm-6.231-5.888a.887.887 0 0 0-.871-.871h-1.609l-3.686-4.222c-.335-.402-.871-.536-1.407-.402l-1.274.401c-.201.067-.268.335-.134.469l4.021 3.82H6.386c-.201 0-.335.134-.335.335v.67c0 .469.402.871.871.871h.938v3.217c0 2.413 1.273 3.82 3.418 3.82.67 0 1.206-.067 1.877-.335v2.145c0 .603.469 1.072 1.072 1.072h.938a.432.432 0 0 0 .402-.402V9.874h1.542c.201 0 .335-.134.335-.335v-.67z" />
          </svg>
        </svg>
      );
    case 'gpay':
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#fff" />
          <g transform="translate(8 8) scale(0.667)">
            <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z" />
            <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z" />
            <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z" />
            <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z" />
          </g>
        </svg>
      );
    case 'paytm':
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#fff" />
          <svg x="5" y="5" width="38" height="38" viewBox="0 0 24 24">
            <path fill="#20336b" d="M15.85 8.167a.204.204 0 0 0-.04.004c-.68.19-.543 1.148-1.781 1.23h-.12a.23.23 0 0 0-.052.005h-.001a.24.24 0 0 0-.184.235v1.09c0 .134.106.241.237.241h.645v4.623c0 .132.104.238.233.238h1.058a.236.236 0 0 0 .233-.238v-4.623h.6c.13 0 .236-.107.236-.241v-1.09a.239.239 0 0 0-.236-.24h-.612V8.386a.218.218 0 0 0-.216-.22zm4.225 1.17c-.398 0-.762.15-1.042.395v-.124a.238.238 0 0 0-.234-.224h-1.07a.24.24 0 0 0-.236.242v5.92a.24.24 0 0 0 .236.242h1.07c.12 0 .217-.091.233-.209v-4.25a.393.393 0 0 1 .371-.408h.196a.41.41 0 0 1 .226.09.405.405 0 0 1 .145.319v4.074l.004.155a.24.24 0 0 0 .237.241h1.07a.239.239 0 0 0 .235-.23l-.001-4.246c0-.14.062-.266.174-.34a.419.419 0 0 1 .196-.068h.198c.23.02.37.2.37.408.005 1.396.004 2.8.004 4.224a.24.24 0 0 0 .237.241h1.07c.13 0 .236-.108.236-.241v-4.543c0-.31-.034-.442-.08-.577a1.601 1.601 0 0 0-1.51-1.09h-.015a1.58 1.58 0 0 0-1.152.5c-.291-.308-.7-.5-1.153-.5zM.232 9.4A.234.234 0 0 0 0 9.636v5.924c0 .132.096.238.216.241h1.09c.13 0 .237-.107.237-.24l.004-1.658H2.57c.857 0 1.453-.605 1.453-1.481v-1.538c0-.877-.596-1.484-1.453-1.484H.232zm9.032 0a.239.239 0 0 0-.237.241v2.47c0 .94.657 1.608 1.579 1.608h.675s.016 0 .037.004a.253.253 0 0 1 .222.253c0 .13-.096.235-.219.251l-.018.004-.303.006H9.739a.239.239 0 0 0-.236.24v1.09a.24.24 0 0 0 .236.242h1.75c.92 0 1.577-.669 1.577-1.608v-4.56a.239.239 0 0 0-.236-.24h-1.07a.239.239 0 0 0-.236.24c-.005.787 0 1.525 0 2.255a.253.253 0 0 1-.25.25h-.449a.253.253 0 0 1-.25-.255c.005-.754-.005-1.5-.005-2.25a.239.239 0 0 0-.236-.24zm-4.004.006a.232.232 0 0 0-.238.226v1.023c0 .132.113.24.252.24h1.413c.112.017.2.1.213.23v.14c-.013.124-.1.214-.207.224h-.7c-.93 0-1.594.63-1.594 1.515v1.269c0 .88.57 1.506 1.495 1.506h1.94c.348 0 .63-.27.63-.6v-4.136c0-1.004-.508-1.637-1.72-1.637zm-3.713 1.572h.678c.139 0 .25.115.25.256v.836a.253.253 0 0 1-.25.256h-.1c-.192.002-.386 0-.578 0zm4.67 1.977h.445c.139 0 .252.108.252.24v.932a.23.23 0 0 1-.014.076.25.25 0 0 1-.238.164h-.445a.247.247 0 0 1-.252-.24v-.933c0-.132.113-.239.252-.239Z" />
          </svg>
        </svg>
      );
    case 'bhim':
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#fff" />
          <path d="M8 12h32l-6 8H8z" fill="#f58220" />
          <path d="M8 36h32l-6-8H8z" fill="#138808" />
          <text x="24" y="28" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1b3a6b" fontFamily="Arial, sans-serif">
            BHIM
          </text>
        </svg>
      );
    case 'cred':
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#0d0d0d" />
          <text x="24" y="29" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" letterSpacing="1.5" fontFamily="Arial, sans-serif">
            CRED
          </text>
        </svg>
      );
    case 'amazon':
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#fff" />
          <svg x="4" y="4" width="40" height="40" viewBox="0 0 24 24">
            <path fill="#232f3e" d="M14.3781 4.9945c-.3732-.3227-.953-.4843-1.7401-.4843-.3895 0-.779.0355-1.1684.1054-.3901.0706-.7172.1636-.9824.2797-.0993.0418-.166.0849-.1991.1304-.0331.0456-.05.1267-.05.2422v.3352c0 .1491.0537.224.1617.224a.337.337 0 0 0 .1061-.0187c.0374-.0125.0687-.0225.093-.0312.6385-.1904 1.247-.2859 1.8275-.2859.4968 0 .8451.0912 1.0442.274.1991.1823.2984.4969.2984.9444v.8201c-.5799-.141-1.1023-.211-1.5667-.211-.729 0-1.3088.1804-1.74.5406-.4308.3601-.6467.8432-.6467 1.448 0 .5642.1741 1.013.5224 1.3488.3477.3358.8201.503 1.4168.503.3564 0 .7147-.0705 1.0754-.2109.3608-.1404.6897-.3402.988-.5967l.0625.41c.025.1574.116.236.274.236h.5343c.1654 0 .249-.083.249-.2484V6.4987c-.0006-.6797-.1872-1.1809-.5599-1.5042zm-.6091 4.6c-.2734.2072-.5593.3645-.8576.4725-.2984.108-.5842.1617-.8576.1617-.3233 0-.5717-.085-.7459-.2547-.1741-.1698-.2609-.412-.2609-.7271 0-.721.4682-1.0817 1.4044-1.0817.2153 0 .4369.015.6647.0437.2278.0293.4456.0687.6529.118zM8.7726 6.402c-.1204-.402-.292-.744-.5161-1.0255-.2235-.2815-.4969-.4975-.8202-.6466-.3227-.1492-.6834-.2235-1.0816-.2235-.3727 0-.7378.07-1.0936.211-.3563.141-.6921.3483-1.0073.6216l-.0618-.3982c-.025-.1654-.1205-.2484-.2865-.2484h-.5468c-.1654 0-.2484.083-.2484.2484v8.3662c0 .166.083.2484.2484.2484h.7334c.166 0 .2484-.083.2484-.2484v-2.9086c.5387.4887 1.181.7334 1.9268.7334.4057 0 .7746-.0811 1.106-.2422.3314-.1616.6129-.3876.845-.6778.2323-.2896.4126-.6416.5406-1.0567.1286-.4144.1929-.8788.1929-1.3925.0012-.505-.0593-.9587-.1792-1.3606zM5.982 10.1369c-.5642 0-1.111-.1985-1.6409-.5967V6.0724c.5218-.3813 1.0773-.5717 1.666-.5717 1.1271 0 1.6907.7752 1.6907 2.3243-.0006 1.5417-.5723 2.3119-1.7158 2.3119zm13.0005 1.963l2.735-6.9612c.0575-.141.0868-.2403.0868-.2984 0-.0992-.058-.1491-.1741-.1491h-.696c-.1329 0-.2234.0212-.274.0624-.0499.0418-.0992.133-.1491.274l-1.6784 4.8228-1.7401-4.8228c-.05-.141-.0993-.2322-.1492-.274-.05-.0412-.141-.0624-.274-.0624h-.7459c-.116 0-.1741.0499-.1741.1491 0 .058.0287.1573.0868.2984l2.3992 5.917-.236.6341c-.141.3982-.2983.6716-.4724.8208-.1741.1491-.4188.2234-.7334.2234-.141 0-.2528-.0087-.3352-.025-.083-.0162-.1454-.025-.1866-.025-.1242 0-.1866.0787-.1866.236v.3233c0 .1161.0206.201.0624.2547.0412.0536.1074.0936.1991.118.2066.0574.4432.0873.7084.0873.4725 0 .8557-.1242 1.1497-.3732.2952-.2478.5543-.6585.7777-1.2302m2.7113 4.4233c-2.6276 1.9393-6.4369 2.9704-9.7174 2.9704-4.5975 0-8.7375-1.6996-11.8701-4.5283-.246-.2221-.0269-.5255.269-.3532 3.3798 1.9667 7.5597 3.1513 11.877 3.1513 2.9123 0 6.1136-.6042 9.0596-1.8537.4437-.1891.8163.2921.382.6135m1.0928-1.2483c.3364.4307-.3738 2.204-.691 2.996-.096.2396.11.3364.3271.1548 1.4094-1.179 1.7739-3.65 1.4855-4.0071-.2865-.3539-2.7506-.6585-4.2548.3976-.2316.1623-.1916.387.0649.3557.847-.101 2.7325-.3276 3.0683.103Z" />
          </svg>
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#fff" />
          <text x="22" y="29" textAnchor="middle" fontSize="14" fontWeight="800" fill="#3d3d3d" fontStyle="italic" fontFamily="Arial, sans-serif">
            UPI
          </text>
          <path d="M33 16l6 8-6 8z" fill="#f58220" />
          <path d="M37 16l6 8-6 8z" fill="#138808" opacity="0.9" />
        </svg>
      );
  }
};

/* ------------------------------------------------------------------ */

const NAVY = '#072654';
const BLUE = '#3395ff';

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

  // The saved order is stored PER USER and per package. (Before, the key had no user in it, so a
  // second account in the same browser tab picked up the first account's order and got stuck.)
  const userKey = String((user as any)?.id ?? user?.email ?? 'anon');
  const paymentStorageKey = `pending-upi-payment:${userKey}:${packageItem.slug}`;

  const clearSavedPayment = () => {
    try {
      sessionStorage.removeItem(paymentStorageKey);
    } catch {
      // Storage may be unavailable; nothing else to do.
    }
  };
  const savePayment = (i: PaymentInfo) => {
    try {
      sessionStorage.setItem(paymentStorageKey, JSON.stringify({ ...i, savedAt: Date.now() }));
    } catch {
      // Payment can continue in this page even when storage is unavailable.
    }
  };

  // Resume an unfinished order ONLY if it is fresh, not expired and really ours.
  const [savedPayment] = useState<PaymentInfo | null>(() => {
    try {
      const raw = sessionStorage.getItem(paymentStorageKey);
      if (!raw) return null;
      const p = JSON.parse(raw);
      const fresh =
        typeof p?.savedAt === 'number' &&
        Date.now() - p.savedAt < SAVED_MAX_AGE_MS &&
        !(typeof p?.expiresAt === 'number' && p.expiresAt * 1000 <= Date.now());
      if (typeof p?.orderId === 'string' && REF_RE.test(p.orderId) && fresh) {
        return toInfo(p.orderId, {
          qr_code: p.qrCode,
          payment_link: p.paymentLink,
          payment_url: p.paymentUrl,
          intents: p.intents,
          expires_at: p.expiresAt,
        });
      }
      sessionStorage.removeItem(paymentStorageKey); // stale or invalid: forget it
    } catch {
      // Storage may be unavailable or contain an old value.
    }
    return null;
  });

  const [stage, setStage] = useState<Stage>(savedPayment ? 'paying' : 'details');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<PaymentInfo | null>(savedPayment);
  // "Checking payment" screen: only shown after the user comes BACK from a UPI app in this very
  // session. It is never restored from storage, so it can never appear before anyone has paid.
  const [showVerification, setShowVerification] = useState(false);
  const [showQr, setShowQr] = useState(false); // phones: reveal the QR to pay from another device
  const [timedOut, setTimedOut] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [paidRef, setPaidRef] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [selectedApp, setSelectedApp] = useState<UpiId | null>(null);

  const paidOnce = useRef(false);
  const upiOpenedRef = useRef(false);
  const isAllAccess = packageItem.slug === 'all';

  // Called when the SERVER has confirmed the payment
  const handlePaid = async (orderId: string) => {
    if (paidOnce.current) return;
    paidOnce.current = true;
    clearSavedPayment();
    try {
      clearReferral();
      await refreshAccess();
    } catch {
      /* access refresh failure must not hide a successful payment */
    }
    setPaidRef(orderId);
    setStage('success');
    onSuccess(packageItem.slug);
    notify.success('Payment successful. Access unlocked 🎉', 'pay-success');
  };
  const handlePaidRef = useRef(handlePaid);
  handlePaidRef.current = handlePaid;

  const handleFailed = () => {
    clearSavedPayment();
    setShowVerification(false);
    upiOpenedRef.current = false;
    setStage('failed');
    notify.error('Payment failed. Any amount deducted will be refunded by your bank.', 'pay-failed');
  };
  const handleFailedRef = useRef(handleFailed);
  handleFailedRef.current = handleFailed;

  // Razorpay-style: after success, auto-continue in a few seconds
  const REDIRECT_SECONDS = 5;
  const [redirectIn, setRedirectIn] = useState(REDIRECT_SECONDS);
  const goNext = () => {
    onClose();
    navigate(isAllAccess ? '/jobs/it' : `/jobs/${packageItem.slug}`);
  };
  const goNextRef = useRef(goNext);
  goNextRef.current = goNext;

  useEffect(() => {
    if (stage !== 'success') return;
    setRedirectIn(REDIRECT_SECONDS);
    const t = setInterval(() => setRedirectIn((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [stage]);

  useEffect(() => {
    if (stage === 'success' && redirectIn <= 0) goNextRef.current();
  }, [stage, redirectIn]);

  // 1-second clock for the QR countdown
  useEffect(() => {
    if (stage !== 'paying') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stage]);

  // When the user returns from a UPI app, show the "checking payment" view.
  useEffect(() => {
    if (stage !== 'paying' || !IS_MOBILE) return;
    const showIfReturning = () => {
      if (document.visibilityState !== 'visible') return;
      if (upiOpenedRef.current) setShowVerification(true);
    };
    document.addEventListener('visibilitychange', showIfReturning);
    window.addEventListener('focus', showIfReturning);
    return () => {
      document.removeEventListener('visibilitychange', showIfReturning);
      window.removeEventListener('focus', showIfReturning);
    };
  }, [stage]);

  const markUpiAppOpened = () => {
    upiOpenedRef.current = true;
  };

  const showUpiOptionsAgain = () => {
    upiOpenedRef.current = false;
    setShowVerification(false);
  };

  // Poll OUR backend; the backend verifies the payment with SMEPay. The browser never decides success.
  // Fast at the start (most people pay within a minute), slower later to spare the server.
  // The server asks SMEPay at most once per 2 seconds per order, so polling faster is pointless.
  //
  // Phones freeze or cut network requests while the user is inside their UPI app. A request with no
  // timeout can then hang for minutes and block every later check. So every request gets an 8s limit,
  // and coming back to the page cancels a stuck request and checks again at once.
  useEffect(() => {
    if (stage !== 'paying' || !info || !token) return;
    let stopped = false;
    let inFlight = false;
    let reqController: AbortController | null = null;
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
      const rc = new AbortController();
      reqController = rc;
      const killer = setTimeout(() => rc.abort(), 8000);
      try {
        const r = await fetch(`/api/payments/status/${encodeURIComponent(info.orderId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: rc.signal,
        });
        if (r.ok) {
          const data = await r.json();
          if (stopped) return;
          if (data.status === 'SUCCESS') {
            await handlePaidRef.current(info.orderId);
            return;
          }
          if (data.status === 'FAILED') {
            handleFailedRef.current();
            return;
          }
        }
      } catch {
        /* network blip, timeout or cancelled request: just check again below */
      } finally {
        clearTimeout(killer);
        if (reqController === rc) reqController = null;
        inFlight = false;
      }
      if (stopped) return;
      if (Date.now() - startedAt > 10 * 60_000) setTimedOut(true);
      timer = setTimeout(tick, nextDelay());
    };

    // Coming back from a UPI app (or regaining network): check immediately.
    const wake = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      if (inFlight) {
        // The request started before the page was frozen may never finish: cancel it and re-check.
        reqController?.abort();
        setTimeout(() => {
          if (!stopped && !inFlight) void tick();
        }, 50);
        return;
      }
      if (timer) clearTimeout(timer);
      void tick();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    window.addEventListener('pageshow', wake);

    timer = setTimeout(tick, 1500);
    return () => {
      stopped = true;
      reqController?.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('pageshow', wake);
    };
  }, [stage, info, token]);

  const handleProceedToPayment = async (appId?: UpiId) => {
    // if (!user || !token) {
    //   navigate('/login');
    //   return;
    // }

    if (!user || !token) {
    setReturnTo(window.location.pathname); // brings them back to this job after sign-up
    onClose();
    navigate('/register');
    return;
  }

    setSelectedApp(appId ?? null);
    setLoading(true);
    setError(null);
    const loadingToast = notify.loading('Preparing secure payment...');

    try {
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ package_id: packageItem.id, ref_code: getReferral() || undefined }),
      });

      if (!orderRes.ok) {
        const errData = await orderRes.json().catch(() => ({}));
        const orderErr: any = new Error(errData.detail || 'Failed to initialize payment order');
        if (GLOBAL_TOASTED_STATUSES.includes(orderRes.status)) orderErr.__toasted = true;
        throw orderErr;
      }

      const orderData = await orderRes.json();
      notify.dismiss(loadingToast);

      paidOnce.current = false;
      upiOpenedRef.current = false;
      const newInfo = toInfo(orderData.order_id, orderData.payment);
      setInfo(newInfo);
      savePayment(newInfo);
      setShowVerification(false);
      setShowQr(false);
      setTimedOut(false);
      setNow(Date.now());
      setStage('paying');

      // On phones: open the picked app, or the system UPI chooser for "Apps & UPI ID"
      if (IS_MOBILE) {
        const generic = buildGenericUpiLink(newInfo);
        let target: string | null = null;

        if (appId && appId !== 'upi') {
          const hit = Object.entries(newInfo.intents).find(
            ([k, v]) => getUpiApp(k).id === appId && isSafeLink(v),
          );
          target = hit ? hit[1] : generic; // app not available -> show all UPI apps
        } else if (appId === 'upi') {
          target = generic; // "Apps & UPI ID" -> phone's UPI app list
        }

        if (target) {
          markUpiAppOpened();
          window.location.href = target;
        }
      }
    } catch (err: any) {
      console.error('Payment flow error:', err);
      const msg = err.message || 'Payment processing failed. Please try again.';
      setError(msg);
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
    showUpiOptionsAgain();
    try {
      const r = await fetch(`/api/payments/restart/${encodeURIComponent(info.orderId)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(data.detail || 'Could not start a new attempt. Please try again.');
      }
      if (data.status === 'SUCCESS') {
        await handlePaid(info.orderId);
        return;
      }
      const restartedInfo = toInfo(info.orderId, data.payment);
      setInfo(restartedInfo);
      savePayment(restartedInfo);
      setTimedOut(false);
      setNow(Date.now());
      setStage('paying');
    } catch (e: any) {
      notify.error(e.message || 'Could not start a new attempt.', 'pay-restart');
    } finally {
      setRestarting(false);
    }
  };

  // Closing mid-payment asks first, like a real checkout
  const requestClose = () => {
    if (stage === 'paying') {
      setConfirmCancel(true);
      return;
    }
    onClose();
  };

  const confirmExit = () => {
    clearSavedPayment(); // a deliberate cancel starts fresh next time
    notify.info('If you already paid, your access will unlock automatically within a minute.', 'pay-pending');
    onClose();
  };

  const remainingMs = info?.expiresAt ? info.expiresAt * 1000 - now : null;
  const qrExpired = remainingMs !== null && remainingMs <= 0;
  const intentLinks = info ? Object.entries(info.intents).filter(([, v]) => isSafeLink(v)) : [];
  const mainLink = info && isSafeLink(info.paymentLink) ? info.paymentLink : null;
  const genericLink = info ? buildGenericUpiLink(info) : null;
  const pageLink =
    info && isSafeLink(info.paymentUrl) && /^https?:/i.test(info.paymentUrl)
      ? info.paymentUrl
      : mainLink && /^https?:/i.test(mainLink)
        ? mainLink
        : null;
  const popularApps: UpiApp[] = ['gpay', 'phonepe', 'paytm', 'bhim'].map(getUpiApp);
  const quickApps: UpiApp[] = ['gpay', 'phonepe', 'paytm'].map(getUpiApp);
  const gridApps: UpiApp[] = [...['phonepe', 'gpay', 'paytm', 'bhim', 'cred'].map(getUpiApp), { id: 'upi', label: 'Apps & UPI ID' }];

  const title =
    stage === 'success'
      ? 'Payment successful'
      : stage === 'failed'
        ? 'Payment failed'
        : stage === 'paying'
          ? showVerification
            ? 'Checking payment'
            : 'UPI'
          : 'Payment options';

  const primaryBtn =
    'w-full py-3.5 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60';

  // QR panel is shown on desktop always, and on phones only when the user asks for it
  const qrVisible = !showVerification && (!IS_MOBILE || showQr);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-3xl bg-white rounded-xl shadow-2xl overflow-hidden max-h-[96vh] flex flex-col md:flex-row">
        {/* ============ LEFT: merchant + order summary ============ */}
        <aside
          className="md:w-[36%] shrink-0 text-white p-5 md:p-7 flex md:flex-col justify-between gap-4"
          style={{ background: NAVY }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-white text-sm font-extrabold flex items-center justify-center" style={{ color: NAVY }}>
                FJ
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm leading-tight truncate">FindMyJobs India</div>
                <div className="text-[11px] text-blue-200 flex items-center gap-1 mt-0.5">
                  <ShieldCheck className="w-3 h-3" /> Trusted Business
                </div>
              </div>
            </div>

            <div className="hidden md:block mt-8 rounded-lg bg-white/10 p-4">
              <div className="text-xs text-blue-200">Price summary</div>
              <div className="text-sm font-medium mt-2">{packageItem.name}</div>
              <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between">
                <span className="text-xs text-blue-200">Total</span>
                <span className="text-lg font-bold">{formatPrice(packageItem.price)}</span>
              </div>
            </div>
          </div>

          <div className="md:hidden text-right shrink-0">
            <div className="text-[11px] text-blue-200">Amount payable</div>
            <div className="text-2xl font-bold">{formatPrice(packageItem.price)}</div>
          </div>

          <div className="hidden md:block text-[11px] text-blue-200/80">
            {info && <div className="font-mono break-all mb-2">Order: {info.orderId}</div>}
            <div className="flex items-center gap-1.5">
              <Lock className="w-3 h-3" /> Secured by SMEPay
            </div>
          </div>
        </aside>

        {/* ============ RIGHT: payment area ============ */}
        <section className="relative flex-1 min-w-0 flex flex-col overflow-y-auto bg-white">
          {/* Top bar */}
          <div className="flex items-center gap-2 px-5 md:px-6 py-3.5 border-b border-slate-200">
            {stage === 'details' || stage === 'success' || stage === 'failed' ? null : (
              <button
                onClick={showVerification ? showUpiOptionsAgain : requestClose}
                aria-label="Back"
                className="p-1 -ml-1 text-slate-500 hover:text-slate-800 rounded-md"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="flex-1 text-[15px] font-semibold text-slate-900">{title}</div>
            <button
              onClick={requestClose}
              aria-label="Close"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 p-5 md:p-6">
            {/* ---------------- SUCCESS (Razorpay style) ---------------- */}
            {stage === 'success' && (
              <div className="text-center py-4">
                <style>{`
                  @keyframes rzp-pop { 0%{transform:scale(.6);opacity:0} 60%{transform:scale(1.08);opacity:1} 100%{transform:scale(1)} }
                  @keyframes rzp-draw { to { stroke-dashoffset: 0 } }
                  @keyframes rzp-ring { 0%{transform:scale(.8);opacity:.5} 100%{transform:scale(1.7);opacity:0} }
                  @keyframes rzp-bar { from { width: 100% } to { width: 0% } }
                  @keyframes rzp-fade { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:none} }
                  @media (prefers-reduced-motion: reduce) {
                    .rzp-anim, .rzp-anim * { animation-duration: 0.01ms !important; animation-delay: 0s !important; }
                  }
                `}</style>

                <div className="relative w-24 h-24 mx-auto rzp-anim">
                  <span
                    className="absolute inset-0 rounded-full bg-emerald-400"
                    style={{ animation: 'rzp-ring 1.2s ease-out 0.35s 1 both' }}
                  />
                  <div
                    className="relative w-24 h-24 rounded-full bg-emerald-500 flex items-center justify-center"
                    style={{ animation: 'rzp-pop 0.5s cubic-bezier(.2,.8,.3,1) both' }}
                  >
                    <svg width="52" height="52" viewBox="0 0 52 52" fill="none">
                      <path
                        d="M14 27 L23 36 L39 17"
                        stroke="#fff"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pathLength={1}
                        strokeDasharray={1}
                        strokeDashoffset={1}
                        style={{ animation: 'rzp-draw 0.45s ease-out 0.35s forwards' }}
                      />
                    </svg>
                  </div>
                </div>

                <div className="mt-5 rzp-anim" style={{ animation: 'rzp-fade 0.4s ease-out 0.55s both' }}>
                  <h3 className="text-xl font-bold text-slate-900">Payment Successful</h3>
                  <div className="text-3xl font-bold text-slate-900 mt-2">{formatPrice(packageItem.price)}</div>
                  <p className="text-sm text-slate-500 mt-1">
                    paid to <span className="font-medium text-slate-700">FindMyJobs India</span>
                  </p>
                </div>

                <div
                  className="mt-6 rounded-lg border border-slate-200 divide-y divide-slate-100 text-left text-xs rzp-anim"
                  style={{ animation: 'rzp-fade 0.4s ease-out 0.7s both' }}
                >
                  <div className="flex justify-between gap-3 px-4 py-2.5">
                    <span className="text-slate-500">Payment ID</span>
                    <span className="font-mono text-slate-800 break-all text-right">{paidRef || 'verified'}</span>
                  </div>
                  <div className="flex justify-between gap-3 px-4 py-2.5">
                    <span className="text-slate-500">Plan</span>
                    <span className="font-semibold text-slate-900 text-right">{packageItem.name}</span>
                  </div>
                  <div className="flex justify-between gap-3 px-4 py-2.5">
                    <span className="text-slate-500">Unlocked</span>
                    <span className="font-semibold text-emerald-700 text-right">
                      {isAllAccess ? 'All Categories (IT, Non-IT, Banking)' : packageItem.name}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 px-4 py-2.5">
                    <span className="text-slate-500">Paid on</span>
                    <span className="text-slate-800 text-right">
                      {new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>
                </div>

                <div className="mt-6">
                  <div className="text-xs text-slate-500 mb-2">
                    Redirecting in {Math.max(0, redirectIn)}s…
                  </div>
                  <div className="h-1 rounded-full bg-slate-100 overflow-hidden mb-4">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ animation: `rzp-bar ${REDIRECT_SECONDS}s linear forwards` }}
                    />
                  </div>
                  <button onClick={goNext} className={primaryBtn} style={{ background: BLUE }}>
                    Continue
                  </button>
                </div>
              </div>
            )}

            {/* ---------------- FAILED ---------------- */}
            {stage === 'failed' && (
              <div className="text-center space-y-5 py-2">
                <div className="w-16 h-16 rounded-full bg-rose-500 text-white flex items-center justify-center mx-auto">
                  <X className="w-9 h-9" strokeWidth={3} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Payment failed</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    We could not complete your payment of{' '}
                    <strong className="text-slate-900">{formatPrice(packageItem.price)}</strong>. If any amount was
                    deducted, your bank will refund it automatically.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    onClick={handleRestart}
                    disabled={restarting}
                    className={primaryBtn}
                    style={{ background: BLUE }}
                  >
                    {restarting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    Retry payment
                  </button>
                  <button
                    onClick={onClose}
                    className="w-full py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 rounded-lg border border-slate-200"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}

            {/* ---------------- PAYING ---------------- */}
            {stage === 'paying' && info && (
              <div className="space-y-4">
                {/* Shown only after coming back from a UPI app. Never claims a payment was made. */}
                {showVerification && (
                  <div className="min-h-[46vh] flex flex-col items-center justify-center text-center px-4 py-8">
                    <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center">
                      <Loader2 className="w-8 h-8 animate-spin" style={{ color: BLUE }} />
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mt-5">Checking your payment</h3>
                    <p className="text-sm text-slate-600 mt-2 max-w-sm">
                      If you completed the payment in your UPI app, it will be confirmed here in a few
                      seconds. Keep this page open.
                    </p>
                    {timedOut && (
                      <p className="text-xs text-slate-500 mt-3 max-w-sm">
                        We’re still waiting for the bank’s confirmation. If money was deducted, contact support@findmyjobs.in
                        with order reference <span className="font-mono">{info.orderId}</span>.
                      </p>
                    )}
                  </div>
                )}

                {/* Mobile: UPI apps */}
                {!showVerification && IS_MOBILE && (genericLink || mainLink || intentLinks.length > 0) && !qrExpired && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-2">Pay using a UPI app</div>
                    <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      {intentLinks.map(([key, link]) => {
                        const app = getUpiApp(key);
                        return (
                          <a
                            key={key}
                            href={link}
                            onClick={markUpiAppOpened}
                            rel="noopener noreferrer"
                            className="flex items-center gap-3 px-3.5 py-3 bg-white active:bg-slate-100"
                          >
                            <UpiAppIcon app={app} size={38} />
                            <span className="flex-1 text-sm font-medium text-slate-800">{app.label}</span>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </a>
                        );
                      })}
                      {(genericLink || mainLink) && (
                        <a
                          href={(genericLink || mainLink) as string}
                          onClick={markUpiAppOpened}
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 px-3.5 py-3 bg-white active:bg-slate-100"
                        >
                          <UpiAppIcon app={{ id: 'upi', label: 'UPI' }} size={38} />
                          <span className="flex-1">
                            <span className="block text-sm font-medium text-slate-800">Other UPI apps</span>
                            <span className="block text-[11px] text-slate-500">Choose from apps on your phone</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Phones: optional QR, to pay from another phone */}
                {!showVerification && IS_MOBILE && !qrExpired && (
                  <button
                    type="button"
                    onClick={() => setShowQr((v) => !v)}
                    className="w-full py-2.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    {showQr ? 'Hide QR code' : 'Show QR code (pay from another phone)'}
                  </button>
                )}

                {/* QR (desktop always; phones on request) */}
                {qrVisible && (
                  <div className="text-center">
                    {info.qrCode ? (
                      <>
                        <p className="text-sm text-slate-700 mb-3">Scan the QR code using any UPI app</p>

                        <div className="relative inline-block p-3 rounded-lg border border-slate-200 bg-white">
                          <img
                            src={qrSrc(info.qrCode)}
                            alt="UPI payment QR code"
                            className={`w-48 h-48 block ${qrExpired ? 'opacity-20 blur-[1px]' : ''}`}
                          />
                          {qrExpired && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <button
                                onClick={handleRestart}
                                disabled={restarting}
                                className="px-4 py-2 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
                                style={{ background: BLUE }}
                              >
                                {restarting ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3.5 h-3.5" />
                                )}
                                Refresh QR
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-center gap-3 mt-4">
                          {popularApps.map((app) => (
                            <UpiAppIcon key={app.id} app={app} size={30} />
                          ))}
                        </div>
                      </>
                    ) : (
                      /* No QR came back from the server: never leave the user with a blank screen */
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-3">
                        <p>The QR code could not be loaded for this order.</p>
                        <div className="flex flex-col sm:flex-row gap-2 justify-center">
                          <button
                            onClick={handleRestart}
                            disabled={restarting}
                            className="px-4 py-2.5 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                            style={{ background: BLUE }}
                          >
                            {restarting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                            Get QR again
                          </button>
                          {pageLink && (
                            <a
                              href={pageLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2.5 text-sm font-semibold text-slate-700 border border-slate-200 rounded-lg bg-white hover:bg-slate-50"
                            >
                              Open payment page
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Expired on mobile (QR hidden) */}
                {!showVerification && qrExpired && IS_MOBILE && !showQr && (
                  <button
                    onClick={handleRestart}
                    disabled={restarting}
                    className={primaryBtn}
                    style={{ background: BLUE }}
                  >
                    {restarting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    Try again
                  </button>
                )}

                {/* Status */}
                {!showVerification && (qrExpired ? (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>This payment session has expired. Refresh to continue.</span>
                  </div>
                ) : timedOut ? (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    We are still waiting for confirmation. If you have paid, access unlocks automatically. If money
                    was deducted and access does not unlock, contact support@findmyjobs.in with reference{' '}
                    <span className="font-mono">{info.orderId}</span>.
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" style={{ color: BLUE }} />
                      Waiting for payment…
                    </span>
                    {remainingMs !== null && (
                      <span className="font-mono font-semibold text-slate-900">{formatMmSs(remainingMs)}</span>
                    )}
                  </div>
                ))}

                {!showVerification && <p className="text-[11px] text-slate-500 text-center">
                  Don't press back or refresh. We'll confirm here once your payment is received.
                </p>}
              </div>
            )}

            {/* ---------------- DETAILS ---------------- */}
            {stage === 'details' && (
              <div className="space-y-5">
                {error && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-800">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold">Could not start payment: </strong>
                      <span>{error}</span>
                    </div>
                  </div>
                )}

                {/* Quick pick */}
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {quickApps.map((app) => (
                    <button
                      key={app.id}
                      disabled={loading}
                      onClick={() => handleProceedToPayment(app.id)}
                      className="w-full flex items-center gap-3 px-4 py-3.5 text-left bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60"
                    >
                      <UpiAppIcon app={app} size={26} />
                      <span className="flex-1 text-sm font-medium text-slate-800">UPI - {app.label}</span>
                      {loading && selectedApp === app.id ? (
                        <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                  ))}
                </div>

                {/* All payment options */}
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">All Payment Options</div>
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                    <div className="flex items-center gap-2.5 px-4 py-3.5">
                      <UpiAppIcon app={{ id: 'upi', label: 'UPI' }} size={24} />
                      <span className="text-sm font-semibold text-slate-900">UPI</span>
                      <span className="flex-1 flex items-center gap-1">
                        {popularApps.map((app) => (
                          <UpiAppIcon key={app.id} app={app} size={16} />
                        ))}
                      </span>
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 p-3 bg-slate-50 border-t border-slate-100">
                      {gridApps.map((app) => (
                        <button
                          key={app.id}
                          disabled={loading}
                          onClick={() => handleProceedToPayment(app.id)}
                          className="flex items-center gap-2.5 px-3 py-3 rounded-lg bg-white border border-slate-200 shadow-sm text-left hover:border-slate-300 active:bg-slate-50 disabled:opacity-60"
                        >
                          {loading && selectedApp === app.id ? (
                            <Loader2 className="w-6 h-6 animate-spin text-slate-500 shrink-0" />
                          ) : app.id === 'upi' ? (
                            <span className="w-6 h-6 shrink-0 flex items-center justify-center text-slate-500 text-base leading-none tracking-tighter">
                              •••
                            </span>
                          ) : (
                            <UpiAppIcon app={app} size={24} />
                          )}
                          <span className="text-[13px] font-medium text-slate-800 truncate">
                            {app.id === 'upi' ? 'Apps & UPI ID' : app.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 md:px-6 py-3 border-t border-slate-100 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <Lock className="w-3 h-3" />
            <span>
              Secured by <strong className="font-semibold text-slate-700">SMEPay</strong>
            </span>
          </div>

          {/* ---------------- Cancel confirmation ---------------- */}
          {confirmCancel && (
            <div className="absolute inset-0 z-10 bg-slate-900/50 flex items-center justify-center p-5">
              <div className="w-full max-w-xs bg-white rounded-xl p-5 shadow-xl">
                <h4 className="text-base font-semibold text-slate-900">Cancel payment?</h4>
                <p className="text-sm text-slate-600 mt-1.5">
                  If you have already paid, your access will still unlock automatically.
                </p>
                <div className="mt-5 flex gap-2.5">
                  <button
                    onClick={() => setConfirmCancel(false)}
                    className="flex-1 py-2.5 text-sm font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    No
                  </button>
                  <button
                    onClick={confirmExit}
                    className="flex-1 py-2.5 text-sm font-semibold text-white rounded-lg"
                    style={{ background: NAVY }}
                  >
                    Yes, cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};