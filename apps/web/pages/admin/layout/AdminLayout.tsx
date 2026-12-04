
import React, { Suspense } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { motion } from 'framer-motion';
import { useAuth } from '../../../AuthContext';
import { PageLoader } from '../../../components/PageLoader';
import { usePortalThemeRoot } from '../../../components/portal/portalTheme';
import '../../../components/portal/portal-theme.css';

const AdminLayout: React.FC = () => {
    const { user, loading } = useAuth();
    const theme = usePortalThemeRoot();
    const { pathname } = useLocation();

    if (loading) return <PageLoader />;

    if (!user || !['super_admin', 'admin', 'institution'].includes(user.role)) {
        return <Navigate to="/login" replace />;
    }

    return (
        <div data-portal-theme={theme} className="flex min-h-screen bg-transparent text-[#121212] font-sans overflow-hidden transition-colors duration-200">
            <style>
                {`
                    .custom-scrollbar::-webkit-scrollbar {
                        width: 4px;
                    }
                    .custom-scrollbar::-webkit-scrollbar-track {
                        background: rgba(255, 255, 255, 0.02);
                    }
                    .custom-scrollbar::-webkit-scrollbar-thumb {
                        background: rgba(31, 138, 76, 0.3);
                        border-radius: 10px;
                    }
                    .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                        background: rgba(31, 138, 76, 0.6);
                    }
                `}
            </style>

            <Sidebar />

            {/* Main Content Area */}
            <main className="flex-grow flex flex-col relative overflow-hidden h-screen">
                {/* Content */}
                <div className="relative z-10 flex-grow overflow-y-auto p-4 md:p-8 custom-scrollbar">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                        className="max-w-[1600px] mx-auto"
                    >
                        <AdminContentWrapper key={pathname}>
                            {/* Pages load lazily: keep the loader inside the content area so the
                                sidebar stays mounted while switching pages. */}
                            <Suspense fallback={<ContentLoader />}>
                                <Outlet />
                            </Suspense>
                        </AdminContentWrapper>
                    </motion.div>
                </div>
            </main>
        </div>
    );
};

export default AdminLayout;

const ContentLoader: React.FC = () => (
    <div role="status" aria-label="Loading" className="flex min-h-[50vh] items-center justify-center">
        <span className="size-6 animate-spin rounded-full border-2 border-[#1F8A4C]/25 border-t-[#1F8A4C]" />
    </div>
);

class AdminContentWrapper extends React.Component<{ children: React.ReactNode }, { hasError: boolean; errorKey: number }> {
    state = { hasError: false, errorKey: 0 };
    static getDerivedStateFromError() { return { hasError: true }; }
    componentDidCatch(error: Error) {
        console.error('[AdminContentError]', error);
    }
    render() {
        if (this.state.hasError) {
            return (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                    <h2 className="text-xl font-bold text-[#121212] mb-2">Page crashed</h2>
                    <p className="text-slate-600 text-sm mb-4">This section encountered an error.</p>
                    <button
                        onClick={() => {
                            this.setState({ hasError: false, errorKey: this.state.errorKey + 1 });
                            window.location.hash = '#/admin/dashboard';
                        }}
                        className="px-4 py-2 bg-[#1F8A4C] hover:bg-[#166B3A] rounded-lg text-sm font-medium text-white transition-colors"
                    >
                        Go to Dashboard
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

