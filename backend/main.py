from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.database import engine, Base, SessionLocal
from backend.routes import router
from backend.ai_service import sync_db_to_chroma

# Initialize database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="AI Powered Job Matching Board",
    description="A production-ready RAG application matching jobs and candidates",
    version="1.0.0"
)

# CORS Setup for React frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict this to specific origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Startup events hook
@app.on_event("startup")
def on_startup():
    db = SessionLocal()
    try:
        # Sync SQLite jobs to ChromaDB vector database if index is empty
        sync_db_to_chroma(db)
    finally:
        db.close()

# Include REST APIRouter
app.include_router(router, prefix="/api")

@app.get("/")
def read_root():
    return {"message": "AI Powered Job Matching API is running successfully."}
