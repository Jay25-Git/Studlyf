/**
 * Community spotlight on the student dashboard, in the Receipt language: one featured story with a
 * photo, a list of the others beside it, auto-advancing every 5 seconds (paused on hover or focus).
 */
import React, { useEffect, useState } from 'react';
import './talent/dashboard.css';

export interface SpotlightItem {
    id: string;
    title: string;
    description: string;
    image: string | string[];
    type: string;
    cta: string;
    date: string;
    community: string;
    color?: string;
    glow?: string;
}

const SPOTLIGHT_DATA: SpotlightItem[] = [
    {
        id: "event-1",
        title: "Hyderabad’s First Claude Community Campus Experience",
        description: "Partner with us to bring real-world AI workflows, Claude workshops, and campus innovation to your institution. 2-Day immersive experience featuring Claude AI workshops, guided innovation, hands-on building, expert mentorship, certificates, and community exposure.",
        image: "/images-optimized/ad1.webp",
        type: "Campus Workshop",
        cta: "JOIN US",
        date: "Free Participation",
        community: "AI Community Event",
        color: "from-purple-600 to-indigo-600",
        glow: "shadow-purple-500/30"
    },
    {
        id: "event-2",
        title: "STUDLYF × Hackprix Community Partnership",
        description: "Connecting student builders, creators, and innovators with one of the most exciting hackathon ecosystems. Join an ecosystem of hackathons, collaborative projects, networking opportunities, and student innovation communities.",
        image: "/images-optimized/ad2.webp",
        type: "Community Partner",
        cta: "JOIN US",
        date: "Builder Network",
        community: "Hackathon",
        color: "from-blue-600 to-cyan-600",
        glow: "shadow-blue-500/30"
    },
    {
        id: "event-3",
        title: "Building the Future of Student Innovation",
        description: "From hackathons to partnerships, mentorship and product launches — STUDLYF continues building a thriving ecosystem for learners and builders. A growing movement powered by mentors, institutions, builders, startups, and student communities across campuses.",
        image: "/images-optimized/ad3.webp",
        type: "25+ Institutions",
        cta: "JOIN US",
        date: "4K+ Community",
        community: "5+ Hackathons",
        color: "from-emerald-600 to-teal-600",
        glow: "shadow-emerald-500/30"
    },
    {
        id: "event-4",
        title: "Inside the STUDLYF Community",
        description: "Hackathons, workshops, campus collaborations, and builder communities shaping the next generation of innovators. A glimpse into recent hackathons, student communities, mentorship sessions, collaborations, and real-world innovation experiences.",
        image: [
            "/images-optimized/a1.webp",
            "/images-optimized/a2.webp",
            "/images-optimized/a3.webp",
            "/images-optimized/a4.webp"
        ],
        type: "Campus Innovation",
        cta: "JOIN US",
        date: "Hackathons",
        community: "Community Events",
        color: "from-orange-500 to-rose-500",
        glow: "shadow-orange-500/30"
    }
];

const LINKTREE_URL = "https://linktr.ee/STUD_LYF";

export default function AdsCarousel() {
    const items = SPOTLIGHT_DATA;
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        if (paused || items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const t = setInterval(() => setIndex((i) => (i + 1) % items.length), 5000);
        return () => clearInterval(t);
    }, [paused, items.length]);

    if (!items.length) return null;
    const item = items[index];
    const pics = Array.isArray(item.image) ? item.image : [item.image];

    return (
        <div className="dh-spot" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
            <article className="dh-spot-main" key={item.id} aria-live="polite">
                <div className={`dh-spot-pics n${pics.length}`} aria-hidden="true">
                    {pics.map((src) => <img key={src} src={src} alt="" decoding="async" />)}
                </div>
                <div className="dh-spot-body">
                    <div className="flex flex-wrap gap-2">
                        <span className="dh-chip warn">{item.type}</span>
                        <span className="dh-chip dark">{item.community}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <div className="flex flex-wrap items-center gap-4">
                        <a href={LINKTREE_URL} target="_blank" rel="noopener noreferrer" className="r-btn proof sm">Join us <span className="arr">→</span></a>
                        <span className="r-mono opacity-80">{item.date}</span>
                    </div>
                </div>
                {!paused && items.length > 1 && <span className="dh-spot-timer" key={`t${index}`} aria-hidden="true" />}
            </article>
            <ul className="dh-spot-list" aria-label="More from the community">
                {items.map((it, i) => {
                    const thumb = Array.isArray(it.image) ? it.image[0] : it.image;
                    return (
                        <li key={it.id}>
                            <button type="button" className={i === index ? 'on' : ''} aria-current={i === index} onClick={() => setIndex(i)}>
                                <img src={thumb} alt="" loading="lazy" decoding="async" />
                                <span className="min-w-0">
                                    <span className="r-mono text-[#157A45]">{it.type}</span>
                                    <span className="t">{it.title}</span>
                                    <span className="d">{it.date}</span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
