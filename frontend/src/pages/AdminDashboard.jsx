import React, { useState, useEffect } from "react";
import API from "../api";

export default function AdminDashboard() {
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  
  // Job Form state
  const [isEditing, setIsEditing] = useState(false);
  const [editingJobId, setEditingJobId] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [skills, setSkills] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [location, setLocation] = useState("");
  const [statusVal, setStatusVal] = useState("open");

  // Filter & Selection
  const [selectedJobId, setSelectedJobId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [activeTab, setActiveTab] = useState("analytics"); // 'analytics' | 'jobs' | 'applications'

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const jobsRes = await API.get("/admin/jobs");
      setJobs(jobsRes.data);

      const appsRes = await API.get("/applications");
      setApplications(appsRes.data);

      const analyticsRes = await API.get("/admin/analytics");
      setAnalytics(analyticsRes.data);
    } catch (err) {
      setError("Failed to fetch dashboard data. Please try again.");
    }
  };

  const resetForm = () => {
    setIsEditing(false);
    setEditingJobId(null);
    setTitle("");
    setDescription("");
    setSkills("");
    setExperienceLevel("");
    setLocation("");
    setStatusVal("open");
  };

  const handleSaveJob = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const payload = {
      title,
      description,
      skills,
      experience_level: experienceLevel,
      location,
      status: statusVal,
    };

    try {
      if (isEditing) {
        await API.put(`/jobs/${editingJobId}`, payload);
        setSuccess("Job listing updated successfully.");
      } else {
        await API.post("/jobs", payload);
        setSuccess("Job listing posted successfully.");
      }
      resetForm();
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to save job listing.");
    }
  };

  const handleEditClick = (job) => {
    setIsEditing(true);
    setEditingJobId(job.id);
    setTitle(job.title);
    setDescription(job.description);
    setSkills(job.skills);
    setExperienceLevel(job.experience_level);
    setLocation(job.location);
    setStatusVal(job.status);
    setActiveTab("jobs");
  };

  const handleDeleteJob = async (jobId) => {
    if (!window.confirm("Are you sure you want to delete this job listing?")) return;
    try {
      await API.delete(`/jobs/${jobId}`);
      setSuccess("Job listing deleted successfully.");
      fetchData();
    } catch (err) {
      setError("Failed to delete job listing.");
    }
  };

  const handleUpdateStatus = async (appId, newStatus) => {
    try {
      await API.put(`/applications/${appId}/status`, { status: newStatus });
      setSuccess(`Application marked as ${newStatus}.`);
      fetchData();
    } catch (err) {
      setError("Failed to update application status.");
    }
  };

  const handleDownloadResume = async (candidateId, filename) => {
    try {
      const response = await API.get(`/profile/resume`, {
        params: { candidate_id: candidateId },
        responseType: "blob",
      });
      const blob = new Blob([response.data], { type: response.headers["content-type"] });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.setAttribute("download", filename || "resume");
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      setError("Failed to download candidate resume.");
    }
  };

  // Filter applications by selected job
  const filteredApps = selectedJobId
    ? applications.filter((app) => app.job_id === parseInt(selectedJobId))
    : applications;

  return (
    <div className="dashboard-layout">
      {/* Sidebar */}
      <aside className="dashboard-sidebar">
        <div className="sidebar-brand">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
          <h2>Admin Console</h2>
        </div>
        <nav className="sidebar-nav">
          <button
            className={activeTab === "analytics" ? "nav-link active" : "nav-link"}
            onClick={() => setActiveTab("analytics")}
          >
            Analytics Overview
          </button>
          <button
            className={activeTab === "jobs" ? "nav-link active" : "nav-link"}
            onClick={() => { setActiveTab("jobs"); resetForm(); }}
          >
            Post & Manage Jobs
          </button>
          <button
            className={activeTab === "applications" ? "nav-link active" : "nav-link"}
            onClick={() => setActiveTab("applications")}
          >
            Applications Inbox
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="dashboard-main">
        {/* Messages */}
        {error && <div className="toast toast-error">{error}</div>}
        {success && <div className="toast toast-success">{success}</div>}

        {/* Analytics Tab */}
        {activeTab === "analytics" && analytics && (
          <div className="tab-pane">
            <h1 className="page-title">Analytics Dashboard</h1>
            <p className="page-desc">Track applicant pipeline metrics, popular jobs, and skills distribution.</p>

            {/* Pipeline Status Cards */}
            <div className="metrics-grid">
              <div className="metric-card bg-indigo">
                <h3>Total Applications</h3>
                <div className="value">{applications.length}</div>
              </div>
              <div className="metric-card bg-teal">
                <h3>Shortlisted Candidates</h3>
                <div className="value">{analytics.pipeline_counts.Shortlisted}</div>
              </div>
              <div className="metric-card bg-red">
                <h3>Rejected Candidates</h3>
                <div className="value">{analytics.pipeline_counts.Rejected}</div>
              </div>
              <div className="metric-card bg-slate">
                <h3>Active Job Openings</h3>
                <div className="value">{jobs.filter((j) => j.status === "open").length}</div>
              </div>
            </div>

            {/* Visual Analytics Sections */}
            <div className="charts-grid">
              {/* Applications per Job Chart */}
              <div className="chart-card">
                <h3>Applications Per Job</h3>
                <div className="custom-bar-chart">
                  {analytics.applications_per_job.map((item, index) => {
                    const maxCount = Math.max(...analytics.applications_per_job.map(i => i.count), 1);
                    const percentage = (item.count / maxCount) * 100;
                    return (
                      <div className="bar-row" key={index}>
                        <span className="bar-label">{item.title}</span>
                        <div className="bar-wrapper">
                          <div className="bar-fill" style={{ width: `${percentage}%` }}></div>
                        </div>
                        <span className="bar-value">{item.count}</span>
                      </div>
                    );
                  })}
                  {analytics.applications_per_job.length === 0 && (
                    <div className="no-data">No jobs posted yet.</div>
                  )}
                </div>
              </div>

              {/* Skills Distribution Chart */}
              <div className="chart-card">
                <h3>Applicant Skills Distribution</h3>
                <div className="custom-bar-chart">
                  {analytics.skill_distribution.slice(0, 7).map((item, index) => {
                    const maxCount = Math.max(...analytics.skill_distribution.map(i => i.count), 1);
                    const percentage = (item.count / maxCount) * 100;
                    return (
                      <div className="bar-row" key={index}>
                        <span className="bar-label">{item.skill}</span>
                        <div className="bar-wrapper">
                          <div className="bar-fill teal" style={{ width: `${percentage}%` }}></div>
                        </div>
                        <span className="bar-value">{item.count}</span>
                      </div>
                    );
                  })}
                  {analytics.skill_distribution.length === 0 && (
                    <div className="no-data">No candidate skills logged yet.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Jobs Tab */}
        {activeTab === "jobs" && (
          <div className="tab-pane">
            <h1 className="page-title">{isEditing ? "Edit Job Listing" : "Create New Job Listing"}</h1>
            <p className="page-desc">Add detailed descriptions, locations, and requirements to generate match recommendations.</p>

            <form onSubmit={handleSaveJob} className="job-editor-form card">
              <div className="form-row">
                <div className="form-group flex-1">
                  <label htmlFor="title">Job Title</label>
                  <input
                    id="title"
                    type="text"
                    placeholder="e.g., Python Backend Engineer"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group flex-1">
                  <label htmlFor="location">Location</label>
                  <input
                    id="location"
                    type="text"
                    placeholder="e.g., San Francisco, CA or Remote"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label htmlFor="experience">Experience Level</label>
                  <input
                    id="experience"
                    type="text"
                    placeholder="e.g., Junior, Mid, Senior"
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group flex-1">
                  <label htmlFor="status">Listing Status</label>
                  <select
                    id="status"
                    value={statusVal}
                    onChange={(e) => setStatusVal(e.target.value)}
                  >
                    <option value="open">🟢 Open / Hiring</option>
                    <option value="closed">🔴 Closed / Filled</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="skills">Required Skills (Comma separated)</label>
                <input
                  id="skills"
                  type="text"
                  placeholder="e.g., Python, FastAPI, PostgreSQL, AWS, Docker"
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="desc">Full Job Description</label>
                <textarea
                  id="desc"
                  rows="4"
                  placeholder="Provide responsibilities, day-to-day operations, and perks..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                ></textarea>
              </div>

              <div className="form-actions">
                <button type="submit" className="btn btn-primary">
                  {isEditing ? "Save Changes" : "Post Job Listing"}
                </button>
                {isEditing && (
                  <button type="button" className="btn btn-outline" onClick={resetForm}>
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <h2 className="section-title mt-2">Active Job Openings ({jobs.length})</h2>
            <div className="jobs-list-grid">
              {jobs.map((job) => (
                <div className="job-admin-card card" key={job.id}>
                  <div className="job-admin-header">
                    <div>
                      <h3>{job.title}</h3>
                      <span className="location-badge">Location: {job.location}</span>
                      <span className="exp-badge">Experience: {job.experience_level}</span>
                    </div>
                    <span className={`status-badge ${job.status}`}>
                      {job.status === "open" ? "Hiring" : "Closed"}
                    </span>
                  </div>
                  <div className="skills-row">
                    {job.skills.split(",").map((s, idx) => (
                      <span className="skill-tag" key={idx}>{s.strip ? s.strip() : s.trim()}</span>
                    ))}
                  </div>
                  <div className="card-actions mt-1">
                    <button className="btn btn-sm btn-outline" onClick={() => handleEditClick(job)}>
                      Edit
                    </button>
                    <button className="btn btn-sm btn-danger" onClick={() => handleDeleteJob(job.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Applications Tab */}
        {activeTab === "applications" && (
          <div className="tab-pane">
            <h1 className="page-title">Candidate Pipeline</h1>
            <p className="page-desc">Select a job listing to view applications, view details, and change status.</p>

            <div className="filter-panel card">
              <label htmlFor="job-filter">Filter by Job Posting:</label>
              <select
                id="job-filter"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
              >
                <option value="">All Job Listings</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({j.location})
                  </option>
                ))}
              </select>
            </div>

            <div className="applications-pipeline mt-2">
              {filteredApps.map((app) => (
                <div className="application-card card" key={app.id}>
                  <div className="app-card-header">
                    <div>
                      <h3>{app.candidate_profile?.name || "Anonymous Candidate"}</h3>
                      <p className="app-meta">Applied to: <strong>{app.job.title}</strong> on {new Date(app.applied_at).toLocaleDateString()}</p>
                    </div>
                    <span className={`app-status-badge ${app.status.toLowerCase()}`}>
                      {app.status}
                    </span>
                  </div>

                  {app.candidate_profile && (
                    <div className="candidate-details-box">
                      <div className="detail-row">
                        <strong>Education:</strong> {app.candidate_profile.education}
                      </div>
                      <div className="detail-row">
                        <strong>Skills:</strong>
                        <div className="skills-row mt-05">
                          {app.candidate_profile.skills.split(",").map((s, idx) => (
                            <span className="skill-tag" key={idx}>{s.trim()}</span>
                          ))}
                        </div>
                      </div>
                      <div className="detail-row">
                        <strong>Project Summaries:</strong>
                        <p>{app.candidate_profile.project_summaries}</p>
                      </div>
                      <div className="detail-row">
                        <strong>Preferences:</strong> Location: {app.candidate_profile.location_preference} | Domain: {app.candidate_profile.domain_interest} | Role Type: {app.candidate_profile.role_type_preference}
                      </div>
                      {app.candidate_profile.resume_filename && (
                        <div className="detail-row mt-05">
                          <strong>Resume:</strong>{" "}
                          <span style={{ marginRight: "10px" }}>
                            {app.candidate_profile.resume_filename}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() =>
                              handleDownloadResume(
                                app.candidate_id,
                                app.candidate_profile.resume_filename
                              )
                            }
                          >
                            Download Resume
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="app-card-actions mt-1">
                    <button
                      className="btn btn-sm btn-success"
                      disabled={app.status === "Shortlisted"}
                      onClick={() => handleUpdateStatus(app.id, "Shortlisted")}
                    >
                      Shortlist
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      disabled={app.status === "Rejected"}
                      onClick={() => handleUpdateStatus(app.id, "Rejected")}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}

              {filteredApps.length === 0 && (
                <div className="no-applications card">
                  <div className="empty-icon" style={{ fontSize: '1.2rem', color: '#94a3b8', fontWeight: 'bold' }}>Inbox</div>
                  <h3>No applications found</h3>
                  <p>When candidates apply to your jobs, they will appear here.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
