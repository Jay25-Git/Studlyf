import React from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from './brand/Wordmark';

interface AuthLayoutProps {
    children: React.ReactNode;
    branding?: React.ReactNode;
    fullWidth?: boolean;
    title?: React.ReactNode;
    subtitle?: string;
    tags?: string[];
    /** Kept for compatibility with older callers; the new design has one look. */
    creatureVariant?: 'purple' | 'indigo' | 'emerald' | 'amber';
    /** When true, the claim column shrinks and the form column grows (institution signup). */
    wideForm?: boolean;
}

/** Shell for account pages (forgot/reset password, verify email, institution signup) in the "Receipts" design. */
const AuthLayout: React.FC<AuthLayoutProps> = ({
    children,
    branding,
    fullWidth = false,
    title = <>Own your <span className="text-[#1F8A4C]">record.</span></>,
    subtitle = 'Your hackathons, teams, results and certificates in one place.',
    tags = ['Verified skills', 'Real projects', 'Checkable results'],
    wideForm = false,
}) => (
    <div className="rcpt rcpt-grid min-h-screen">
        <header className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-5">
            <Link to="/" className="text-[28px] leading-none text-[#121212]" aria-label="STUDLYF home"><Wordmark /></Link>
            <Link to="/h" className="text-sm font-bold text-[#121212] hover:text-[#1F8A4C]">Hackathons</Link>
        </header>

        {fullWidth ? (
            <main className="mx-auto flex max-w-[1180px] justify-center px-5 pb-16">{children}</main>
        ) : (
            <main
                className={`mx-auto grid max-w-[1180px] items-start gap-10 px-5 pb-16 pt-4 lg:gap-16 lg:pt-10 ${
                    wideForm ? 'lg:grid-cols-[0.8fr_1.4fr]' : 'lg:grid-cols-[1fr_480px]'
                }`}
            >
                {branding ?? (
                    <section className="hidden lg:block lg:pt-10">
                        <span className="rcpt-label">STUDLYF account</span>
                        <h1 className={`mt-5 text-[#121212] ${wideForm ? 'text-[clamp(2.6rem,4.6vw,4rem)]' : 'text-[clamp(3rem,6vw,5.2rem)]'}`}>{title}</h1>
                        <p className="mt-6 max-w-[30em] text-[1.12rem] leading-relaxed text-[#5E5B55]">{subtitle}</p>
                        <div className="mt-8 flex flex-wrap gap-2">
                            {tags.map((tag) => (
                                <span key={tag} className="rounded-full border-[1.5px] border-[#121212] px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#121212]">
                                    {tag}
                                </span>
                            ))}
                        </div>
                    </section>
                )}
                <section className="rcpt-card w-full min-w-0 p-6 sm:p-9 [&>*]:!max-w-none">{children}</section>
            </main>
        )}
    </div>
);

export default AuthLayout;
