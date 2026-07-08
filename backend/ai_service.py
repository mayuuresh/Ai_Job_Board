import os
import json
from typing import List, Dict, Any
from sqlalchemy.orm import Session
import chromadb
from google import genai
from google.genai import types
from dotenv import load_dotenv
from backend import models
# Load env variables
load_dotenv()

# Initialize Google GenAI API key and Client
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

genai_client = None
if GEMINI_API_KEY:
    genai_client = genai.Client(api_key=GEMINI_API_KEY)

# Resolve path for persistent ChromaDB relative to the project root
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROMA_PATH = os.path.join(BASE_DIR, "chroma_db")

# Initialize ChromaDB client (local, persistent)
chroma_client = chromadb.PersistentClient(path=CHROMA_PATH)
collection_name = "jobs_collection"

# Create/Get Collection
try:
    collection = chroma_client.create_collection(name=collection_name)
except Exception:
    collection = chroma_client.get_collection(name=collection_name)

def _get_client():
    global genai_client
    if genai_client is None:
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise ValueError("GEMINI_API_KEY not found in environment or .env file.")
        genai_client = genai.Client(api_key=api_key)
    return genai_client

def index_job(job_id: int, title: str, description: str, skills: str):
    """
    Generates embedding for a job using gemini-embedding-2 and stores it in ChromaDB.
    """
    client = _get_client()
    content_text = f"Title: {title}\nDescription: {description}\nRequired Skills: {skills}"
    
    # Generate vector embedding using gemini-embedding-2 model
    response = client.models.embed_content(
        model="gemini-embedding-2",
        contents=content_text
    )
    embedding = response.embeddings[0].values
    
    # Upsert to ChromaDB
    collection.upsert(
        ids=[str(job_id)],
        embeddings=[embedding],
        metadatas=[{
            "job_id": job_id,
            "title": title
        }]
    )

def remove_job_from_index(job_id: int):
    """
    Remove job embedding from ChromaDB when it is deleted.
    """
    try:
        collection.delete(ids=[str(job_id)])
    except Exception as e:
        print(f"Error removing job {job_id} from ChromaDB index: {e}")

def sync_db_to_chroma(db: Session):
    """
    Synchronizes open jobs from SQLite DB to ChromaDB on startup.
    Reconciles missing, outdated, or closed jobs.
    """
    # Import models here to avoid circular imports
    from backend import models
    
    try:
        # Get all ids currently in ChromaDB collection
        existing_ids = set()
        try:
            all_data = collection.get(include=[])
            if all_data and "ids" in all_data:
                existing_ids = set(all_data["ids"])
        except Exception as e:
            print(f"Error getting existing IDs from Chroma: {e}")

        # Fetch all open jobs in SQLite
        open_jobs = db.query(models.Job).filter(models.Job.status == "open").all()
        sqlite_open_job_ids = set(str(job.id) for job in open_jobs)

        # 1. Remove jobs from Chroma that are no longer active/present as open in SQLite
        ids_to_remove = existing_ids - sqlite_open_job_ids
        if ids_to_remove:
            print(f"Removing outdated job IDs from Chroma: {ids_to_remove}")
            try:
                collection.delete(ids=list(ids_to_remove))
            except Exception as e:
                print(f"Error deleting outdated IDs from Chroma: {e}")

        # 2. Add jobs to Chroma that are in SQLite but missing from Chroma
        ids_to_add = sqlite_open_job_ids - existing_ids
        if ids_to_add:
            print(f"Adding new/missing job IDs to Chroma: {ids_to_add}")
            for job in open_jobs:
                if str(job.id) in ids_to_add:
                    try:
                        index_job(job.id, job.title, job.description, job.skills)
                    except Exception as e:
                        print(f"Failed to index job {job.id} during sync: {e}")
                        
        print(f"ChromaDB synchronization complete. Active collection count: {collection.count()}")
    except Exception as e:
        print(f"Failed to perform ChromaDB startup synchronization: {e}")

def match_jobs_rag(
    candidate_query: str,
    candidate_profile_dict: Dict[str, Any],
    db: Session
) -> List[Dict[str, Any]]:
    """
    Matches candidate search query against ChromaDB, pulls top 5 SQLite details,
    and runs gemini-2.5-flash for evaluation and score generation.
    Falls back to a keyword-matching algorithm if the Gemini API/quota limits are exceeded.
    """
    try:
        client = _get_client()
        
        # 1. Generate Query Embedding
        query_response = client.models.embed_content(
            model="gemini-embedding-2",
            contents=candidate_query
        )
        query_embedding = query_response.embeddings[0].values
        
        # 2. Query ChromaDB for top 5 matches
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=5
        )
        
        matched_ids = []
        if results and results.get("ids") and len(results["ids"]) > 0:
            matched_ids = [int(x) for x in results["ids"][0]]
            
        if not matched_ids:
            return []

        jobs_to_evaluate = []
        for j_id in matched_ids:
            job_record = db.query(models.Job).filter(models.Job.id == j_id, models.Job.status == "open").first()
            if job_record:
                jobs_to_evaluate.append({
                    "job_id": job_record.id,
                    "title": job_record.title,
                    "description": job_record.description,
                    "skills": job_record.skills
                })
                
        if not jobs_to_evaluate:
            return []
            
        # 4. Construct prompt and enforce structured JSON response schema
        response_schema = types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "job_id": types.Schema(type=types.Type.INTEGER),
                    "match_score": types.Schema(type=types.Type.INTEGER),
                    "explanation": types.Schema(type=types.Type.STRING),
                },
                required=["job_id", "match_score", "explanation"]
            )
        )
        
        prompt = f"""
You are an expert AI Job Matching Assistant.
Analyze the candidate's natural language query (what they are looking for in a job) against the potential job listings.
Calculate a match_score (from 0 to 100) indicating how well each job listing matches what the candidate is looking for in their search query.
Provide a clear, professional explanation for the score (explaining why the job matches or does not match their search query).

CRITICAL REQUIREMENT: Do NOT penalize the job match score based on the candidate's profile skills or background (provided below as context). The score should strictly reflect how well the job matches what they are currently searching for in their natural language query. For example, if a candidate with python skills searches for "I want a React JavaScript role", React/JavaScript jobs should get high match scores (90%+) and explanations indicating they match their search intent.

Candidate Query (What they are looking for):
"{candidate_query}"

Candidate Profile Details (Context):
{json.dumps(candidate_profile_dict, indent=2)}

Jobs to Evaluate:
{json.dumps(jobs_to_evaluate, indent=2)}

Compute the match details for all jobs in the list and return the output EXACTLY matching the specified JSON schema.
Do not wrap or return anything except the structured JSON array.
"""

        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=response_schema,
                temperature=0.1
            )
        )
        
        # Parse the structured response
        try:
            match_results = json.loads(response.text)
            return match_results
        except json.JSONDecodeError as e:
            print(f"Error parsing RAG model output: {response.text}")
            raise e

    except Exception as api_err:
        print(f"Gemini API matching error: {api_err}. Running keyword fallback matching...")
        # Local keyword match fallback
        try:
            open_jobs = db.query(models.Job).filter(models.Job.status == "open").all()
            import re
            # Normalize punctuation to spaces for robust keyword matching (e.g., ui/ux -> ui ux)
            clean_query = re.sub(r'[^\w\s]', ' ', candidate_query.lower())
            query_words = set(clean_query.split())
            results = []
            
            for job in open_jobs:
                clean_title = re.sub(r'[^\w\s]', ' ', job.title.lower())
                clean_desc = re.sub(r'[^\w\s]', ' ', job.description.lower())
                clean_skills = re.sub(r'[^\w\s]', ' ', job.skills.lower())
                
                title_words = set(clean_title.split())
                desc_words = set(clean_desc.split())
                skills_words = set(clean_skills.split())
                
                # Check overlapping terms
                title_overlap = len(query_words.intersection(title_words)) / max(len(title_words), 1)
                desc_overlap = len(query_words.intersection(desc_words)) / max(len(desc_words), 1)
                skills_overlap = len(query_words.intersection(skills_words)) / max(len(skills_words), 1)
                
                # Calculate composite match score (out of 100)
                # title: 60%, description: 20%, skills: 20%
                raw_score = (title_overlap * 0.6 + desc_overlap * 0.2 + skills_overlap * 0.2)
                score = int(raw_score * 100)
                
                # Give a boost if direct title match terms are in search query
                if query_words.intersection(title_words):
                    score = max(score, 75)
                
                # Fallback min score if there is any overlap
                if score == 0 and query_words.intersection(title_words.union(desc_words).union(skills_words)):
                    score = 25
                
                # Cap and clamp bounds
                score = min(score, 98)
                score = max(score, 5)
                
                explanation = f"Match calculated using local keyword matching (Gemini API limit reached). "
                if score >= 70:
                    explanation += f"Excellent keyword match found for '{job.title}'."
                elif score >= 20:
                    explanation += f"Some query terms match the job requirements."
                else:
                    explanation += f"Low keyword overlap with search query."
                    
                results.append({
                    "job_id": job.id,
                    "match_score": score,
                    "explanation": explanation
                })
            
            results.sort(key=lambda x: x["match_score"], reverse=True)
            return results[:5]
        except Exception as fallback_err:
            print(f"Fallback matching failed: {fallback_err}")
            return []


