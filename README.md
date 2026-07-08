# AI-Powered Job Matching Board

A production-ready, full-stack job board application featuring AI-powered Retrieval-Augmented Generation (RAG) matching for candidates and jobs.

---

## 🚀 Tech Stack

The application is built using lightweight tech stack:

### Backend
* **FastAPI**: Asynchronous web framework for building highly performant APIs.
* **SQLite**: Lightweight, file-based relational database (`jobs.db`) for storing structured relational entities (Users, Profiles, Jobs, Applications, Session Tokens).
* **ChromaDB**: Lightweight, local, persistent vector database (`chroma_db/`) used to store job description embeddings.
* **Google GenAI SDK**: Powered by Google's official `google-genai` library:
  * `gemini-embedding-2`: Used to generate high-dimensional text embeddings of job descriptions and search queries.
  * `gemini-2.5-flash`: Used for semantic matching, evaluation, and structured JSON scoring of candidates against matched jobs.

### Frontend
* **React JS**: Component-driven UI library built with **Vite** for optimized development and bundling.
* **Axios**: Promised-based HTTP client for communication with backend REST endpoints.
* **Lucide React**: Clean, modern vector icon set.
* **Vanilla CSS**: Styled with custom modern CSS for lightweight performance and clean visual transitions.

---

## 🏗️ Architecture Decisions

### 1. Vector Search + LLM Verification (RAG Matching Pipeline)
To ensure highly relevant and explanations-driven match results:
* When a candidate searches for jobs, the query is embedded using `gemini-embedding-2`.
* **ChromaDB** does a vector search (similarity search) to retrieve the top 5 most relevant job matches.
* Those top 5 jobs are loaded from the SQLite database and sent, along with the candidate's profile and search query, to **Gemini 2.5 Flash**.
* Gemini analyzes the semantic relevance, computes a percentage-based match score, and outputs a professional explanation.

### 2. Dual-Layer Resiliency & Keyword Fallback
To ensure the app remains fully functional under high load or rate limits:
* If the Gemini API key is missing or rate limits/quotas are exceeded, the matching pipeline automatically falls back to an **intelligent local keyword overlap algorithm**.
* This fallback calculates a weighted score based on search keyword matches in the job title (60%), description (20%), and skills (20%).

### 3. Startup Database Vector Reconciliation
* On FastAPI server startup, a background synchronization hook (`sync_db_to_chroma`) executes.
* It compares open jobs in SQLite against vectors in ChromaDB, automatically adding missing vectors or removing orphaned vectors (from deleted/closed jobs), ensuring the vector database is always consistent with the main database.

### 4. Database-Backed Opaque Token Session Auth
* Session security uses opaque bearer tokens stored in the SQLite `tokens` table rather than client-signed JWTs. This gives the backend total, instantaneous control over token revocation and session invalidation.

### 5. Multi-Role Account Management
* The database schema stores user roles as a comma-separated string, allowing a single account to seamlessly host multiple roles (e.g., both an `admin` recruiter and a `candidate` job-seeker).

---

## 🛠️ Setup Instructions

### Prerequisites
* **Python 3.10+**
* **Node.js 18+**
* A Google Gemini API Key

---

### Step 1: Configure Environment Variables
Create a `.env` file in the project root:
```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
```

---

### Step 2: Backend Setup
1. Open a terminal in the root directory.
2. Install Python dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```
3. Start the FastAPI development server:
   ```bash
   uvicorn backend.main:app --reload
   ```
The backend API documentation will be available at `http://127.0.0.1:8000/docs`.

---

### Step 3: Frontend Setup
1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Start the Vite React development server:
   ```bash
   npm run dev
   ```
The frontend application will run at `http://localhost:5173`.

---

## 💡 Assumptions Made

1. **Local Persistent Storage**: Both SQLite and ChromaDB store data inside the project directory (`jobs.db` and `chroma_db/`). This configuration assumes the application runs on a single host (e.g., a VPS or local environment) rather than in a stateless serverless framework (e.g., AWS Lambda).
2. **Resume Files**: Uploaded resumes are saved locally to an `uploads/` directory on the server filesystem.
3. **Implicit Candidate Query Profile Separation**: RAG matches job relevance against the candidate's **active search intent query** rather than penalizing candidate's profile skills. This enables candidates to search for jobs outside their current skillset (e.g., transitionary career searches).
