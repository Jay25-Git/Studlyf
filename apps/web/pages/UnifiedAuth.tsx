import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getLenis } from '../components/receipt';
import { RingHero } from '../components/home/RingHero';
import { ProofFlight } from '../components/login/ProofFlight';
import { BeyondScene, ProofTiles, FoundGallery } from '../components/home/AfterScenes';
import { FooterCubes } from '../components/ui/footer-cubes';
import './unified-auth.css';
import { Wordmark } from '../components/brand/Wordmark';
const LoginForm = lazy(() => import('../components/LoginForm'));
const SignupForm = lazy(() => import('../components/SignupForm'));

type Mode = 'login' | 'signup';

/**
 * /login and /signup: the product story first (what STUDLYF is, what it is for, what you get),
 * told as scroll scenes. Sign up / Log in sit at the top left and open the form in a popup.
 * Deep links (?next=…) open the login form straight away so people sent here to sign in aren't slowed down.
 */
const UnifiedAuth: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const routeMode: Mode = location.pathname === '/signup' ? 'signup' : 'login';
    const wantsFormNow = new URLSearchParams(location.search).has('next') || Boolean((location.state as any)?.openAuth);
    const [open, setOpen] = useState<Mode | null>(wantsFormNow ? routeMode : null);

    const show = useCallback((mode: Mode) => {
        setOpen(mode);
        // on /login and /signup the address follows the tab; on the root it stays "/"
        if (location.pathname !== '/' && mode !== routeMode) navigate({ pathname: `/${mode}`, search: location.search }, { replace: true });
    }, [routeMode, navigate, location.search, location.pathname]);

    // keep the popup in step when something else changes the route between /login and /signup
    useEffect(() => { if (location.pathname !== '/') setOpen((cur) => (cur ? routeMode : cur)); }, [routeMode, location.pathname]);

    // page behind the popup stays still; Escape closes it
    useEffect(() => {
        if (!open) return;
        const lenis = getLenis();
        lenis?.stop();
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
        window.addEventListener('keydown', onKey);
        return () => { lenis?.start(); document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
    }, [open]);

    return (
        <div className="la">
            <header className="la-bar">
                <div className="la-bar-in">
                    <Link to="/" className="la-logo" aria-label="STUDLYF home"><Wordmark /></Link>
                    <div className="la-actions">
                        <button type="button" className="la-btn solid" onClick={() => show('signup')}>Sign up</button>
                        <button type="button" className="la-btn" onClick={() => show('login')}>Log in</button>
                    </div>
                </div>
            </header>

            <main>
                <ProofFlight />
                <RingHero onStart={show} />
                <BeyondScene />
                <ProofTiles />
                <FoundGallery onStart={() => show('signup')} />
                <footer className="la-foot">
                    <FooterCubes tone="dark" topColor="#0e0e0e" leftColor="#242424" rightColor="#030303" cellSize={64} amplitude={1.3} glow={0.3} />
                    <span>© {new Date().getFullYear()} STUDLYF</span>
                    <span>Receipts, not résumés</span>
                    <span className="la-foot-links"><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></span>
                </footer>
            </main>

            {open && (
                <div className="la-modal" role="dialog" aria-modal="true" aria-label={open === 'login' ? 'Log in' : 'Create an account'}>
                    <button type="button" className="la-scrim" aria-label="Close" onClick={() => setOpen(null)} />
                    <div className="la-sheet" data-lenis-prevent>
                        <div className="la-sheet-top">
                            <div className="la-tabs" role="tablist">
                                <button role="tab" aria-selected={open === 'login'} className={open === 'login' ? 'on' : ''} onClick={() => show('login')}>Log in</button>
                                <button role="tab" aria-selected={open === 'signup'} className={open === 'signup' ? 'on' : ''} onClick={() => show('signup')}>Sign up</button>
                            </div>
                            <button type="button" className="la-x" aria-label="Close" onClick={() => setOpen(null)}>
                                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                            </button>
                        </div>
                        <div className="rcpt la-form">
                            <Suspense fallback={<div className="h-80" aria-busy="true" />}>
                                {open === 'login'
                                    ? <LoginForm onSwitchToSignup={() => show('signup')} transparent={true} />
                                    : <SignupForm onSwitchToLogin={() => show('login')} transparent={true} />}
                            </Suspense>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default UnifiedAuth;
