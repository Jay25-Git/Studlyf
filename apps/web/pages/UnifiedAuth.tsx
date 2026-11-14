import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
const LoginForm = lazy(() => import('../components/LoginForm'));
const SignupForm = lazy(() => import('../components/SignupForm'));

/** Login and signup in the STUDLYF "Receipts" design: a claim on the left, the form on a receipt card. */
const UnifiedAuth: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [isLogin, setIsLogin] = useState(location.pathname === '/login');

    useEffect(() => {
        setIsLogin(location.pathname === '/login');
    }, [location.pathname]);

    const handleToggle = () => {
        const next = !isLogin;
        setIsLogin(next);
        navigate({ pathname: next ? '/login' : '/signup', search: location.search });
    };

    const points = isLogin
        ? ['Your projects and profile', 'Hackathons, teams and results', 'Certificates anyone can verify']
        : ['Register for hackathons in a minute', 'Team up with an invite code', 'Every result comes with a receipt'];

    return (
        <div className="rcpt rcpt-grid min-h-screen">
            <header className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-5">
                <Link to="/" className="font-display text-[28px] leading-none tracking-wide text-[#121212]">STUDLYF</Link>
                <button
                    type="button"
                    onClick={handleToggle}
                    className="rounded-full border-[1.5px] border-[#121212] px-4 py-2 text-sm font-bold text-[#121212] transition-transform hover:-translate-y-px"
                >
                    {isLogin ? 'Create account' : 'Log in'}
                </button>
            </header>

            <main className="mx-auto grid max-w-[1180px] items-start gap-10 px-5 pb-16 pt-4 lg:grid-cols-[1fr_480px] lg:gap-16 lg:pt-10">
                <section className="hidden lg:block lg:pt-10">
                    <span className="rcpt-label">{isLogin ? 'Welcome back' : 'New here'}</span>
                    <h1 className="mt-5 text-[clamp(3rem,6vw,5.2rem)] text-[#121212]">
                        {isLogin ? <>Pick up where<br />you <span className="text-[#1F8A4C]">left off.</span></> : <>Ship it.<br /><span className="text-[#1F8A4C]">Get the receipt.</span></>}
                    </h1>
                    <p className="mt-6 max-w-[30em] text-[1.12rem] leading-relaxed text-[#5E5B55]">
                        {isLogin
                            ? 'Sign in to see your hackathons, your team and every result you have earned.'
                            : 'Judges score the work, not the résumé. Make an account and start building a record people can check.'}
                    </p>
                    <ul className="mt-8 max-w-[26rem] divide-y divide-[rgba(18,18,18,.12)] border-y border-[rgba(18,18,18,.12)]">
                        {points.map((p) => (
                            <li key={p} className="flex items-center justify-between py-3 text-[15px] font-medium text-[#121212]">
                                {p}
                                <span className="font-mono text-xs font-bold text-[#1F8A4C]">✓</span>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="rcpt-card w-full p-6 sm:p-9">
                    <Suspense fallback={<div className="h-80" aria-busy="true" />}>
                        {isLogin ? (
                            <LoginForm onSwitchToSignup={handleToggle} transparent={true} />
                        ) : (
                            <SignupForm onSwitchToLogin={handleToggle} transparent={true} />
                        )}
                    </Suspense>
                </section>
            </main>
        </div>
    );
};

export default UnifiedAuth;
