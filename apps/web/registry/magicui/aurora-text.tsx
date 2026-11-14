import { motion } from "framer-motion";
import React from "react";

export function AuroraText({
    className,
    children,
}: {
    className?: string;
    children: React.ReactNode;
}) {
    // Determine if the user has provided a custom gradient in the className
    const hasCustomGradient = className?.includes('bg-gradient');
    const gradientClass = hasCustomGradient ? "" : "from-[#1F8A4C] via-[#3B82F6] via-[#166B3A] to-[#1F8A4C]";

    return (
        <span className={`relative inline-flex ${hasCustomGradient ? "" : className}`}>
            <span
                className={`absolute inset-0 z-0 bg-gradient-to-r ${gradientClass} ${hasCustomGradient ? className : ""} bg-clip-text text-transparent`}
                style={{
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    width: "max-content",
                    padding: "1rem 0"
                }}
            >
                {children}
            </span>
            <span className="invisible py-4">{children}</span>
        </span>
    );
}

