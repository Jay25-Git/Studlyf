import React from 'react';
import { motion } from 'framer-motion';

interface AuthCardProps {
    title: string;
    subtitle?: string;
    children: React.ReactNode;
    /** Tailwind max-width class. Defaults to max-w-lg for standard forms.
     *  Pass 'max-w-2xl' or 'max-w-3xl' for institution / wide forms. */
    maxWidth?: string;
    className?: string;
    transparent?: boolean;
}

const AuthCard: React.FC<AuthCardProps> = ({
    title,
    subtitle,
    children,
    maxWidth = 'max-w-lg',
    className = 'w-full',
    transparent = false,
}) => {
    return (
        <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className={[
                'relative rounded-3xl w-full overflow-visible',
                maxWidth,
                // The surrounding layout draws the receipt card, so the form itself stays flat
                transparent ? 'bg-transparent' : 'bg-transparent',
                className,
            ].join(' ')}
        >
            <div className="mb-8">
                <h1 className="text-[2.6rem] leading-none text-[#121212]">
                    {title}
                </h1>
                {subtitle && (
                    <p className="text-[#5E5B55] text-[15px] mt-2">{subtitle}</p>
                )}
            </div>
            {children}
        </motion.div>
    );
};

export default AuthCard;

