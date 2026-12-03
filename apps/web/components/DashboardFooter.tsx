import React from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { FooterCubes } from './ui/footer-cubes';
import {
    Mail,
    MessageCircle,
    Instagram
} from 'lucide-react';

interface DashboardFooterProps {
    variant?: 'student' | 'institution';
}

const DashboardFooter: React.FC<DashboardFooterProps> = ({ variant = 'student' }) => {

    const isInstitution = variant === 'institution';

    const institutionLinks = {
        col2: [
            { name: 'Events Management', to: '/institution-dashboard' },
            { name: 'Participants', to: '/institution-dashboard?tab=participants' },
            { name: 'Teams', to: '/institution-dashboard?tab=teams' },
            { name: 'Certificates', to: '/institution-dashboard?tab=certificates' },
            { name: 'Reports', to: '/institution-dashboard?tab=reports' },
        ],
        col3: [
            { name: 'Evaluation', to: '/institution-dashboard?tab=evaluation' },
            { name: 'Judging Panel', to: '/institution-dashboard?tab=judging' },
            { name: 'Leaderboard', to: '/institution-dashboard?tab=leaderboard' },
            { name: 'Submissions', to: '/institution-dashboard?tab=submissions' },
            { name: 'Stages', to: '/institution-dashboard?tab=stages' },
        ],
        col4: [
            { name: 'Institution Settings', to: '/institution-dashboard?tab=settings' },
            { name: 'Branding', to: '/institution-dashboard?tab=branding' },
            { name: 'Team Members', to: '/institution-dashboard?tab=team' },
            { name: 'Notifications', to: '/institution-dashboard?tab=notifications' },
        ],
        col5: [
            { name: 'Documentation', to: '/docs/institution' },
            { name: 'API Access', to: '/institution-dashboard?tab=api' },
            { name: 'Support', to: `mailto:${import.meta.env.VITE_SUPPORT_EMAIL || 'support@studlyf.com'}` },
            { name: 'Help Center', to: '/help' },
        ],
    };

    const studentLinks = {
        col2: [
            { name: 'COURSES', to: '/learn/courses-overview' },
            { name: 'COMPANY MODULES', to: '/learn/company-modules' },
            { name: 'BLOGS', to: '/blog' },
        ],
        col3: [
            { name: 'PORTFOLIO', to: '/job-prep/portfolio' },
            { name: 'RESUME', to: '/job-prep/resume-builder' },
            { name: 'SKILLS ASSIGNMENT', to: '/learn/assessment-intro' },
            { name: 'INTERVIEWS', to: '/job-prep/mock-interview' },
            { name: 'PROJECT', to: '/job-prep/projects' },
        ],
        col4: [
            { name: 'AI TOOLS', to: '/ai-tools' },
        ],
        col5: [
            { name: 'ABOUT APPLICATION', to: '/about' },
            { name: 'CONTACT US', to: 'mailto:support@studlyf.com' },
            { name: 'RESOURCES', to: '/roadmaps' },
        ],
    };

    const links = isInstitution ? institutionLinks : studentLinks;

    return (
        <section className="relative isolate w-full bg-[#F4F1EA] border-t border-[#ECE7DC] py-12 px-4 md:px-10 font-poppins font-medium overflow-hidden">
            <FooterCubes tone="light" />
            {/* Animated Purple Gradient Overlay */}
            <motion.div
                className="absolute inset-0 pointer-events-none opacity-[0.07]"
                animate={{
                    background: [
                        "radial-gradient(circle at 20% 20%, #1F8A4C 0%, transparent 60%)",
                        "radial-gradient(circle at 80% 80%, #1F8A4C 0%, transparent 60%)",
                        "radial-gradient(circle at 20% 20%, #1F8A4C 0%, transparent 60%)"
                    ]
                }}
                transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
            />

            {/* Subtle Floating Particles */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {[...Array(15)].map((_, i) => (
                    <motion.div
                        key={i}
                        className="absolute w-1 h-1 bg-[#7FD3A0] rounded-full opacity-30"
                        initial={{
                            x: Math.random() * 100 + "%",
                            y: Math.random() * 100 + "%",
                            scale: Math.random() * 0.5 + 0.5
                        }}
                        animate={{
                            y: [null, "-25vh"],
                            opacity: [0, 0.6, 0],
                        }}
                        transition={{
                            duration: Math.random() * 6 + 6,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: Math.random() * 5
                        }}
                    />
                ))}
            </div>

            <div className="max-w-7xl mx-auto relative z-10">

                {/* CONTACT CARD */}
                <motion.div
                    id="contact-us"
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.15 }}
                    className="relative backdrop-blur-3xl bg-white border border-[#ECE7DC] rounded-[2.5rem] p-8 md:p-10 shadow-[0_10px_40px_rgba(18, 18, 18,0.06)] overflow-hidden"
                >
                    {/* Glowing Top Border Line */}
                    <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#7FD3A0]/50 to-transparent" />

                    <div className="flex flex-col lg:flex-row items-center justify-between gap-10 lg:gap-14 relative z-10">
                        <div className="flex flex-col items-center">
                            <div className="w-32 h-32 md:w-40 md:h-40 bg-[#F4F1EA] rounded-3xl border border-[#ECE7DC] flex items-center justify-center overflow-hidden shadow-sm group">
                                <img
                                    src="/images-optimized/Eshwar.webp"
                                    alt="Founder"
                                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                                />
                            </div>
                            <span className="mt-3 text-[10px] font-black text-[#5E5B55] uppercase tracking-widest font-poppins">
                                Connect with founder
                            </span>
                        </div>

                        {/* RIGHT SECTION: CONTACT US */}
                        <div className="flex-1 w-full lg:max-w-lg">
                            <div className="flex flex-col items-center lg:items-end text-center lg:text-right space-y-6">
                                <h3 className="text-3xl md:text-5xl font-black text-[#121212] uppercase tracking-tighter font-poppins">
                                    CONTACT US
                                </h3>

                                <motion.div
                                    variants={{
                                        hidden: { opacity: 0 },
                                        show: {
                                            opacity: 1,
                                            transition: {
                                                staggerChildren: 0.2
                                            }
                                        }
                                    }}
                                    initial="hidden"
                                    whileInView="show"
                                    viewport={{ once: true }}
                                    className="flex items-center justify-center lg:justify-end gap-8 md:gap-12 py-2"
                                >
                                    {/* Email Icon */}
                                    <motion.a
                                        variants={{
                                            hidden: { opacity: 0, y: 20 },
                                            show: { opacity: 1, y: 0 }
                                        }}
                                        whileHover={{
                                            scale: 1.15,
                                            y: -5,
                                        }}
                                        whileTap={{ scale: 0.95 }}
                                        href="mailto: saieshwarerelli10@gmail.com"
                                        className="flex flex-col items-center gap-2 group"
                                    >
                                        <div className="w-14 h-14 rounded-full bg-white border border-[#ECE7DC] shadow-sm flex items-center justify-center text-[#1F8A4C] group-hover:bg-[#1F8A4C] group-hover:text-white group-hover:border-[#1F8A4C] transition-all duration-300">
                                            <Mail size={24} />
                                        </div>
                                        <span className="text-[10px] font-bold text-[#5E5B55] uppercase tracking-widest font-poppins">email</span>
                                    </motion.a>

                                    {/* WhatsApp Icon */}
                                    <motion.a
                                        variants={{
                                            hidden: { opacity: 0, y: 20 },
                                            show: { opacity: 1, y: 0 }
                                        }}
                                        whileHover={{
                                            scale: 1.15,
                                            y: -5,
                                        }}
                                        whileTap={{ scale: 0.95 }}
                                        href="https://whatsapp.com/channel/0029VbCHsjAHVvTRqLfOau24/113"
                                        className="flex flex-col items-center gap-2 group"
                                    >
                                        <div className="w-14 h-14 rounded-full bg-white border border-[#ECE7DC] shadow-sm flex items-center justify-center text-[#25D366] group-hover:bg-[#25D366] group-hover:text-white group-hover:border-[#25D366] transition-all duration-300">
                                            <MessageCircle size={24} />
                                        </div>
                                        <span className="text-[10px] font-bold text-[#5E5B55] uppercase tracking-widest font-poppins">whatsapp</span>
                                    </motion.a>

                                    {/* Instagram Icon */}
                                    <motion.a
                                        variants={{
                                            hidden: { opacity: 0, y: 20 },
                                            show: { opacity: 1, y: 0 }
                                        }}
                                        whileHover={{
                                            scale: 1.15,
                                            y: -5,
                                        }}
                                        whileTap={{ scale: 0.95 }}
                                        href="https://www.instagram.com/studlyf.in/"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex flex-col items-center gap-2 group"
                                    >
                                        <div className="w-14 h-14 rounded-full bg-white border border-[#ECE7DC] shadow-sm flex items-center justify-center text-[#E4405F] group-hover:bg-[#E4405F] group-hover:text-white group-hover:border-[#E4405F] transition-all duration-300">
                                            <Instagram size={24} />
                                        </div>
                                        <span className="text-[10px] font-bold text-[#5E5B55] uppercase tracking-widest font-poppins">instagram</span>
                                    </motion.a>
                                </motion.div>

                                <p className="text-[#5E5B55] font-black uppercase tracking-wider text-[9px] md:text-[10px] font-poppins lg:mr-8">
                                    Contact us anytime, we are here to help.
                                </p>
                            </div>
                        </div>
                    </div>
                </motion.div>

                {/* 5-COLUMN FOOTER LINKS SECTION */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    className="grid grid-cols-2 lg:grid-cols-5 gap-8 lg:gap-10 pt-10 mt-10 border-t border-[#ECE7DC]"
                >
                    {/* Column 1: Logo & Slogan */}
                    <div className="col-span-2 lg:col-span-1 flex flex-col items-start space-y-6">
                        <Link to="/" className="relative group/logo block">
                            <div className="absolute inset-0 bg-[#1F8A4C]/20 blur-2xl rounded-3xl opacity-50 group-hover/logo:opacity-100 transition-opacity duration-500" />
                            <div className="relative bg-white px-6 py-3 rounded-2xl border border-[#ECE7DC] shadow-sm transition-all duration-500 hover:scale-[1.03] w-fit overflow-hidden">
                                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,0,0,0.02)_0%,_transparent_75%)]" />
                                <img 
                                    src="/images-optimized/studlyf.webp" 
                                    alt="Studlyf" 
                                    className="h-10 md:h-14 w-auto object-contain relative z-10"
                                />
                            </div>
                        </Link>
                        <p className="text-[#5E5B55] text-sm md:text-base font-poppins leading-relaxed font-semibold">
                            {isInstitution
                                ? 'Empowering institutions with AI-driven tools to manage events, participants, and certifications seamlessly.'
                                : 'Empowering the next generation of engineers with AI-driven career tools and resources.'
                            }
                        </p>
                    </div>

                    {/* Column 2 */}
                    <div className="flex flex-col space-y-5 lg:ml-8">
                        {links.col2.map((item) => (
                            item.name === 'Contact Us' || item.name === 'Support' ? (
                                <a key={item.name} href={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </a>
                            ) : (
                                <Link key={item.name} to={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </Link>
                            )
                        ))}
                    </div>

                    {/* Column 3 */}
                    <div className="flex flex-col space-y-5">
                        {links.col3.map((item) => (
                            item.name === 'Contact Us' || item.name === 'Support' ? (
                                <a key={item.name} href={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </a>
                            ) : (
                                <Link key={item.name} to={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </Link>
                            )
                        ))}
                    </div>

                    {/* Column 4 */}
                    <div className="flex flex-col space-y-5">
                        {links.col4.map((item) => (
                            item.name === 'Contact Us' || item.name === 'Support' ? (
                                <a key={item.name} href={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </a>
                            ) : (
                                <Link key={item.name} to={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </Link>
                            )
                        ))}
                    </div>

                    {/* Column 5 */}
                    <div className="flex flex-col space-y-5">
                        {links.col5.map((item) => (
                            item.name === 'Contact Us' || item.name === 'Support' ? (
                                <a key={item.name} href={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </a>
                            ) : (
                                <Link key={item.name} to={item.to} className="text-[#5E5B55] hover:text-[#1F8A4C] transition-all duration-200 uppercase tracking-wider text-sm md:text-base font-medium font-poppins hover:translate-x-1 w-fit">
                                    {item.name}
                                </Link>
                            )
                        ))}
                    </div>
                </motion.div>

                <div className="text-center pt-16 pb-8">
                    <p className="text-[11px] md:text-[12px] text-slate-400 font-poppins font-bold uppercase tracking-[0.3em]">
                        &copy; {new Date().getFullYear()} Studlyf • All Rights Reserved
                    </p>
                </div>

            </div>
        </section>
    );
};

export default DashboardFooter;

