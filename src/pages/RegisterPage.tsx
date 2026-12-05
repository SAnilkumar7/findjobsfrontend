

// import React, { useState, useEffect, useRef } from 'react';

// import { useAuth } from '../context/AuthContext.tsx';
// import { PasswordChecklist, getPasswordIssues } from '../components/PasswordChecklist.tsx';
// import { getReferral, consumeReturnTo } from '../referral.ts'; // ADDED (creator referral)

// import {
//   Lock,
//   Mail,
//   User,
//   Phone,
//   MapPin,
//   Calendar,
//   ArrowRight,
//   AlertCircle,
//   Loader2,
//   ShieldCheck,
//   CheckCircle2,
//   Eye,
//   EyeOff,
// } from 'lucide-react';

// interface RegisterPageProps {
//   navigate: (path: string) => void;
// }

// const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string;
// const API_URL = ((import.meta.env.VITE_BACKEND_URL as string) || '').replace(/\/$/, '');

// declare global {
//   interface Window {
//     google?: any;
//   }
// }

// // Safely parse JSON (gateway errors / cold starts may return non-JSON bodies)
// const safeJson = async (res: Response): Promise<any> => {
//   try {
//     return await res.json();
//   } catch {
//     return {};
//   }
// };

// // Extract a readable message from FastAPI errors (string or 422 validation array)
// const getErrorMessage = (data: any, fallback: string): string => {
//   if (!data) return fallback;
//   if (typeof data.detail === 'string') return data.detail;
//   if (Array.isArray(data.detail)) return data.detail[0]?.msg || fallback;
//   return fallback;
// };

// export const RegisterPage: React.FC<RegisterPageProps> = ({ navigate }) => {
//   const { login } = useAuth();

//   const [name, setName] = useState('');
//   const [email, setEmail] = useState('');
//   const [password, setPassword] = useState('');
//   const [phone, setPhone] = useState('');
//   const [phoneError, setPhoneError] = useState<string | null>(null); // ADDED (phone validation)
//   const [age, setAge] = useState('');
//   const [location, setLocation] = useState('');
//   const [marketingOptIn, setMarketingOptIn] = useState(false);

//   // Mandatory consent: Terms & Conditions + Privacy Policy (DPDP Act, 2023)
//   const [termsAccepted, setTermsAccepted] = useState(false);
//   // The Google callback is registered once, so it reads consent from a ref
//   const termsAcceptedRef = useRef(false);
//   const consentBoxRef = useRef<HTMLDivElement>(null);
//   const [consentError, setConsentError] = useState(false);

//   // Called whenever someone tries to sign up (Google or email) without ticking the box:
//   // scrolls to the consent checkbox and highlights it
//   const flagConsentMissing = () => {
//     setConsentError(true);
//     consentBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
//   };

//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState<string | null>(null);

//   // Password visibility
//   const [showPassword, setShowPassword] = useState(false);

//   // Google Sign-In
//   const googleBtnRef = useRef<HTMLDivElement>(null);
//   const googleWrapRef = useRef<HTMLDivElement>(null);
//   const [googleLoading, setGoogleLoading] = useState(false);

//   // OTP state (email)
//   const [otpCode, setOtpCode] = useState('');
//   const [otpSent, setOtpSent] = useState(false);
//   const [otpVerified, setOtpVerified] = useState(false);
//   const [otpSending, setOtpSending] = useState(false);
//   const [otpVerifying, setOtpVerifying] = useState(false);

//   const [otpError, setOtpError] = useState<string | null>(null);
//   const [otpMessage, setOtpMessage] = useState<string | null>(null);

//   const [resendCooldown, setResendCooldown] = useState(0);

//   const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

//   const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

//   useEffect(() => {
//     return () => {
//       if (cooldownRef.current) {
//         clearInterval(cooldownRef.current);
//       }
//     };
//   }, []);

//   // Keep the consent ref in sync with the checkbox
//   useEffect(() => {
//     termsAcceptedRef.current = termsAccepted;
//   }, [termsAccepted]);

//   // Load Google's Identity Services script and render the button
//   useEffect(() => {
//     if (!GOOGLE_CLIENT_ID) return;

//     const scriptId = 'google-identity-script';

//     const renderButton = () => {
//       if (!window.google || !googleBtnRef.current) return;

//       if (!(window as any).__gsiInitialized) {
//         window.google.accounts.id.initialize({
//           client_id: GOOGLE_CLIENT_ID,
//           callback: handleGoogleCredential,
//         });
//         (window as any).__gsiInitialized = true;
//       }

//       // Fit the Google button inside the card on every screen size.
//       // Google only accepts widths between 200 and 400 px, so measure the
//       // real width of the wrapper and clamp it (a fixed 320 overflowed the card on mobile).
//       const containerWidth =
//         googleWrapRef.current?.getBoundingClientRect().width ||
//         googleBtnRef.current.parentElement?.getBoundingClientRect().width ||
//         280;
//       const buttonWidth = Math.max(200, Math.min(400, Math.floor(containerWidth)));

//       // Clear any previous render so the logo + text are redrawn at the new width
//       googleBtnRef.current.innerHTML = '';

//       window.google.accounts.id.renderButton(googleBtnRef.current, {
//         theme: 'outline',
//         size: 'large',
//         width: String(buttonWidth),
//         text: 'signup_with',
//       });
//     };

//     // Re-fit the button when the screen is resized / rotated
//     let resizeTimer: ReturnType<typeof setTimeout> | null = null;
//     const onResize = () => {
//       if (resizeTimer) clearTimeout(resizeTimer);
//       resizeTimer = setTimeout(renderButton, 200);
//     };
//     window.addEventListener('resize', onResize);

//     const cleanup = () => {
//       window.removeEventListener('resize', onResize);
//       if (resizeTimer) clearTimeout(resizeTimer);
//     };

//     if (document.getElementById(scriptId)) {
//       renderButton();
//       return cleanup;
//     }

//     const script = document.createElement('script');

//     script.id = scriptId;
//     script.src = 'https://accounts.google.com/gsi/client';
//     script.async = true;
//     script.defer = true;
//     script.onload = renderButton;

//     document.body.appendChild(script);

//     return cleanup;
//   }, []);

//   const handleGoogleCredential = async (response: {
//     credential: string;
//   }) => {
//     // Consent must be given before any account is created
//     if (!termsAcceptedRef.current) {
//       flagConsentMissing();
//       return;
//     }

//     setGoogleLoading(true);
//     setError(null);

//     try {
//       const res = await fetch(`${API_URL}/api/auth/google`, {
//         method: 'POST',
//         headers: {
//           'Content-Type': 'application/json',
//         },
//         body: JSON.stringify({
//           credential: response.credential,
//           terms_accepted: true,
//           ref_code: getReferral() || undefined, // ADDED (creator referral)
//         }),
//       });

//       const data = await safeJson(res);

//       if (!res.ok) {
//         throw new Error(getErrorMessage(data, 'Google sign-up failed'));
//       }

//       login(data.token, data.user);
//       navigate(consumeReturnTo() || '/dashboard'); // CHANGED: returns to the job after a creator link
//     } catch (err: any) {
//       // Extract specific error message (including FastAPI 422 validation arrays)
//       let errorMessage = 'Google sign-up failed';

//       if (err.message) {
//         errorMessage = err.message;
//       } else if (err.detail && Array.isArray(err.detail)) {
//         // Handle FastAPI 422 Unprocessable Content errors
//         errorMessage = err.detail[0]?.msg || 'Validation error';
//       } else if (typeof err === 'object') {
//         // Fallback for unexpected objects
//         errorMessage = JSON.stringify(err);
//       }

//       setError(errorMessage);
//     } finally {
//       setGoogleLoading(false);
//     }
//   };

//   // Cooldown matches the backend's 60-second resend limit
//   const startCooldown = (seconds: number = 60) => {
//     if (cooldownRef.current) {
//       clearInterval(cooldownRef.current);
//     }

//     setResendCooldown(seconds);

//     cooldownRef.current = setInterval(() => {
//       setResendCooldown((prev) => {
//         if (prev <= 1) {
//           if (cooldownRef.current) {
//             clearInterval(cooldownRef.current);
//           }

//           return 0;
//         }

//         return prev - 1;
//       });
//     }, 1000);
//   };

//   const handleEmailChange = (value: string) => {
//     setEmail(value);

//     // Reset OTP state whenever the email changes after an OTP was sent/verified
//     if (otpVerified || otpSent) {
//       setOtpVerified(false);
//       setOtpSent(false);
//       setOtpCode('');
//       setOtpMessage(null);
//       setOtpError(null);
//     }
//   };

//   const handleSendOtp = async () => {
//     if (!isEmailValid) {
//       setOtpError('Enter a valid email address');
//       return;
//     }

//     setOtpSending(true);
//     setOtpError(null);
//     setOtpMessage(null);

//     try {
//       const res = await fetch(`${API_URL}/api/auth/send-otp`, {
//         method: 'POST',
//         headers: {
//           'Content-Type': 'application/json',
//         },
//         body: JSON.stringify({
//           email,
//         }),
//       });

//       const data = await safeJson(res);

//       if (!res.ok) {
//         // Sync the timer with the server's "Please wait N seconds" message
//         if (res.status === 429) {
//           const match = /(\d+)\s*seconds/.exec(data.detail || '');
//           if (match) startCooldown(Number(match[1]));
//         }
//         throw new Error(getErrorMessage(data, 'Failed to send OTP'));
//       }

//       setOtpSent(true);
//       setOtpMessage('OTP sent! Check your email inbox.');
//       setOtpCode('');

//       startCooldown(60);
//     } catch (err: any) {
//       setOtpError(err.message || 'Failed to send OTP');
//     } finally {
//       setOtpSending(false);
//     }
//   };

//   const handleVerifyOtp = async () => {
//     if (!otpCode.trim()) {
//       setOtpError('Enter the OTP sent to your email');
//       return;
//     }

//     setOtpVerifying(true);
//     setOtpError(null);

//     try {
//       const res = await fetch(`${API_URL}/api/auth/verify-otp`, {
//         method: 'POST',
//         headers: {
//           'Content-Type': 'application/json',
//         },
//         body: JSON.stringify({
//           email,
//           otp_code: otpCode.trim(),
//         }),
//       });

//       const data = await safeJson(res);

//       if (!res.ok) {
//         // After too many wrong attempts the backend locks this OTP, so clear the box
//         if (res.status === 429) {
//           setOtpCode('');
//         }
//         throw new Error(getErrorMessage(data, 'Incorrect OTP'));
//       }

//       setOtpVerified(true);
//       setOtpMessage('Email verified successfully!');
//       setOtpError(null);
//     } catch (err: any) {
//       setOtpError(err.message || 'Incorrect OTP');
//     } finally {
//       setOtpVerifying(false);
//     }
//   };

//   const handleSubmit = async (e: React.FormEvent) => {
//     e.preventDefault();

//     if (!termsAccepted) {
//       flagConsentMissing();
//       return;
//     }

//     // ADDED: Phone is optional, but if entered it must be exactly 10 digits (India)
//     if (phone && phone.length !== 10) {
//       setPhoneError('Enter a valid 10-digit mobile number');
//       return;
//     }

//     if (!otpVerified) {
//       setError('Please verify your email with the OTP before continuing');
//       return;
//     }

//     // Strong password rule (the server enforces it too)
//     if (getPasswordIssues(password).length > 0) {
//       setError('Password is too weak. Please meet all the password rules.');
//       return;
//     }

//     setLoading(true);
//     setError(null);

//     try {
//       const res = await fetch(`${API_URL}/api/auth/register`, {
//         method: 'POST',
//         headers: {
//           'Content-Type': 'application/json',
//         },
//         body: JSON.stringify({
//           name,
//           email,
//           password,
//           otp_code: otpCode.trim(),
//           phone: phone ? `+91${phone}` : undefined, // CHANGED: default India (+91)
//           age: age ? Number(age) : undefined,
//           location: location || undefined,
//           terms_accepted: true,
//           marketing_opt_in: marketingOptIn,
//           ref_code: getReferral() || undefined, // ADDED (creator referral)
//         }),
//       });

//       const data = await safeJson(res);

//       if (!res.ok) {
//         throw new Error(getErrorMessage(data, 'Registration failed'));
//       }

//       login(data.token, data.user);
//       navigate(consumeReturnTo() || '/dashboard'); // CHANGED: returns to the job after a creator link
//     } catch (err: any) {
//       setError(err.message || 'Registration failed');
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <div className="min-h-[85vh] flex items-center justify-center px-4 py-12 bg-slate-50">
//       <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-8 shadow-xs">

//         <div className="text-center mb-8">
//           <h1 className="text-2xl font-bold text-slate-900">
//             Create Your Account
//           </h1>

//           <p className="text-xs text-slate-500 mt-1">
//             Choose your category and unlock curated direct job links immediately
//           </p>
//         </div>

//         {error && (
//           <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
//             <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
//             <span>{error}</span>
//           </div>
//         )}

//         {/* Google Sign-Up */}
//         {GOOGLE_CLIENT_ID && (
//           <div className="mb-5">

//             {googleLoading ? (
//               <div className="w-full py-3 flex items-center justify-center gap-2 border border-slate-200 rounded-xl text-sm text-slate-500">
//                 <Loader2 className="w-4 h-4 animate-spin" />
//                 Signing up with Google...
//               </div>
//             ) : (
//               <div
//                 ref={googleWrapRef}
//                 className="relative w-full max-w-full min-h-[44px] rounded-xl"
//               >
//                 {/* pointer-events-none: the Google iframe cannot receive taps/clicks until consent is ticked.
//                     The Google logo + text stay fully visible so users can see it is Google sign-up */}
//                 <div
//                   ref={googleBtnRef}
//                   className={`flex justify-center w-full max-w-full ${
//                     !termsAccepted ? 'pointer-events-none select-none' : ''
//                   }`}
//                   aria-hidden={!termsAccepted}
//                 />

//                 {/* Blocks the Google button until Terms & Privacy are accepted (works on touch screens too) */}
//                 {!termsAccepted && (
//                   <button
//                     type="button"
//                     onClick={flagConsentMissing}
//                     onTouchStart={(e) => {
//                       e.preventDefault();
//                       e.stopPropagation();
//                       flagConsentMissing();
//                     }}
//                     aria-label="Tick the Terms and Privacy Policy box to sign up with Google"
//                     style={{ touchAction: 'none' }}
//                     className="absolute inset-0 z-50 w-full h-full cursor-not-allowed bg-white/20 rounded-xl"
//                   />
//                 )}
//               </div>
//             )}

//             <div className="flex items-center gap-3 my-5">
//               <div className="flex-1 h-px bg-slate-200" />

//               <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">
//                 Or sign up with email
//               </span>

//               <div className="flex-1 h-px bg-slate-200" />
//             </div>
//           </div>
//         )}

//         <form onSubmit={handleSubmit} className="space-y-4">

//           {/* Full Name */}
//           <div>
//             <label className="block text-xs font-semibold text-slate-700 mb-1">
//               Full Name *
//             </label>

//             <div className="relative">
//               <input
//                 id="register-name"
//                 type="text"
//                 required
//                 value={name}
//                 onChange={(e) => setName(e.target.value)}
//                 placeholder="e.g. Priya Nair"
//                 className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
//               />

//               <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
//             </div>
//           </div>

//           {/* Email Address + OTP Verification */}
//           <div>
//             <label className="block text-xs font-semibold text-slate-700 mb-1">
//               Email Address *
//             </label>

//             <div className="flex gap-2">

//               <div className="relative flex-1">
//                 <input
//                   id="register-email"
//                   type="email"
//                   required
//                   value={email}
//                   onChange={(e) => handleEmailChange(e.target.value)}
//                   disabled={otpVerified}
//                   placeholder="name@example.com"
//                   className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white disabled:bg-emerald-50 disabled:text-emerald-800 disabled:border-emerald-200"
//                 />

//                 <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
//               </div>

//               {!otpVerified && (
//                 <button
//                   type="button"
//                   onClick={handleSendOtp}
//                   disabled={!isEmailValid || otpSending || resendCooldown > 0}
//                   className="shrink-0 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5"
//                 >
//                   {otpSending ? (
//                     <Loader2 className="w-3.5 h-3.5 animate-spin" />
//                   ) : resendCooldown > 0 ? (
//                     <span>Resend in {resendCooldown}s</span>
//                   ) : otpSent ? (
//                     <span>Resend OTP</span>
//                   ) : (
//                     <span>Send OTP</span>
//                   )}
//                 </button>
//               )}

//               {otpVerified && (
//                 <div className="shrink-0 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold rounded-xl flex items-center gap-1.5">
//                   <CheckCircle2 className="w-3.5 h-3.5" />
//                   Verified
//                 </div>
//               )}
//             </div>

//             {/* OTP Input */}
//             {otpSent && !otpVerified && (
//               <div className="mt-2.5 flex gap-2">

//                 <div className="relative flex-1">
//                   <input
//                     type="text"
//                     inputMode="numeric"
//                     maxLength={6}
//                     value={otpCode}
//                     onChange={(e) =>
//                       setOtpCode(
//                         e.target.value.replace(/\D/g, '')
//                       )
//                     }
//                     placeholder="Enter 6-digit OTP"
//                     className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
//                   />

//                   <ShieldCheck className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
//                 </div>

//                 <button
//                   type="button"
//                   onClick={handleVerifyOtp}
//                   disabled={otpVerifying || !otpCode.trim()}
//                   className="shrink-0 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5"
//                 >
//                   {otpVerifying ? (
//                     <Loader2 className="w-3.5 h-3.5 animate-spin" />
//                   ) : (
//                     <span>Verify</span>
//                   )}
//                 </button>
//               </div>
//             )}

//             {otpError && (
//               <p className="text-[11px] text-rose-600 mt-1.5 flex items-center gap-1">
//                 <AlertCircle className="w-3 h-3" />
//                 {otpError}
//               </p>
//             )}

//             {otpMessage && !otpError && (
//               <p className="text-[11px] text-emerald-600 mt-1.5 flex items-center gap-1">
//                 <CheckCircle2 className="w-3 h-3" />
//                 {otpMessage}
//               </p>
//             )}
//           </div>

//           {/* Password */}
//           <div>

//             <div className="mb-1">
//               <label className="block text-xs font-semibold text-slate-700">
//                 Password * (strong password required)
//               </label>
//             </div>

//             <div className="relative">
//               <input
//                 id="register-password"
//                 type={showPassword ? 'text' : 'password'}
//                 required
//                 minLength={8}
//                 value={password}
//                 onChange={(e) => setPassword(e.target.value)}
//                 placeholder="••••••••"
//                 autoComplete="new-password"
//                 className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
//               />

//               {/* Show / Hide Password */}
//               <button
//                 type="button"
//                 onClick={() =>
//                   setShowPassword((prev) => !prev)
//                 }
//                 className="absolute right-3.5 top-2.5 text-slate-400 hover:text-slate-600"
//                 tabIndex={-1}
//                 aria-label={
//                   showPassword
//                     ? 'Hide password'
//                     : 'Show password'
//                 }
//               >
//                 {showPassword ? (
//                   <EyeOff className="w-4 h-4" />
//                 ) : (
//                   <Eye className="w-4 h-4" />
//                 )}
//               </button>
//             </div>

//             <PasswordChecklist
//               password={password}
//               onSuggest={(p) => {
//                 setPassword(p);
//                 setShowPassword(true);
//               }}
//             />
//           </div>

//           {/* Optional Fields */}
//           <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">

//             {/* Phone Number */}
//             <div>
//               <label
//                 htmlFor="register-phone"
//                 className="block text-xs font-medium text-slate-600 mb-1"
//               >
//                 Phone Number{' '}
//                 <span className="text-slate-400">
//                   (Optional)
//                 </span>
//               </label>

//               <div
//                 className={`relative flex items-stretch bg-slate-50 border rounded-xl focus-within:ring-2 focus-within:ring-indigo-500 focus-within:bg-white ${
//                   phoneError ? 'border-rose-300' : 'border-slate-300'
//                 }`}
//               >
//                 {/* Fixed India country code */}
//                 <span className="flex items-center px-3.5 text-sm font-medium text-slate-700 border-r border-slate-300 select-none">
//                   +91
//                 </span>

//                 <input
//                   id="register-phone"
//                   type="tel"
//                   inputMode="numeric"
//                   autoComplete="tel-national"
//                   maxLength={10}
//                   value={phone}
//                   onChange={(e) => {
//                     // digits only, max 10
//                     setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
//                     setPhoneError(null);
//                   }}
//                   placeholder="98765 43210"
//                   className="flex-1 min-w-0 px-3 py-2.5 pr-10 bg-transparent text-sm focus:outline-none"
//                 />

//                 <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
//               </div>

//               {phoneError && (
//                 <p className="text-[11px] text-rose-600 mt-1.5 flex items-center gap-1">
//                   <AlertCircle className="w-3 h-3" />
//                   {phoneError}
//                 </p>
//               )}
//             </div>

//             {/* Age */}
//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 Age{' '}
//                 <span className="text-slate-400">
//                   (Optional)
//                 </span>
//               </label>

//               <div className="relative">
//                 <input
//                   id="register-age"
//                   type="number"
//                   min={18}
//                   max={90}
//                   value={age}
//                   onChange={(e) =>
//                     setAge(e.target.value)
//                   }
//                   placeholder="e.g. 24"
//                   className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
//                 />

//                 <Calendar className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
//               </div>
//             </div>
//           </div>

//           {/* Current Location */}
//           <div>
//             <label className="block text-xs font-medium text-slate-600 mb-1">
//               Current Location / City{' '}
//               <span className="text-slate-400">
//                 (Optional)
//               </span>
//             </label>

//             <div className="relative">
//               <input
//                 id="register-location"
//                 type="text"
//                 value={location}
//                 onChange={(e) =>
//                   setLocation(e.target.value)
//                 }
//                 placeholder="e.g. Bengaluru, Karnataka"
//                 className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
//               />

//               <MapPin className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
//             </div>
//           </div>

//           {/* Terms & Privacy consent: required for BOTH Google and email sign-up (DPDP Act, 2023) */}
//           <div
//             ref={consentBoxRef}
//             className={`p-3 rounded-xl border transition-colors ${
//               consentError && !termsAccepted
//                 ? 'border-rose-300 bg-rose-50'
//                 : 'border-slate-200 bg-slate-50'
//             }`}
//           >
//             <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
//               <input
//                 type="checkbox"
//                 id="register-terms-consent"
//                 checked={termsAccepted}
//                 onChange={(e) => {
//                   setTermsAccepted(e.target.checked);
//                   if (e.target.checked) setConsentError(false);
//                 }}
//                 className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
//               />
//               <span className="leading-relaxed">
//                 I am 18 years or older and I agree to the{' '}
//                 <a
//                   href="/terms"
//                   target="_blank"
//                   rel="noopener noreferrer"
//                   className="text-indigo-600 font-semibold hover:underline"
//                 >
//                   Terms &amp; Conditions
//                 </a>{' '}
//                 and{' '}
//                 <a
//                   href="/privacy"
//                   target="_blank"
//                   rel="noopener noreferrer"
//                   className="text-indigo-600 font-semibold hover:underline"
//                 >
//                   Privacy Policy
//                 </a>
//                 , and consent to FindMyJobs processing my personal data to create my
//                 account and provide job access.{' '}
//                 <span className="text-rose-500">*</span>
//               </span>
//             </label>

//             {consentError && !termsAccepted && (
//               <p className="text-[11px] text-rose-600 mt-1.5 pl-[26px] flex items-center gap-1">
//                 <AlertCircle className="w-3 h-3 shrink-0" />
//                 Please tick this box to continue with Google or email sign-up.
//               </p>
//             )}

            
//           </div>

//           {/* Marketing opt-in (optional, unchecked by default, separate from required consent) */}
//           <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
//             <input
//               type="checkbox"
//               id="register-marketing-optin"
//               checked={marketingOptIn}
//               onChange={(e) => setMarketingOptIn(e.target.checked)}
//               className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
//             />
//             <span>
//               I agree to receive marketing emails and updates from FindMyJobs.{' '}
//               <span className="text-slate-400">(Optional)</span>
//             </span>
//           </label>

//           {/* Submit Button */}
//           <button
//             id="register-submit-btn"
//             type="submit"
//             disabled={loading || !otpVerified}
//             className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold rounded-xl text-sm transition-colors flex items-center justify-center gap-2 shadow-xs mt-2"
//           >
//             {loading ? (
//               <>
//                 <Loader2 className="w-4 h-4 animate-spin" />
//                 Creating Account...
//               </>
//             ) : !otpVerified ? (
//               <span>Verify Email to Continue</span>
//             ) : !termsAccepted ? (
//               <span>Accept Terms to Continue</span>
//             ) : (
//               <>
//                 <span>Sign Up & Continue</span>
//                 <ArrowRight className="w-4 h-4" />
//               </>
//             )}
//           </button>
//         </form>

//         {/* Login Link */}
//         <p className="text-center text-xs text-slate-500 mt-6">
//           Already registered?{' '}

//           <button
//             onClick={() => navigate('/login')}
//             className="text-indigo-600 font-semibold hover:underline"
//           >
//             Sign in
//           </button>
//         </p>
//       </div>
//     </div>
//   );
// };














import React, { useState, useEffect, useRef } from 'react';

import { useAuth } from '../context/AuthContext.tsx';
import { PasswordChecklist, getPasswordIssues } from '../components/PasswordChecklist.tsx';
import { getReferral, consumeReturnTo } from '../referral.ts'; // ADDED (creator referral)
import { notify } from '../components/Notifications.tsx'; // TOAST

import {
  Lock,
  Mail,
  User,
  Phone,
  MapPin,
  Calendar,
  ArrowRight,
  AlertCircle,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';

interface RegisterPageProps {
  navigate: (path: string) => void;
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string;
const API_URL = ((import.meta.env.VITE_BACKEND_URL as string) || '').replace(/\/$/, '');

declare global {
  interface Window {
    google?: any;
  }
}

// Safely parse JSON (gateway errors / cold starts may return non-JSON bodies)
const safeJson = async (res: Response): Promise<any> => {
  try {
    return await res.json();
  } catch {
    return {};
  }
};

// Extract a readable message from FastAPI errors (string or 422 validation array)
const getErrorMessage = (data: any, fallback: string): string => {
  if (!data) return fallback;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail)) return data.detail[0]?.msg || fallback;
  return fallback;
};

export const RegisterPage: React.FC<RegisterPageProps> = ({ navigate }) => {
  const { login } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null); // ADDED (phone validation)
  const [age, setAge] = useState('');
  const [location, setLocation] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  // Mandatory consent: Terms & Conditions + Privacy Policy (DPDP Act, 2023)
  const [termsAccepted, setTermsAccepted] = useState(false);
  // The Google callback is registered once, so it reads consent from a ref
  const termsAcceptedRef = useRef(false);
  const consentBoxRef = useRef<HTMLDivElement>(null);
  const [consentError, setConsentError] = useState(false);

  // Called whenever someone tries to sign up (Google or email) without ticking the box:
  // scrolls to the consent checkbox and highlights it
  const flagConsentMissing = () => {
    setConsentError(true);
    consentBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // TOAST: same id each time, so repeated taps never stack toasts
    notify.warn('Please accept the Terms & Privacy Policy to continue', 'consent');
  };

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);

  // Google Sign-In
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const googleWrapRef = useRef<HTMLDivElement>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  // OTP state (email)
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);

  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);

  const [resendCooldown, setResendCooldown] = useState(0);

  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) {
        clearInterval(cooldownRef.current);
      }
    };
  }, []);

  // Keep the consent ref in sync with the checkbox
  useEffect(() => {
    termsAcceptedRef.current = termsAccepted;
  }, [termsAccepted]);

  // Load Google's Identity Services script and render the button
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    const scriptId = 'google-identity-script';

    const renderButton = () => {
      if (!window.google || !googleBtnRef.current) return;

      // if (!(window as any).__gsiInitialized) {
      //   window.google.accounts.id.initialize({
      //     client_id: GOOGLE_CLIENT_ID,
      //     callback: handleGoogleCredential,
      //   });
      //   (window as any).__gsiInitialized = true;
      // }

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential,
      });

      // Fit the Google button inside the card on every screen size.
      // Google only accepts widths between 200 and 400 px, so measure the
      // real width of the wrapper and clamp it (a fixed 320 overflowed the card on mobile).
      const containerWidth =
        googleWrapRef.current?.getBoundingClientRect().width ||
        googleBtnRef.current.parentElement?.getBoundingClientRect().width ||
        280;
      const buttonWidth = Math.max(200, Math.min(400, Math.floor(containerWidth)));

      // Clear any previous render so the logo + text are redrawn at the new width
      googleBtnRef.current.innerHTML = '';

      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        // width: String(buttonWidth),
        width: buttonWidth
        text: 'signup_with',
      });
    };

    // Re-fit the button when the screen is resized / rotated
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderButton, 200);
    };
    window.addEventListener('resize', onResize);

    const cleanup = () => {
      window.removeEventListener('resize', onResize);
      if (resizeTimer) clearTimeout(resizeTimer);
    };

    if (document.getElementById(scriptId)) {
      renderButton();
      return cleanup;
    }

    const script = document.createElement('script');

    script.id = scriptId;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderButton;

    document.body.appendChild(script);

    return cleanup;
  }, []);

  const handleGoogleCredential = async (response: {
    credential: string;
  }) => {
    // Consent must be given before any account is created
    if (!termsAcceptedRef.current) {
      flagConsentMissing();
      return;
    }

    setGoogleLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_URL}/api/auth/google`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          credential: response.credential,
          terms_accepted: true,
          ref_code: getReferral() || undefined, // ADDED (creator referral)
        }),
      });

      const data = await safeJson(res);

      if (!res.ok) {
        throw new Error(getErrorMessage(data, 'Google sign-up failed'));
      }

      login(data.token, data.user);
      notify.success('Account created. Welcome to FindMyJobs!'); // TOAST
      navigate(consumeReturnTo() || '/dashboard'); // CHANGED: returns to the job after a creator link
    } catch (err: any) {
      // Extract specific error message (including FastAPI 422 validation arrays)
      let errorMessage = 'Google sign-up failed';

      if (err.message) {
        errorMessage = err.message;
      } else if (err.detail && Array.isArray(err.detail)) {
        // Handle FastAPI 422 Unprocessable Content errors
        errorMessage = err.detail[0]?.msg || 'Validation error';
      } else if (typeof err === 'object') {
        // Fallback for unexpected objects
        errorMessage = JSON.stringify(err);
      }

      setError(errorMessage);
      if (!err?.__toasted) notify.error(errorMessage); // TOAST (skipped if apiBase.ts already showed one)
    } finally {
      setGoogleLoading(false);
    }
  };

  // Cooldown matches the backend's 60-second resend limit
  const startCooldown = (seconds: number = 60) => {
    if (cooldownRef.current) {
      clearInterval(cooldownRef.current);
    }

    setResendCooldown(seconds);

    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownRef.current) {
            clearInterval(cooldownRef.current);
          }

          return 0;
        }

        return prev - 1;
      });
    }, 1000);
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);

    // Reset OTP state whenever the email changes after an OTP was sent/verified
    if (otpVerified || otpSent) {
      setOtpVerified(false);
      setOtpSent(false);
      setOtpCode('');
      setOtpMessage(null);
      setOtpError(null);
    }
  };

  const handleSendOtp = async () => {
    if (!isEmailValid) {
      setOtpError('Enter a valid email address');
      return;
    }

    setOtpSending(true);
    setOtpError(null);
    setOtpMessage(null);

    try {
      const res = await fetch(`${API_URL}/api/auth/send-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
        }),
      });

      const data = await safeJson(res);

      if (!res.ok) {
        // Sync the timer with the server's "Please wait N seconds" message
        if (res.status === 429) {
          const match = /(\d+)\s*seconds/.exec(data.detail || '');
          if (match) startCooldown(Number(match[1]));
        }
        throw new Error(getErrorMessage(data, 'Failed to send OTP'));
      }

      setOtpSent(true);
      setOtpMessage('OTP sent! Check your email inbox.');
      setOtpCode('');
      notify.success('OTP sent to your email', 'otp-sent'); // TOAST

      startCooldown(60);
    } catch (err: any) {
      setOtpError(err.message || 'Failed to send OTP');
      if (!err?.__toasted) notify.error(err.message || 'Failed to send OTP', 'otp-send-error'); // TOAST
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode.trim()) {
      setOtpError('Enter the OTP sent to your email');
      return;
    }

    setOtpVerifying(true);
    setOtpError(null);

    try {
      const res = await fetch(`${API_URL}/api/auth/verify-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          otp_code: otpCode.trim(),
        }),
      });

      const data = await safeJson(res);

      if (!res.ok) {
        // After too many wrong attempts the backend locks this OTP, so clear the box
        if (res.status === 429) {
          setOtpCode('');
        }
        throw new Error(getErrorMessage(data, 'Incorrect OTP'));
      }

      setOtpVerified(true);
      setOtpMessage('Email verified successfully!');
      setOtpError(null);
      notify.success('Email verified successfully', 'otp-verified'); // TOAST
    } catch (err: any) {
      setOtpError(err.message || 'Incorrect OTP');
      if (!err?.__toasted) notify.error(err.message || 'Incorrect OTP', 'otp-verify-error'); // TOAST
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!termsAccepted) {
      flagConsentMissing();
      return;
    }

    // ADDED: Phone is optional, but if entered it must be exactly 10 digits (India)
    if (phone && phone.length !== 10) {
      setPhoneError('Enter a valid 10-digit mobile number');
      notify.error('Enter a valid 10-digit mobile number', 'phone-invalid'); // TOAST
      return;
    }

    if (!otpVerified) {
      setError('Please verify your email with the OTP before continuing');
      notify.error('Please verify your email with the OTP before continuing', 'otp-required'); // TOAST
      return;
    }

    // Strong password rule (the server enforces it too)
    if (getPasswordIssues(password).length > 0) {
      setError('Password is too weak. Please meet all the password rules.');
      notify.warn('Password is too weak. Please meet all the password rules.', 'password-weak'); // TOAST
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          email,
          password,
          otp_code: otpCode.trim(),
          phone: phone ? `+91${phone}` : undefined, // CHANGED: default India (+91)
          age: age ? Number(age) : undefined,
          location: location || undefined,
          terms_accepted: true,
          marketing_opt_in: marketingOptIn,
          ref_code: getReferral() || undefined, // ADDED (creator referral)
        }),
      });

      const data = await safeJson(res);

      if (!res.ok) {
        throw new Error(getErrorMessage(data, 'Registration failed'));
      }

      login(data.token, data.user);
      notify.success('Account created. Welcome to FindMyJobs!'); // TOAST
      navigate(consumeReturnTo() || '/dashboard'); // CHANGED: returns to the job after a creator link
    } catch (err: any) {
      setError(err.message || 'Registration failed');
      if (!err?.__toasted) notify.error(err.message || 'Registration failed'); // TOAST
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12 bg-slate-50">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-8 shadow-xs">

        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-slate-900">
            Create Your Account
          </h1>

          <p className="text-xs text-slate-500 mt-1">
            Choose your category and unlock curated direct job links immediately
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Google Sign-Up */}
        {GOOGLE_CLIENT_ID && (
          <div className="mb-5">

            {googleLoading ? (
              <div className="w-full py-3 flex items-center justify-center gap-2 border border-slate-200 rounded-xl text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing up with Google...
              </div>
            ) : (
              <div
                ref={googleWrapRef}
                className="relative w-full max-w-full min-h-[44px] rounded-xl"
              >
                {/* pointer-events-none: the Google iframe cannot receive taps/clicks until consent is ticked.
                    The Google logo + text stay fully visible so users can see it is Google sign-up */}
                <div
                  ref={googleBtnRef}
                  className={`flex justify-center w-full max-w-full ${
                    !termsAccepted ? 'pointer-events-none select-none' : ''
                  }`}
                  aria-hidden={!termsAccepted}
                />

                {/* Blocks the Google button until Terms & Privacy are accepted (works on touch screens too) */}
                {!termsAccepted && (
                  <button
                    type="button"
                    onClick={flagConsentMissing}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      flagConsentMissing();
                    }}
                    aria-label="Tick the Terms and Privacy Policy box to sign up with Google"
                    style={{ touchAction: 'none' }}
                    className="absolute inset-0 z-50 w-full h-full cursor-not-allowed bg-white/20 rounded-xl"
                  />
                )}
              </div>
            )}

            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-slate-200" />

              <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">
                Or sign up with email
              </span>

              <div className="flex-1 h-px bg-slate-200" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Full Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name *
            </label>

            <div className="relative">
              <input
                id="register-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya Nair"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />

              <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
            </div>
          </div>

          {/* Email Address + OTP Verification */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address *
            </label>

            <div className="flex gap-2">

              <div className="relative flex-1">
                <input
                  id="register-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  disabled={otpVerified}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white disabled:bg-emerald-50 disabled:text-emerald-800 disabled:border-emerald-200"
                />

                <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>

              {!otpVerified && (
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={!isEmailValid || otpSending || resendCooldown > 0}
                  className="shrink-0 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5"
                >
                  {otpSending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : resendCooldown > 0 ? (
                    <span>Resend in {resendCooldown}s</span>
                  ) : otpSent ? (
                    <span>Resend OTP</span>
                  ) : (
                    <span>Send OTP</span>
                  )}
                </button>
              )}

              {otpVerified && (
                <div className="shrink-0 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold rounded-xl flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified
                </div>
              )}
            </div>

            {/* OTP Input */}
            {otpSent && !otpVerified && (
              <div className="mt-2.5 flex gap-2">

                <div className="relative flex-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(
                        e.target.value.replace(/\D/g, '')
                      )
                    }
                    placeholder="Enter 6-digit OTP"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />

                  <ShieldCheck className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                </div>

                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={otpVerifying || !otpCode.trim()}
                  className="shrink-0 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5"
                >
                  {otpVerifying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span>Verify</span>
                  )}
                </button>
              </div>
            )}

            {otpError && (
              <p className="text-[11px] text-rose-600 mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {otpError}
              </p>
            )}

            {otpMessage && !otpError && (
              <p className="text-[11px] text-emerald-600 mt-1.5 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {otpMessage}
              </p>
            )}
          </div>

          {/* Password */}
          <div>

            <div className="mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Password * (strong password required)
              </label>
            </div>

            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />

              {/* Show / Hide Password */}
              <button
                type="button"
                onClick={() =>
                  setShowPassword((prev) => !prev)
                }
                className="absolute right-3.5 top-2.5 text-slate-400 hover:text-slate-600"
                tabIndex={-1}
                aria-label={
                  showPassword
                    ? 'Hide password'
                    : 'Show password'
                }
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <PasswordChecklist
              password={password}
              onSuggest={(p) => {
                setPassword(p);
                setShowPassword(true);
              }}
            />
          </div>

          {/* Optional Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">

            {/* Phone Number */}
            <div>
              <label
                htmlFor="register-phone"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Phone Number{' '}
                <span className="text-slate-400">
                  (Optional)
                </span>
              </label>

              <div
                className={`relative flex items-stretch bg-slate-50 border rounded-xl focus-within:ring-2 focus-within:ring-indigo-500 focus-within:bg-white ${
                  phoneError ? 'border-rose-300' : 'border-slate-300'
                }`}
              >
                {/* Fixed India country code */}
                <span className="flex items-center px-3.5 text-sm font-medium text-slate-700 border-r border-slate-300 select-none">
                  +91
                </span>

                <input
                  id="register-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => {
                    // digits only, max 10
                    setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                    setPhoneError(null);
                  }}
                  placeholder="98765 43210"
                  className="flex-1 min-w-0 px-3 py-2.5 pr-10 bg-transparent text-sm focus:outline-none"
                />

                <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>

              {phoneError && (
                <p className="text-[11px] text-rose-600 mt-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {phoneError}
                </p>
              )}
            </div>

            {/* Age */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Age{' '}
                <span className="text-slate-400">
                  (Optional)
                </span>
              </label>

              <div className="relative">
                <input
                  id="register-age"
                  type="number"
                  min={18}
                  max={90}
                  value={age}
                  onChange={(e) =>
                    setAge(e.target.value)
                  }
                  placeholder="e.g. 24"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />

                <Calendar className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>
          </div>

          {/* Current Location */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Current Location / City{' '}
              <span className="text-slate-400">
                (Optional)
              </span>
            </label>

            <div className="relative">
              <input
                id="register-location"
                type="text"
                value={location}
                onChange={(e) =>
                  setLocation(e.target.value)
                }
                placeholder="e.g. Bengaluru, Karnataka"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />

              <MapPin className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
            </div>
          </div>

          {/* Terms & Privacy consent: required for BOTH Google and email sign-up (DPDP Act, 2023) */}
          <div
            ref={consentBoxRef}
            className={`p-3 rounded-xl border transition-colors ${
              consentError && !termsAccepted
                ? 'border-rose-300 bg-rose-50'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                id="register-terms-consent"
                checked={termsAccepted}
                onChange={(e) => {
                  setTermsAccepted(e.target.checked);
                  if (e.target.checked) setConsentError(false);
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="leading-relaxed">
                I am 18 years or older and I agree to the{' '}
                <a
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  Terms &amp; Conditions
                </a>{' '}
                and{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  Privacy Policy
                </a>
                , and consent to FindMyJobs processing my personal data to create my
                account and provide job access.{' '}
                <span className="text-rose-500">*</span>
              </span>
            </label>

            {consentError && !termsAccepted && (
              <p className="text-[11px] text-rose-600 mt-1.5 pl-[26px] flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" />
                Please tick this box to continue with Google or email sign-up.
              </p>
            )}

            
          </div>

          {/* Marketing opt-in (optional, unchecked by default, separate from required consent) */}
          <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              id="register-marketing-optin"
              checked={marketingOptIn}
              onChange={(e) => setMarketingOptIn(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              I agree to receive marketing emails and updates from FindMyJobs.{' '}
              <span className="text-slate-400">(Optional)</span>
            </span>
          </label>

          {/* Submit Button */}
          <button
            id="register-submit-btn"
            type="submit"
            disabled={loading || !otpVerified}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold rounded-xl text-sm transition-colors flex items-center justify-center gap-2 shadow-xs mt-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating Account...
              </>
            ) : !otpVerified ? (
              <span>Verify Email to Continue</span>
            ) : !termsAccepted ? (
              <span>Accept Terms to Continue</span>
            ) : (
              <>
                <span>Sign Up & Continue</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Login Link */}
        <p className="text-center text-xs text-slate-500 mt-6">
          Already registered?{' '}

          <button
            onClick={() => navigate('/login')}
            className="text-indigo-600 font-semibold hover:underline"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
};