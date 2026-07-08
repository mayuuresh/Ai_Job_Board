import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";

export default function LoginRegister() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("candidate"); // 'candidate' or 'admin'
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      if (isLogin) {
        // Handle Login
        const response = await API.post("/auth/login", { email, password, role });
        const { token_string, role: userRole, email: userEmail } = response.data;
        
        localStorage.setItem("token", token_string);
        localStorage.setItem("role", userRole);
        localStorage.setItem("email", userEmail);

        if (userRole && userRole.split(",").includes("admin")) {
          navigate("/admin");
        } else {
          navigate("/candidate");
        }
      } else {
        // Handle Register
        await API.post("/auth/register", { email, password, role });
        setSuccess("Registration successful! Please log in.");
        setIsLogin(true);
        setPassword("");
      }
    } catch (err) {
      setError(
        err.response?.data?.detail || "An error occurred. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-glass-card">
        <div className="auth-brand">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '10px' }}><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
          <h2>MatchAI</h2>
          <p>AI-Powered Job Matching Pipeline</p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={isLogin ? "auth-tab active" : "auth-tab"}
            onClick={() => {
              setIsLogin(true);
              setError("");
            }}
          >
            Login
          </button>
          <button
            type="button"
            className={!isLogin ? "auth-tab active" : "auth-tab"}
            onClick={() => {
              setIsLogin(false);
              setError("");
            }}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="auth-error">{error}</div>}
          {success && <div className="auth-success">{success}</div>}

          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Select Your Role</label>
            <div className="role-selector">
              <button
                type="button"
                className={role === "candidate" ? "role-btn active" : "role-btn"}
                onClick={() => setRole("candidate")}
              >
                Candidate
              </button>
              <button
                type="button"
                className={role === "admin" ? "role-btn active" : "role-btn"}
                onClick={() => setRole("admin")}
              >
                Company Admin
              </button>
            </div>
          </div>

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? "Processing..." : isLogin ? "Sign In" : "Create Account"}
          </button>
        </form>

        <div className="auth-footer">
          <p>
            {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
            <span
              onClick={() => {
                setIsLogin(!isLogin);
                setError("");
              }}
            >
              {isLogin ? "Sign up now" : "Log in here"}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
