import React, { useEffect, useState } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useNavigate } from "react-router-dom";
import LoginRegister from "./pages/LoginRegister";
import AdminDashboard from "./pages/AdminDashboard";
import CandidateDashboard from "./pages/CandidateDashboard";
import JobSearch from "./pages/JobSearch";
import API from "./api";

// Helper component to protect Admin routes
function ProtectedRoute({ children, allowedRole }) {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  // ponytail: split multiple roles by comma
  const roles = role ? role.split(",") : [];
  if (allowedRole && !roles.includes(allowedRole)) {
    // If mismatch, redirect to home/dashboard
    return <Navigate to={roles.includes("admin") ? "/admin" : "/candidate"} replace />;
  }

  return children;
}

// Navigation Layout Wrapper
function Layout({ children }) {
  const navigate = useNavigate();
  const email = localStorage.getItem("email");
  const role = localStorage.getItem("role");

  const handleLogout = () => {
    localStorage.clear();
    navigate("/login");
  };

  // ponytail: split multiple roles by comma
  const roles = role ? role.split(",") : [];

  return (
    <div className="app-wrapper">
      {/* Header bar */}
      <header className="global-header">
        <div className="header-logo-section" onClick={() => navigate("/")}>
          <span className="logo-text">JOB BOARD</span>
        </div>
        
        {/* Navigation links based on role */}
        <nav className="global-nav">
          {roles.includes("candidate") && (
            <>
              <Link to="/candidate" className="nav-item">Profile</Link>
              <Link to="/search" className="nav-item">Find Jobs</Link>
            </>
          )}
          {roles.includes("admin") && (
            <>
              <Link to="/admin" className="nav-item">Admin Console</Link>
            </>
          )}
        </nav>

        {/* User Info & Logout */}
        <div className="header-auth-section">
          <div className="user-badge">
            <span className="role-indicator">
              {roles.includes("admin") && roles.includes("candidate")
                ? "Admin & Candidate"
                : roles.includes("admin")
                ? "Admin"
                : "Candidate"}
            </span>
            <span className="user-email">{email}</span>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      {/* Renders Dashboards & Pages */}
      <div className="page-content-wrapper">{children}</div>
    </div>
  );
}

// Main App Router Component
export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [role, setRole] = useState(localStorage.getItem("role"));

  // Listen to changes in localStorage
  useEffect(() => {
    const handleStorageChange = () => {
      setToken(localStorage.getItem("token"));
      setRole(localStorage.getItem("role"));
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  return (
    <Router>
      <Routes>
        {/* Public Login/Register Page */}
        <Route
          path="/login"
          element={
            token ? (
              <Navigate to={role && role.split(",").includes("admin") ? "/admin" : "/candidate"} replace />
            ) : (
              <LoginRegister />
            )
          }
        />

        {/* Protected Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRole="admin">
              <Layout>
                <AdminDashboard />
              </Layout>
            </ProtectedRoute>
          }
        />

        {/* Protected Candidate Routes */}
        <Route
          path="/candidate"
          element={
            <ProtectedRoute allowedRole="candidate">
              <Layout>
                <CandidateDashboard />
              </Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/search"
          element={
            <ProtectedRoute allowedRole="candidate">
              <Layout>
                <JobSearch />
              </Layout>
            </ProtectedRoute>
          }
        />

        {/* Catch-all redirect */}
        <Route
          path="*"
          element={
            token ? (
              <Navigate to={role && role.split(",").includes("admin") ? "/admin" : "/candidate"} replace />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Routes>
    </Router>
  );
}
