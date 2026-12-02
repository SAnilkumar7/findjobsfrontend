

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
  ChevronRight,
  Clock,
  RefreshCw,
  Smartphone,
  ScanLine,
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

const formatMmSs = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const IS_MOBILE =
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/* ------------------------------------------------------------------ */
/* UPI app helpers + inline SVG logos (no image files needed)          */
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
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    className: 'rounded-xl border border-slate-200 shrink-0 bg-white',
    role: 'img' as const,
    'aria-label': app.label,
  };

  switch (app.id) {
    case 'phonepe':
      return (
        <svg {...common}>
          <rect width="48" height="48" fill="#5f259f" />
          <circle cx="24" cy="24" r="14" fill="#fff" />
          <path
            d="M19 16h8.5c3 0 5 1.7 5 4.3 0 2.7-2 4.4-5 4.4H23v6h-4V16zm4 3.2v2.3h3.8c.9 0 1.5-.5 1.5-1.2s-.6-1.1-1.5-1.1H23z"
            fill="#5f259f"
          />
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
          <text x="24" y="29" textAnchor="middle" fontSize="13" fontWeight="800" fontFamily="Arial, sans-serif">
            <tspan fill="#002970">pay</tspan>
            <tspan fill="#00baf2">tm</tspan>
          </text>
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
          <rect width="48" height="48" fill="#232f3e" />
          <text x="24" y="26" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff" fontFamily="Arial, sans-serif">
            pay
          </text>
          <path d="M12 31c7 4 17 4 24 0" stroke="#ff9900" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M33 29l4 1-1 4" stroke="#ff9900" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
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

  // 1-second clock for the countdown (only while waiting for payment)
  useEffect(() => {
    if (stage !== 'paying') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stage]);

  // Poll OUR backend; the backend verifies with SMEPay. The browser never decides success.
  useEffect(() => {
    if (stage !== 'paying' || !info || !token) return;
    let stopped = false;
    const controller = new AbortController();
    const startedAt = Date.now();
    let delay = 3000;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      if (stopped) return;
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
      }
      if (stopped) return;
      if (Date.now() - startedAt > 10 * 60_000) {
        setTimedOut(true);
        return;
      }
      delay = Math.min(delay + 500, 5000);
      timer = setTimeout(tick, delay);
    };

    timer = setTimeout(tick, 2500);
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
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
  const needsRetry = qrExpired || payFailed;

  const popularApps: UpiApp[] = ['gpay', 'phonepe', 'paytm', 'bhim'].map(getUpiApp);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[96vh] flex flex-col md:flex-row">
        {/* ============ LEFT: merchant + order summary ============ */}
        <aside className="md:w-[38%] shrink-0 bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 text-white p-5 md:p-7 flex md:flex-col justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center font-extrabold text-sm">
                FJ
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm leading-tight truncate">FindMyJobs India</div>
                <div className="text-[11px] text-indigo-200 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Trusted Business
                </div>
              </div>
            </div>

            <div className="hidden md:block mt-8">
              <div className="text-[11px] uppercase tracking-wider text-indigo-200">Payment for</div>
              <div className="font-semibold text-base mt-0.5">{packageItem.name}</div>
              {packageItem.description && (
                <p className="text-xs text-indigo-100/80 mt-1 line-clamp-3">{packageItem.description}</p>
              )}
            </div>
          </div>

          <div className="text-right md:text-left shrink-0">
            <div className="text-[11px] uppercase tracking-wider text-indigo-200">Amount payable</div>
            <div className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {formatPrice(packageItem.price)}
            </div>
            <div className="text-[11px] text-indigo-200 mt-0.5">One-time · No recurring charges</div>
            {info && (
              <div className="hidden md:block mt-4 text-[10px] text-indigo-200/80 font-mono break-all">
                Order: {info.orderId}
              </div>
            )}
          </div>
        </aside>

        {/* ============ RIGHT: payment area ============ */}
        <section className="flex-1 min-w-0 flex flex-col overflow-y-auto">
          {/* Top bar */}
          <div className="flex items-center justify-between px-5 md:px-6 py-3.5 border-b border-slate-100">
            <div className="text-sm font-semibold text-slate-800">
              {stage === 'success'
                ? 'Payment Successful'
                : stage === 'paying'
                ? 'Complete payment'
                : 'Payment options'}
            </div>
            <button
              onClick={handleClose}
              aria-label="Close"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 p-5 md:p-6">
            {/* ---------------- SUCCESS ---------------- */}
            {stage === 'success' ? (
              <div className="text-center py-2 space-y-5">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Payment received</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Access to <strong className="text-slate-900">{packageItem.name}</strong> is now active on your
                    account.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-left text-xs">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-500">Amount paid</span>
                    <span className="font-semibold text-slate-900">{formatPrice(packageItem.price)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-500">Payment reference</span>
                    <span className="font-mono text-slate-800">{paidRef || 'verified'}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-500">Unlocked</span>
                    <span className="font-semibold text-emerald-700 text-right">
                      {isAllAccess ? 'All Categories (IT, Non-IT, Banking)' : packageItem.name}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-500">Validity</span>
                    <span className="text-slate-800 font-medium">Unlimited</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  {isAllAccess ? (
                    <>
                      <button
                        onClick={() => {
                          onClose();
                          navigate('/jobs/it');
                        }}
                        className="flex-1 py-3 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                      >
                        IT Jobs <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          onClose();
                          navigate('/jobs/banking');
                        }}
                        className="flex-1 py-3 px-3 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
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
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                    >
                      Browse unlocked jobs <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : stage === 'paying' && info ? (
              /* ---------------- PAYING ---------------- */
              <div className="space-y-4">
                {/* Mobile: UPI app list */}
                {IS_MOBILE && (mainLink || intentLinks.length > 0) && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5" /> Pay with UPI app
                    </div>
                    <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      {intentLinks.map(([key, link]) => {
                        const app = getUpiApp(key);
                        return (
                          <a
                            key={key}
                            href={link}
                            rel="noopener noreferrer"
                            className="flex items-center gap-3 px-3.5 py-3 bg-white hover:bg-slate-50 active:bg-slate-100 transition-colors"
                          >
                            <UpiAppIcon app={app} size={40} />
                            <span className="flex-1 text-sm font-medium text-slate-800">{app.label}</span>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </a>
                        );
                      })}
                      {mainLink && (
                        <a
                          href={mainLink}
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 px-3.5 py-3 bg-white hover:bg-slate-50 active:bg-slate-100 transition-colors"
                        >
                          <UpiAppIcon app={{ id: 'upi', label: 'UPI' }} size={40} />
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

                {/* Desktop: QR */}
                {!IS_MOBILE && info.qrCode && (
                  <div className="text-center">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-center gap-1.5">
                      <ScanLine className="w-3.5 h-3.5" /> Scan &amp; pay with any UPI app
                    </div>

                    <div className="relative inline-block p-3 rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <img
                        src={qrSrc(info.qrCode)}
                        alt="UPI payment QR code"
                        className={`w-48 h-48 block ${needsRetry ? 'opacity-20 blur-[1px]' : ''}`}
                      />
                      {needsRetry && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <button
                            onClick={handleRestart}
                            disabled={restarting}
                            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 shadow"
                          >
                            {restarting ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            {restarting ? 'Please wait' : 'Refresh QR'}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-center gap-4 mt-4">
                      {popularApps.map((app) => (
                        <div key={app.id} className="flex flex-col items-center gap-1">
                          <UpiAppIcon app={app} size={34} />
                          <span className="text-[10px] text-slate-500">{app.label}</span>
                        </div>
                      ))}
                    </div>

                    <ol className="mt-4 text-[11px] text-slate-500 text-left max-w-xs mx-auto space-y-0.5 list-decimal list-inside">
                      <li>Open any UPI app on your phone</li>
                      <li>Tap Scan and point at this QR code</li>
                      <li>Enter your UPI PIN to confirm</li>
                    </ol>
                  </div>
                )}

                {/* Retry (mobile / no QR) */}
                {needsRetry && (IS_MOBILE || !info.qrCode) && (
                  <button
                    onClick={handleRestart}
                    disabled={restarting}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl text-sm inline-flex items-center justify-center gap-2"
                  >
                    {restarting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    Try again
                  </button>
                )}

                {/* Status bar */}
                {needsRetry ? (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {payFailed
                        ? 'This payment attempt did not go through. You can try again.'
                        : 'This QR code has expired. Generate a new one to continue.'}
                    </span>
                  </div>
                ) : timedOut ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    We are still waiting for confirmation. If you have paid, your access will unlock automatically,
                    or open <strong>My Access</strong> in a minute. If money was deducted and access does not unlock,
                    contact support@findmyjobs.in with reference{' '}
                    <span className="font-mono">{info.orderId}</span>.
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                      Waiting for payment confirmation…
                    </span>
                    {remainingMs !== null && (
                      <span className="flex items-center gap-1 font-mono font-semibold text-indigo-700">
                        <Clock className="w-3.5 h-3.5" /> {formatMmSs(remainingMs)}
                      </span>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 text-center">
                  Do not press back or refresh. If you have already paid, access unlocks automatically.
                </p>
              </div>
            ) : (
              /* ---------------- DETAILS ---------------- */
              <div className="space-y-5">
                {/* Selected method */}
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Pay using
                  </div>
                  <div className="flex items-center gap-3 p-3.5 rounded-xl border-2 border-indigo-600 bg-indigo-50/40">
                    <UpiAppIcon app={{ id: 'upi', label: 'UPI' }} size={40} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900">UPI</div>
                      <div className="text-[11px] text-slate-500">
                        {IS_MOBILE ? 'Pay with any UPI app on your phone' : 'Scan a QR with any UPI app'}
                      </div>
                    </div>
                    <span className="w-4.5 h-4.5 rounded-full border-[5px] border-indigo-600 bg-white w-[18px] h-[18px]" />
                  </div>

                  <div className="flex items-center gap-2 mt-3">
                    <div className="flex -space-x-1.5">
                      {popularApps.map((app) => (
                        <div key={app.id} className="ring-2 ring-white rounded-xl">
                          <UpiAppIcon app={app} size={26} />
                        </div>
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-500">Google Pay, PhonePe, Paytm, BHIM &amp; more</span>
                  </div>
                </div>

                {/* What you get */}
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    What you get
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {isAllAccess
                          ? 'Every category unlocked: IT, Non-IT and Banking'
                          : `Full access to ${packageItem.name} listings`}
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Direct links to original employer application pages</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Full requirements, salary ranges and eligibility details</span>
                    </li>
                  </ul>
                </div>

                {/* Error */}
                {error && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold">Could not start payment: </strong>
                      <span>{error}</span>
                    </div>
                  </div>
                )}

                {/* Pay button */}
                <div>
                  <button
                    id="btn-trigger-smepay"
                    disabled={loading}
                    onClick={handleProceedToPayment}
                    className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Preparing payment…
                      </>
                    ) : (
                      <>Pay {formatPrice(packageItem.price)}</>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 md:px-6 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <Lock className="w-3 h-3" />
            <span>Secured payment · Powered by SMEPay · UPI</span>
          </div>
        </section>
      </div>
    </div>
  );
};