import React, { useState, useEffect } from "react";
import API from "../api";

export default function JobSearch() {
  const [keywordJobs, setKeywordJobs] = useState([]);
  const [aiMatches, setAiMatches] = useState([]);
  const [appliedJobIds, setAppliedJobIds] = useState(new Set());
  const [isAiSearch, setIsAiSearch] = useState(true);
  
  // Traditional Filters
  const [skillFilter, setSkillFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [expFilter, setExpFilter] = useState("");

  // AI query
  const [aiQuery, setAiQuery] = useState("Looking for a backend role in healthcare");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedKeywordJob, setSelectedKeywordJob] = useState(null);
  const [selectedAiJob, setSelectedAiJob] = useState(null);

  const selectedJob = isAiSearch ? selectedAiJob : selectedKeywordJob;

  useEffect(() => {
    fetchJobsAndApplications();
  }, []);

  const fetchJobsAndApplications = async () => {
    try {
      const jobsRes = await API.get("/jobs");
      setKeywordJobs(jobsRes.data);
      if (jobsRes.data.length > 0) {
        setSelectedKeywordJob(jobsRes.data[0]);
      }

      const appsRes = await API.get("/applications");
      const ids = new Set(appsRes.data.map((app) => app.job_id));
      setAppliedJobIds(ids);
    } catch (err) {
      setError("Failed to fetch initial listings data.");
    }
  };

  const handleApply = async (jobId) => {
    setError("");
    setSuccess("");
    try {
      await API.post("/applications", { job_id: jobId });
      setSuccess("Application submitted successfully!");
      setAppliedJobIds((prev) => {
        const updated = new Set(prev);
        updated.add(jobId);
        return updated;
      });
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to submit application.");
    }
  };

  const handleKeywordSearch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const res = await API.get("/jobs", {
        params: {
          skills: skillFilter,
          location: locationFilter,
          experience_level: expFilter,
        },
      });
      setKeywordJobs(res.data);
      if (res.data.length > 0) {
        setSelectedKeywordJob(res.data[0]);
      } else {
        setSelectedKeywordJob(null);
      }
    } catch (err) {
      setError("Keyword search failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleAiSearch = async (e) => {
    e.preventDefault();
    if (!aiQuery.trim()) {
      setError("Please describe what you are looking for first.");
      return;
    }
    setLoading(true);
    setError("");
    setSuccess("");
    setAiMatches([]);

    try {
      const res = await API.post("/jobs/match", { query: aiQuery });
      setAiMatches(res.data);
      const positiveMatches = res.data.filter((j) => j.match_score > 0);
      if (positiveMatches.length > 0) {
        setSelectedAiJob(positiveMatches[0]);
      } else {
        setSelectedAiJob(null);
      }
    } catch (err) {
      setError(
        err.response?.data?.detail || "AI matching model encountered an issue."
      );
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (score) => {
    if (score >= 80) return "score-high";   // Green
    if (score >= 50) return "score-medium"; // Orange
    return "score-low";                     // Red
  };

  // ponytail: filter out 0% match scores on the frontend to keep the results clean
  const filteredMatches = aiMatches.filter((job) => job.match_score > 0);

  return (
    <div className="search-page-container">
      {/* Search Header */}
      <div className="search-banner">
        <h1>Discover Your Next Challenge</h1>
        <p>Utilize traditional search filters or describe your career expectations in natural language.</p>
        
        {/* Toggle Mode */}
        <div className="search-mode-toggle">
          <button
            className={isAiSearch ? "toggle-btn active" : "toggle-btn"}
            onClick={() => { setIsAiSearch(true); setError(""); setSuccess(""); }}
          >
            AI-Powered Matching (RAG)
          </button>
          <button
            className={!isAiSearch ? "toggle-btn active" : "toggle-btn"}
            onClick={() => { setIsAiSearch(false); setError(""); setSuccess(""); }}
          >
            Traditional Filters
          </button>
        </div>
      </div>

      <div className="search-main-content">
        {error && <div className="toast toast-error">{error}</div>}
        {success && <div className="toast toast-success">{success}</div>}

        {/* AI RAG Search Interface */}
        {isAiSearch && (
          <div className="ai-search-wrapper">
            <form onSubmit={handleAiSearch} className="ai-search-form card">
              <div className="ai-input-group">
                <textarea
                  placeholder="Describe your ideal role, preferred location, skillset, and domain interest... (e.g. 'I want a Python backend role in a startup that does healthcare in San Francisco')"
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  rows="3"
                  required
                ></textarea>
                <button type="submit" className="ai-search-btn" disabled={loading}>
                  {loading ? "Matching..." : "Find AI Matches"}
                </button>
              </div>
            </form>

            {loading && (
              <div className="ai-loading-container mt-2">
                <div className="pulsing-loader"></div>
                <p>Generating query embeddings and calculating match scores using Gemini RAG pipeline...</p>
              </div>
            )}

            {/* AI Results Split View */}
            {!loading && filteredMatches.length > 0 && (
              <div className="search-results-split">
                {/* Left Column: Job Cards List */}
                <div className="job-cards-list-side">
                  <h2>Matched Jobs ({filteredMatches.length})</h2>
                  <div className="compact-cards-grid mt-1">
                    {filteredMatches.map((job) => {
                      const isApplied = appliedJobIds.has(job.job_id);
                      const isSelected = selectedJob && selectedJob.job_id === job.job_id;
                      return (
                        <div
                          className={`compact-job-card card ${isSelected ? "selected" : ""}`}
                          key={job.job_id}
                          onClick={() => setSelectedAiJob(job)}
                        >
                          <div className="compact-card-header">
                            <div>
                              <h4>{job.title}</h4>
                              <span className="location-badge">Location: {job.location}</span>
                            </div>
                            <div className={`score-badge small ${getScoreColor(job.match_score)}`}>
                              <span className="score-number">{job.match_score}%</span>
                            </div>
                          </div>
                          <div className="compact-card-actions mt-1">
                            <button
                              className="btn btn-primary btn-sm"
                              disabled={isApplied}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleApply(job.job_id);
                              }}
                            >
                              {isApplied ? "Applied" : "Apply"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Job Detail View */}
                {selectedJob && (
                  <div className="job-detail-panel card">
                    <div className="detail-header">
                      <div>
                        <h2>{selectedJob.title}</h2>
                        <div className="detail-badges mt-05">
                          <span className="location-badge">Location: {selectedJob.location}</span>
                          <span className="exp-badge">Experience: {selectedJob.experience_level}</span>
                        </div>
                      </div>
                      <div className={`score-badge large ${getScoreColor(selectedJob.match_score)}`}>
                        <span className="score-number">{selectedJob.match_score}%</span>
                        <span className="score-label">Match</span>
                      </div>
                    </div>

                    {/* Match Meter */}
                    <div className="match-meter-wrapper mt-1">
                      <div
                        className={`match-meter-fill ${getScoreColor(selectedJob.match_score)}`}
                        style={{ width: `${selectedJob.match_score}%` }}
                      ></div>
                    </div>

                    {/* Explanation Area */}
                    <div className="match-explanation-box mt-1">
                      <h4>AI Match Reason:</h4>
                      <p>{selectedJob.explanation}</p>
                    </div>

                    <div className="job-description-box mt-15">
                      <h3>Job Description</h3>
                      <p className="full-desc">{selectedJob.description}</p>
                    </div>

                    <div className="skills-section mt-1">
                      <h4>Required Skills</h4>
                      <div className="skills-row mt-05">
                        {selectedJob.skills.split(",").map((s, idx) => (
                          <span className="skill-tag" key={idx}>{s.trim()}</span>
                        ))}
                      </div>
                    </div>

                    <div className="detail-actions mt-2">
                      <button
                        className="btn btn-primary btn-block"
                        disabled={appliedJobIds.has(selectedJob.job_id)}
                        onClick={() => handleApply(selectedJob.job_id)}
                      >
                        {appliedJobIds.has(selectedJob.job_id) ? "Already Applied" : "Apply to Listing"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!loading && filteredMatches.length === 0 && (
              <div className="empty-search mt-2 card">
                <div className="empty-icon" style={{ fontSize: '1.2rem', color: '#6366f1', fontWeight: 'bold' }}>AI</div>
                {aiMatches.length > 0 ? (
                  <>
                    <h3>No Matches Found</h3>
                    <p>No job listings match your query with a positive score. Try adjusting your query or describing your skills differently.</p>
                  </>
                ) : (
                  <>
                    <h3>Ask MatchAI</h3>
                    <p>Describe your qualifications and ideal target role to trigger our semantic vector database lookup.</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Traditional Search Interface */}
        {!isAiSearch && (
          <div className="traditional-search-wrapper">
            <form onSubmit={handleKeywordSearch} className="filters-form card">
              <div className="filters-grid">
                <div className="form-group">
                  <label htmlFor="skill-in">Required Skills</label>
                  <input
                    id="skill-in"
                    type="text"
                    placeholder="e.g. Python, React"
                    value={skillFilter}
                    onChange={(e) => setSkillFilter(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="loc-in">Location</label>
                  <input
                    id="loc-in"
                    type="text"
                    placeholder="e.g. Remote, San Francisco"
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="exp-in">Experience Level</label>
                  <input
                    id="exp-in"
                    type="text"
                    placeholder="e.g. Senior, Mid"
                    value={expFilter}
                    onChange={(e) => setExpFilter(e.target.value)}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary mt-1" disabled={loading}>
                {loading ? "Searching..." : "Apply Filters"}
              </button>
            </form>

            {/* Keyword Results Split View */}
            {!loading && keywordJobs.length > 0 && (
              <div className="search-results-split">
                {/* Left Column: Job Cards List */}
                <div className="job-cards-list-side">
                  <h2>Available Jobs ({keywordJobs.length})</h2>
                  <div className="compact-cards-grid mt-1">
                    {keywordJobs.map((job) => {
                      const isApplied = appliedJobIds.has(job.id);
                      const isSelected = selectedJob && selectedJob.id === job.id;
                      return (
                        <div
                          className={`compact-job-card card ${isSelected ? "selected" : ""}`}
                          key={job.id}
                          onClick={() => setSelectedKeywordJob(job)}
                        >
                          <div className="compact-card-header">
                            <div>
                              <h4>{job.title}</h4>
                              <span className="location-badge">Location: {job.location}</span>
                            </div>
                          </div>
                          <div className="compact-card-actions mt-1">
                            <button
                              className="btn btn-primary btn-sm"
                              disabled={isApplied}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleApply(job.id);
                              }}
                            >
                              {isApplied ? "Applied" : "Apply"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Job Detail View */}
                {selectedJob && (
                  <div className="job-detail-panel card">
                    <div className="detail-header">
                      <div>
                        <h2>{selectedJob.title}</h2>
                        <div className="detail-badges mt-05">
                          <span className="location-badge">Location: {selectedJob.location}</span>
                          <span className="exp-badge">Experience: {selectedJob.experience_level}</span>
                        </div>
                      </div>
                    </div>

                    <div className="job-description-box mt-2">
                      <h3>Job Description</h3>
                      <p className="full-desc">{selectedJob.description}</p>
                    </div>

                    <div className="skills-section mt-1">
                      <h4>Required Skills</h4>
                      <div className="skills-row mt-05">
                        {selectedJob.skills.split(",").map((s, idx) => (
                          <span className="skill-tag" key={idx}>{s.trim()}</span>
                        ))}
                      </div>
                    </div>

                    <div className="detail-actions mt-2">
                      <button
                        className="btn btn-primary btn-block"
                        disabled={appliedJobIds.has(selectedJob.id)}
                        onClick={() => handleApply(selectedJob.id)}
                      >
                        {appliedJobIds.has(selectedJob.id) ? "Already Applied" : "Apply to Listing"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!loading && keywordJobs.length === 0 && (
              <div className="empty-search mt-2 card">
                <div className="empty-icon" style={{ fontSize: '1.2rem', color: '#94a3b8', fontWeight: 'bold' }}>Search</div>
                <h3>No jobs match your filters</h3>
                <p>Try broadening your location or skills filters to discover more open positions.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
