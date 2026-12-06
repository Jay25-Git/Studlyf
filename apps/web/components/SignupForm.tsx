import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Mail, Lock, User, Phone, Building2, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { API_BASE_URL } from '../apiConfig';
import GoogleSignIn from './GoogleSignIn';
import { useAuth } from '../AuthContext';
import { queueWelcome } from './hello/welcomeQueue';
import AuthCard from './AuthCard';
import TermsOverlay from './TermsOverlay';

interface SignupFormProps {
    onSwitchToLogin: () => void;
    transparent?: boolean;
}

const SignupForm: React.FC<SignupFormProps> = ({ onSwitchToLogin, transparent = false }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { login } = useAuth();

    // Auth State
    const [step, setStep] = useState(1);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('');
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const [institutionName, setInstitutionName] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [agreed, setAgreed] = useState(false);
    const [showTerms, setShowTerms] = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);

    // UI State
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

    const resendLink = async () => {
        setResendState('sending');
        try {
            const r = await fetch(`${API_BASE_URL}/api/auth/resend-verification`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim().toLowerCase() }),
            });
            setResendState(r.ok ? 'sent' : 'error');
        } catch {
            setResendState('error');
        }
    };

    // Cooldown timer
    useEffect(() => {
        if (resendCooldown > 0) {
            const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
            return () => clearTimeout(timer);
        }
    }, [resendCooldown]);

    const getPasswordStrength = (pass: string) => {
        if (!pass) return 0;
        let score = 0;
        if (pass.length >= 8) score++;
        if (/[A-Z]/.test(pass)) score++;
        if (/[0-9]/.test(pass)) score++;
        if (/[^A-Za-z0-9]/.test(pass)) score++;
        return score;
    };

    // Role detection from URL or email context
    const queryParams = new URLSearchParams(location.search);
    let selectedRole = queryParams.get('role') || 'student';

    // Auto-detect judge role if coming from judge invitation
    const nextPath = queryParams.get('next');
    if (nextPath && nextPath.includes('judge-portal') && !selectedRole) {
        selectedRole = 'judge';
    }

    if (!selectedRole && email) {
        if (
            nextPath?.includes('judge-portal') ||
            document.referrer.includes('judge-invitation') ||
            localStorage.getItem('pendingJudgeRole') === 'true'
        ) {
            selectedRole = 'judge';
        }
    }

    const isInstitution = selectedRole === 'institution';
    const isRecruiter = selectedRole === 'recruiter';
    const hasOrg = isInstitution || isRecruiter;

    // Builders, organizers and hiring teams share this form; the switch just sets ?role= (judges arrive by invite)
    const setAccountType = (role: 'student' | 'institution' | 'recruiter') => {
        const q = new URLSearchParams(location.search);
        if (role === 'student') q.delete('role'); else q.set('role', role);
        navigate({ pathname: location.pathname, search: q.toString() ? `?${q}` : '' }, { replace: true });
    };

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!agreed) {
            setError('Please accept Terms & Conditions.');
            return;
        }

        setLoading(true);
        setError('');
        try {
            const strength = getPasswordStrength(password);
            if (strength < 4) {
                setError(
                    'Password is not strong enough. Please include at least 8 characters, an uppercase letter, a number, and a special character.'
                );
                setLoading(false);
                return;
            }

            const signupRes = await fetch(`${API_BASE_URL}/api/auth/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                     email,
                     password,
                     full_name: fullName,
                     phone,
                     role: selectedRole,
                     institution_name: hasOrg ? institutionName : undefined,
                 }),
            });

            if (signupRes.ok) {
                if (selectedRole === 'judge') localStorage.removeItem('pendingJudgeRole');
                // Logging in is blocked until the email is verified, so stay here and say so
                setStep(3);
            } else {
                const raw = await signupRes.text();
                let detail = 'Registration failed.';
                try {
                    const data = JSON.parse(raw);
                    detail = data.detail || data.message || detail;
                } catch {
                    if (raw.trim()) detail = raw;
                }
                setError(detail);
            }
        } catch (err) {
            setError(`System error during registration. ${err instanceof Error ? err.message : ''}`.trim());
        } finally {
            setLoading(false);
        }
    };

    // Shared input / label styles
    const inputBase =
        'w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-100 focus:bg-white focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 transition-all duration-200 outline-none text-gray-900 placeholder-gray-400 text-sm';
    const labelClasses =
        "block text-sm font-medium text-gray-800 mb-1.5";

    // Institution layout: two-column grid on md+
    const fieldGrid = isInstitution ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-4';

    // Card width: wider for institution to prevent cramping
    const cardMaxWidth = isInstitution ? 'max-w-2xl' : 'max-w-lg';

    return (
        <AuthCard
            title={step === 3 ? 'Check your email' : 'Create account'}
            maxWidth={cardMaxWidth}
            transparent={transparent}
        >
            <AnimatePresence mode="wait">
                {step === 1 && (
                    <div className="relative overflow-visible">
                        <AnimatePresence>
                            {showTerms && <TermsOverlay onClose={() => setShowTerms(false)} />}
                        </AnimatePresence>

                        <motion.form
                            key="step1"
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            onSubmit={handleSignup}
                        >
                            {error && (
                                <div className="mb-4 p-3 bg-red-50 text-red-500 text-xs rounded-lg border border-red-100 leading-relaxed">
                                    {error}
                                </div>
                            )}

                            {selectedRole !== 'judge' && (
                                <div className="mb-5" role="radiogroup" aria-label="Account type">
                                    <div className="grid grid-cols-3 gap-2 rounded-2xl border-[1.5px] border-[#121212] bg-white p-1">
                                        {([['student', 'I build', 'Join hackathons, earn proof'], ['institution', 'I host', 'Run hackathons for a college or company'], ['recruiter', 'I hire', 'Find builders by their proof']] as const).map(([role, label, note]) => {
                                            const on = role === 'student' ? !hasOrg : role === selectedRole;
                                            return (
                                                <button key={role} type="button" role="radio" aria-checked={on} onClick={() => setAccountType(role)}
                                                    className={`rounded-xl px-3 py-2.5 text-left transition-colors ${on ? 'bg-[#121212] text-white' : 'text-[#121212] hover:bg-[#F6F4EE]'}`}>
                                                    <span className="block text-sm font-bold">{label}</span>
                                                    <span className={`block text-[11.5px] leading-snug ${on ? 'text-white/70' : 'text-[#5E5B55]'}`}>{note}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {isInstitution && (
                                        <p className="mt-2 text-[12.5px] leading-snug text-[#5E5B55]">
                                            Organizer accounts create and run hackathons. To take part in one yourself, use a separate builder account.
                                        </p>
                                    )}
                                    {isRecruiter && (
                                        <p className="mt-2 text-[12.5px] leading-snug text-[#5E5B55]">
                                            Hiring accounts post jobs and search builders by verified work. Your company name becomes your hiring team.
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* ── Fields grid ── */}
                            <div className={fieldGrid}>
                                {hasOrg && (
                                    <div className="md:col-span-2">
                                        <label className={labelClasses}>{isRecruiter ? 'Company Name' : 'Institution Name'}</label>
                                        <div className="relative">
                                            <Building2 className="absolute left-3 top-3.5 text-gray-300" size={18} />
                                            <input
                                                type="text"
                                                placeholder={isRecruiter ? 'e.g. Acme Robotics' : 'e.g. IIT Delhi'}
                                                className={`${inputBase} pl-10`}
                                                value={institutionName}
                                                onChange={(e) => setInstitutionName(e.target.value)}
                                                required
                                            />
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <label className={labelClasses}>
                                        {isInstitution ? 'Administrator Name' : 'Full Name'}
                                    </label>
                                    <div className="relative">
                                        <User className="absolute left-3 top-3.5 text-gray-300" size={18} />
                                        <input
                                            type="text"
                                            placeholder={isInstitution ? 'Administrator' : 'Shiva'}
                                            className={`${inputBase} pl-10`}
                                            value={fullName}
                                            onChange={(e) => setFullName(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className={labelClasses}>
                                        {isInstitution ? 'Email Address' : 'Student Email'}
                                    </label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-3.5 text-gray-300" size={18} />
                                        <input
                                            type="email"
                                            placeholder={isInstitution ? 'admin@gmail.com' : 'shiva@gmail.com'}
                                            className={`${inputBase} pl-10`}
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>

                                 <div>
                                     <label className={labelClasses}>Phone Number</label>
                                     <div className="relative">
                                         <Phone className="absolute left-3 top-3.5 text-gray-300" size={18} />
                                         <input
                                             type="tel"
                                             placeholder="+91 98765 43210"
                                             className={`${inputBase} pl-10`}
                                             value={phone}
                                             onChange={(e) => setPhone(e.target.value)}
                                             required
                                         />
                                     </div>
                                 </div>

                                 <div className={isInstitution ? 'md:col-span-2' : ''}>
                                    <label className={labelClasses}>Password</label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-3.5 text-gray-300" size={18} />
                                        <input
                                            type={showPassword ? 'text' : 'password'}
                                            placeholder="••••••••"
                                            className={`${inputBase} pl-10 pr-10`}
                                            value={password}
                                            onChange={(e) => {
                                                if (e.target.value.length <= 50) setPassword(e.target.value);
                                            }}
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-3 top-3.5 text-gray-400 hover:text-purple-600"
                                        >
                                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>

                                    {password.length > 0 && (
                                        <div className="mt-2 flex gap-1 px-1">
                                            {[1, 2, 3, 4].map((level) => (
                                                <div
                                                    key={level}
                                                    className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                                                        getPasswordStrength(password) >= level
                                                            ? getPasswordStrength(password) <= 2
                                                                ? 'bg-orange-400'
                                                                : 'bg-green-500'
                                                            : 'bg-gray-100'
                                                    }`}
                                                />
                                            ))}
                                        </div>
                                    )}
                                    <div className="mt-1.5 px-1 text-[9px] text-gray-400 font-medium leading-relaxed flex flex-wrap gap-x-2">
                                        <span className={password.length >= 8 ? 'text-green-500' : ''}>• 8+ chars</span>
                                        <span className={/[A-Z]/.test(password) ? 'text-green-500' : ''}>• Uppercase</span>
                                        <span className={/[0-9]/.test(password) ? 'text-green-500' : ''}>• Number</span>
                                        <span className={/[^A-Za-z0-9]/.test(password) ? 'text-green-500' : ''}>• Special char</span>
                                    </div>
                                </div>
                            </div>

                            {/* ── Terms ── */}
                            <div className="flex flex-row items-center gap-3 mt-4 p-4 rounded-2xl bg-gray-50 border border-gray-100">
                                <input
                                    type="checkbox"
                                    checked={agreed}
                                    onChange={(e) => setAgreed(e.target.checked)}
                                    className="w-5 h-5 min-w-[20px] min-h-[20px] accent-purple-600 cursor-pointer"
                                />
                                <span className="text-[12px] text-gray-600 leading-relaxed">
                                    I agree to the{" "}
                                    <button
                                        type="button"
                                        onClick={() => setShowTerms(true)}
                                        className="text-purple-600 font-semibold hover:underline"
                                    >
                                        Terms & Conditions
                                    </button>
                                </span>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full mt-4 py-4 bg-[#1F8A4C] text-white rounded-xl font-bold text-[15px] text-[11px] hover:bg-purple-700 transition-all shadow-lg shadow-purple-200 flex items-center justify-center gap-2"
                            >
                                {loading ? 'Creating account…' : 'Create account'}
                                <ArrowRight size={16} />
                            </button>
                        </motion.form>
                        {/* Google sign-up creates a builder account (hiring teams and organizers need the form) */}
                        {!hasOrg ? (
                            <GoogleSignIn
                                label="signup_with"
                                onSignedIn={(data) => {
                                    login(data.access_token, data.user);
                                    if (data.user?.first_login) queueWelcome(data.user.full_name || '');
                                    navigate(data.user?.role === 'recruiter' ? '/hire/app' : '/');
                                }}
                            />
                        ) : null}
                    </div>
                )}

                {step === 3 && (
                    <motion.div
                        key="step3"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="text-center py-8"
                    >
                        <div className="w-20 h-20 bg-[#B8F0C8] text-[#157A45] rounded-full flex items-center justify-center mx-auto mb-6">
                            <Mail size={36} />
                        </div>
                        <p className="text-[17px] leading-relaxed text-[#141414]">
                            Your account is created. We sent a verification link to
                        </p>
                        <p className="mt-1 mb-4 font-mono text-[15px] font-bold text-[#141414] break-all">{email.trim().toLowerCase()}</p>
                        <p className="text-[16px] leading-relaxed text-[#4A4741] mb-7">
                            Open it to verify your email, then log in. It can take a minute to arrive, so check your spam folder too.
                        </p>
                        <div className="flex flex-col gap-3">
                            <button type="button" onClick={onSwitchToLogin}
                                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#157A45] bg-[#157A45] text-[16px] font-bold text-white hover:bg-[#0F6337]">
                                I've verified, go to log in <ArrowRight size={18} />
                            </button>
                            <button type="button" onClick={resendLink} disabled={resendState === 'sending' || resendState === 'sent'}
                                className="flex h-12 w-full items-center justify-center rounded-xl border-2 border-[#141414] bg-white text-[15px] font-bold text-[#141414] disabled:opacity-60">
                                {resendState === 'sending' ? 'Sending…' : resendState === 'sent' ? 'New link sent ✓' : 'Resend the link'}
                            </button>
                            {resendState === 'error' && (
                                <p role="alert" className="text-[14px] text-[#D13B29]">Couldn't resend right now. Try again in a minute.</p>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {step < 3 && (
                 <div className="mt-1 pt-1 text-center">
                    <p className="text-sm text-gray-500">
                        Already have an account?{' '}
                        <button
                            onClick={onSwitchToLogin}
                            className="ml-1 font-semibold text-purple-600 hover:text-purple-700 transition-colors"
                        >
                            Sign in
                        </button>
                    </p>
                </div>
            )}
        </AuthCard>
    );
};

export default SignupForm;

