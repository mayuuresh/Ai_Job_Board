import React, { useState, useEffect } from "react";
import API from "../api";

export default function CandidateDashboard() {
  const [profile, setProfile] = useState({
    name: "",
    skills: "",
    education: "",
    project_summaries: "",
    location_preference: "",
    role_type_preference: "",
    domain_interest: "",
  });
  const [applications, setApplications] = useState([]);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("profile"); // 'profile' | 'applications'

  useEffect(() => {
    fetchProfileAndApplications();
  }, []);

  const fetchProfileAndApplications = async () => {
    try {
      const profileRes = await API.get("/profile");
      setProfile(profileRes.data);

      const appsRes = await API.get("/applications");
      setApplications(appsRes.data);
    } catch (err) {
      setError("Failed to load candidate dashboard details.");
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await API.put("/profile", profile);
      setProfile(response.data);
      setSuccess("Profile updated successfully!");
      setIsEditing(false);
    } catch (err) {
      setError("Failed to update candidate profile.");
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setProfile((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setError("");
    setSuccess("");
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await API.post("/profile/resume", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setProfile(res.data);
      setSuccess("Resume file uploaded successfully!");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to upload resume file.");
    }
  };

  const handleDownloadResume = async () => {
    try {
      const response = await API.get("/profile/resume", { responseType: "blob" });
      const blob = new Blob([response.data], { type: response.headers["content-type"] });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.setAttribute("download", profile.resume_filename || "resume");
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      setError("Failed to download resume file.");
    }
  };

  return (
    <div className="dashboard-layout">
      {/* Sidebar */}
      <aside className="dashboard-sidebar">
        <div className="sidebar-brand">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>
          <h2>Candidate Space</h2>
        </div>
        <nav className="sidebar-nav">
          <button
            className={activeTab === "profile" ? "nav-link active" : "nav-link"}
            onClick={() => setActiveTab("profile")}
          >
            Candidate Profile
          </button>
          <button
            className={activeTab === "applications" ? "nav-link active" : "nav-link"}
            onClick={() => setActiveTab("applications")}
          >
            Applications Tracking
          </button>
        </nav>
      </aside>

      {/* Main Panel */}
      <main className="dashboard-main">
        {error && <div className="toast toast-error">{error}</div>}
        {success && <div className="toast toast-success">{success}</div>}

        {/* Profile Tab */}
        {activeTab === "profile" && (
          <div className="tab-pane animate-fade-in">
            <div className="tab-header">
              <div>
                <h1 className="page-title">Profile Configuration</h1>
                <p className="page-desc">
                  Keep your skills, projects, and career preferences updated to get highly accurate AI matches.
                </p>
              </div>
              {!isEditing && (
                <button className="btn btn-primary" onClick={() => setIsEditing(true)}>
                  ⚙️ Edit Profile
                </button>
              )}
            </div>

            {/* Resume Attachment Card */}
            <div className="resume-section card mb-2">
              <h3>Resume Document</h3>
              <p className="section-desc">Upload your resume (PDF, Word, or TXT format) for companies to view.</p>
              
              {profile.resume_filename ? (
                <div className="resume-uploaded-box mt-1">
                  <div className="resume-meta">
                    <span className="file-icon">📄</span>
                    <span className="file-name">{profile.resume_filename}</span>
                  </div>
                  <div className="resume-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={handleDownloadResume}
                    >
                      Download Resume
                    </button>
                    <label className="btn btn-sm btn-secondary cursor-pointer">
                      Replace Resume
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.txt"
                        style={{ display: "none" }}
                        onChange={handleResumeUpload}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="resume-upload-zone mt-1">
                  <label className="resume-drag-label">
                    <span className="upload-icon">📤</span>
                    <span>Click here to select a PDF, Word, or TXT file to upload</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.txt"
                      style={{ display: "none" }}
                      onChange={handleResumeUpload}
                    />
                  </label>
                </div>
              )}
            </div>

            {isEditing ? (
              <form onSubmit={handleUpdateProfile} className="profile-form card">
                <div className="form-row">
                  <div className="form-group flex-1">
                    <label htmlFor="name">Full Name</label>
                    <input
                      id="name"
                      name="name"
                      type="text"
                      value={profile.name}
                      onChange={handleInputChange}
                      required
                    />
                  </div>
                  <div className="form-group flex-1">
                    <label htmlFor="education">Education</label>
                    <input
                      id="education"
                      name="education"
                      type="text"
                      placeholder="e.g., B.S. in Computer Science"
                      value={profile.education}
                      onChange={handleInputChange}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="skills">Professional Skills (Comma separated)</label>
                  <input
                    id="skills"
                    name="skills"
                    type="text"
                    placeholder="e.g., Python, SQL, React, Docker"
                    value={profile.skills}
                    onChange={handleInputChange}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="projects">Project Summaries</label>
                  <textarea
                    id="projects"
                    name="project_summaries"
                    rows="4"
                    placeholder="Describe key software products, frameworks used, and responsibilities..."
                    value={profile.project_summaries}
                    onChange={handleInputChange}
                  ></textarea>
                </div>

                <div className="form-row">
                  <div className="form-group flex-1">
                    <label htmlFor="loc-pref">Location Preference</label>
                    <input
                      id="loc-pref"
                      name="location_preference"
                      type="text"
                      placeholder="e.g., Remote, San Francisco, CA"
                      value={profile.location_preference}
                      onChange={handleInputChange}
                    />
                  </div>
                  <div className="form-group flex-1">
                    <label htmlFor="role-pref">Role Type Preference</label>
                    <input
                      id="role-pref"
                      name="role_type_preference"
                      type="text"
                      placeholder="e.g., Full-Time Backend, Contract"
                      value={profile.role_type_preference}
                      onChange={handleInputChange}
                    />
                  </div>
                  <div className="form-group flex-1">
                    <label htmlFor="domain">Domain Interest</label>
                    <input
                      id="domain"
                      name="domain_interest"
                      type="text"
                      placeholder="e.g., Healthcare, FinTech, AI"
                      value={profile.domain_interest}
                      onChange={handleInputChange}
                    />
                  </div>
                </div>

                <div className="form-actions">
                  <button type="submit" className="btn btn-primary" disabled={loading}>
                    {loading ? "Saving..." : "Save Profile Details"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setIsEditing(false);
                      fetchProfileAndApplications();
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="profile-view card">
                <div className="profile-hero">
                  <div className="profile-avatar">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>
                  </div>
                  <div className="profile-hero-info">
                    <h2>{profile.name || "Set your Name"}</h2>
                    <p className="education-text">Education: {profile.education || "Add your education credentials"}</p>
                  </div>
                </div>

                <div className="profile-details-grid">
                  <div className="detail-section">
                    <h3>Professional Skillset</h3>
                    <div className="skills-row mt-1">
                      {profile.skills ? (
                        profile.skills.split(",").map((s, idx) => (
                          <span className="skill-tag" key={idx}>
                            {s.trim()}
                          </span>
                        ))
                      ) : (
                        <p className="no-data-msg">Add skills to help match algorithms find relevant listings.</p>
                      )}
                    </div>
                  </div>

                  <div className="detail-section">
                    <h3>Project Portfolio</h3>
                    <p className="project-text">
                      {profile.project_summaries || "No projects specified yet. Describe your work to enhance RAG matching precision."}
                    </p>
                  </div>

                  <div className="detail-section">
                    <h3>Career Preferences</h3>
                    <div className="preferences-grid mt-1">
                      <div className="pref-item">
                        <span className="pref-label">Location</span>
                        <span className="pref-value">{profile.location_preference || "Anywhere"}</span>
                      </div>
                      <div className="pref-item">
                        <span className="pref-label">Role Type</span>
                        <span className="pref-value">{profile.role_type_preference || "Any"}</span>
                      </div>
                      <div className="pref-item">
                        <span className="pref-label">Domain Interest</span>
                        <span className="pref-value">{profile.domain_interest || "Any industry"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="detail-section">
                    <h3>Resume Document</h3>
                    {profile.resume_filename ? (
                      <div className="resume-uploaded-box mt-1">
                        <div className="resume-meta">
                          <span className="file-icon">📄</span>
                          <span className="file-name">{profile.resume_filename}</span>
                        </div>
                        <div className="resume-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={handleDownloadResume}
                          >
                            Download Resume
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="no-data-msg">No resume document uploaded yet.</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Applications Tab */}
        {activeTab === "applications" && (
          <div className="tab-pane">
            <h1 className="page-title">Applications Status Tracker</h1>
            <p className="page-desc">Monitor your submitted job applications and active interview pipeline.</p>

            <div className="applications-list mt-2">
              {applications.map((app) => (
                <div className="application-card card" key={app.id}>
                  <div className="app-card-header">
                    <div>
                      <h3>{app.job.title}</h3>
                      <p className="app-meta">Location: {app.job.location} | Experience: {app.job.experience_level}</p>
                    </div>
                    <span className={`app-status-badge ${app.status.toLowerCase()}`}>
                      {app.status}
                    </span>
                  </div>
                  <p className="job-desc-snippet">{app.job.description}</p>
                  <div className="skills-row">
                    {app.job.skills.split(",").map((s, idx) => (
                      <span className="skill-tag" key={idx}>
                        {s.trim()}
                      </span>
                    ))}
                  </div>
                  <div className="app-date mt-1">
                    Applied on {new Date(app.applied_at).toLocaleDateString()}
                  </div>
                </div>
              ))}

              {applications.length === 0 && (
                <div className="no-applications card">
                  <div className="empty-icon" style={{ fontSize: '1.2rem', color: '#94a3b8', fontWeight: 'bold' }}>Dashboard</div>
                  <h3>No applications submitted</h3>
                  <p>Browse listings in Job Search to apply and start your search.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
