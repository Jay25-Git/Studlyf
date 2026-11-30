import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, role, loading } = useAuth();
    const location = useLocation();

    if (user) {
        console.log("[PublicRoute] User already logged in. Role:", role);
        
        // Allow reset-password page even for authenticated users
        if (location.pathname === '/reset-password') {
            return <>{children}</>;
        }

        // Deep links (e.g. a hackathon link opened while logged out) return to where they came from.
        // Only same-app paths: "//evil.com" or absolute URLs are ignored.
        const next = new URLSearchParams(location.search).get('next');
        if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/opportunities')) {
            return <Navigate to={next} replace />;
        }

        if (role === 'super_admin' || role === 'admin') {
            return <Navigate to="/admin" replace />;
        }
        if (role === 'recruiter') {
            return <Navigate to="/hire/app" replace />;
        }
        if (role === 'hiring_partner') {
            return <Navigate to="/dashboard/partner" replace />;
        }
        if (role === 'institution') {
            console.log("[PublicRoute] Redirecting Institution to dashboard");
            return <Navigate to="/institution-dashboard" replace />;
        }
        // Builders who are already signed in go to the home page
        return <Navigate to="/" replace />;
    }

    return <>{children}</>;
};

export default PublicRoute;

