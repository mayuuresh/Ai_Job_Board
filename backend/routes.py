from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from collections import Counter
from backend.database import get_db
from backend import models, schemas, auth, ai_service

router = APIRouter()

# ---------------------------------------------------------
# 1. Auth Endpoints
# ---------------------------------------------------------
@router.post("/auth/register", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def register(user_data: schemas.UserRegister, db: Session = Depends(get_db)):
    if user_data.role not in ["admin", "candidate"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role must be either 'admin' or 'candidate'"
        )

    # Check if user already exists
    existing_user = db.query(models.User).filter(models.User.email == user_data.email).first()
    if existing_user:
        if not auth.verify_password(user_data.password, existing_user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A user with this email already exists and password does not match."
            )
        
        roles = [r.strip() for r in existing_user.role.split(",") if r.strip()]
        if user_data.role in roles:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User is already registered with role '{user_data.role}'."
            )
        
        roles.append(user_data.role)
        existing_user.role = ",".join(roles)
        
        # Create profile if candidate role was just added
        if user_data.role == "candidate" and not existing_user.profile:
            profile = models.CandidateProfile(
                user_id=existing_user.id,
                name=user_data.email.split("@")[0].capitalize(),
                skills="",
                education="",
                project_summaries="",
                location_preference="",
                role_type_preference="",
                domain_interest=""
            )
            db.add(profile)
        
        db.commit()
        db.refresh(existing_user)
        return existing_user

    # Create new user
    new_user = models.User(
        email=user_data.email,
        password_hash=auth.get_password_hash(user_data.password),
        role=user_data.role
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # If role is candidate, create an empty CandidateProfile
    if new_user.role == "candidate":
        profile = models.CandidateProfile(
            user_id=new_user.id,
            name=user_data.email.split("@")[0].capitalize(),
            skills="",
            education="",
            project_summaries="",
            location_preference="",
            role_type_preference="",
            domain_interest=""
        )
        db.add(profile)
        db.commit()
        
    return new_user

@router.post("/auth/login", response_model=schemas.TokenOut)
def login(login_data: schemas.UserLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == login_data.email).first()
    if not user or not auth.verify_password(login_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )
    
    user_roles = [r.strip() for r in user.role.split(",") if r.strip()]
    if login_data.role not in user_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This account is not registered under the '{login_data.role}' role."
        )
    
    # Generate Opaque token
    token_str = auth.generate_opaque_token()
    token_record = models.Token(
        token_string=token_str,
        user_id=user.id
    )
    db.add(token_record)
    db.commit()
    
    return schemas.TokenOut(
        token_string=token_str,
        role=login_data.role,
        email=user.email
    )

@router.get("/auth/me")
def get_me(current_user: models.User = Depends(auth.get_current_user), db: Session = Depends(get_db)):
    profile_data = None
    if "candidate" in current_user.role.split(",") and current_user.profile:
        profile_data = {
            "name": current_user.profile.name,
            "skills": current_user.profile.skills,
            "education": current_user.profile.education,
            "project_summaries": current_user.profile.project_summaries,
            "location_preference": current_user.profile.location_preference,
            "role_type_preference": current_user.profile.role_type_preference,
            "domain_interest": current_user.profile.domain_interest,
        }
        
    return {
        "id": current_user.id,
        "email": current_user.email,
        "role": current_user.role,
        "profile": profile_data
    }

# ---------------------------------------------------------
# 2. Job Endpoints
# ---------------------------------------------------------
@router.post("/jobs", response_model=schemas.JobOut, status_code=status.HTTP_201_CREATED)
def create_job(
    job_data: schemas.JobCreate,
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.get_admin_user)
):
    new_job = models.Job(**job_data.model_dump())
    new_job.owner_id = admin.id
    db.add(new_job)
    db.commit()
    db.refresh(new_job)
    
    # Generate vector embedding and index in ChromaDB
    try:
        ai_service.index_job(new_job.id, new_job.title, new_job.description, new_job.skills)
    except Exception as e:
        print(f"Failed to index job in ChromaDB: {e}")
        
    return new_job

@router.put("/jobs/{job_id}", response_model=schemas.JobOut)
def update_job(
    job_id: int,
    job_data: schemas.JobUpdate,
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.get_admin_user)
):
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job listing not found")
    if job.owner_id != admin.id:
        raise HTTPException(status_code=403, detail="Access denied. You do not own this job listing.")
        
    for key, val in job_data.model_dump(exclude_unset=True).items():
        setattr(job, key, val)
        
    db.commit()
    db.refresh(job)
    
    # Update index in ChromaDB
    if job.status == "open":
        try:
            ai_service.index_job(job.id, job.title, job.description, job.skills)
        except Exception as e:
            print(f"Failed to update job index in ChromaDB: {e}")
    else:
        # If job is closed, remove it from searchable vector index
        ai_service.remove_job_from_index(job.id)
        
    return job

@router.delete("/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job(
    job_id: int,
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.get_admin_user)
):
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job listing not found")
    if job.owner_id != admin.id:
        raise HTTPException(status_code=403, detail="Access denied. You do not own this job listing.")
        
    db.delete(job)
    db.commit()
    
    # Remove from ChromaDB index
    ai_service.remove_job_from_index(job_id)
    return None

@router.get("/admin/jobs", response_model=List[schemas.JobOut])
def get_admin_jobs(
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.get_admin_user)
):
    """
    Get all jobs posted by the logged-in admin.
    """
    return db.query(models.Job).filter(models.Job.owner_id == admin.id).order_by(models.Job.created_at.desc()).all()

@router.get("/jobs", response_model=List[schemas.JobOut])
def get_jobs(
    skills: Optional[str] = None,
    location: Optional[str] = None,
    experience_level: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    Get all active jobs with optional filtering.
    """
    query = db.query(models.Job).filter(models.Job.status == "open")
    
    if skills:
        # Match either skills or job title (case-insensitive substring)
        from sqlalchemy import or_
        query = query.filter(
            or_(
                models.Job.skills.ilike(f"%{skills}%"),
                models.Job.title.ilike(f"%{skills}%")
            )
        )
    if location:
        query = query.filter(models.Job.location.ilike(f"%{location}%"))
    if experience_level:
        query = query.filter(models.Job.experience_level.ilike(f"%{experience_level}%"))
        
    return query.order_by(models.Job.created_at.desc()).all()

@router.get("/jobs/{job_id}", response_model=schemas.JobOut)
def get_job_details(job_id: int, db: Session = Depends(get_db)):
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job

# ---------------------------------------------------------
# 3. Candidate Profile Endpoints
# ---------------------------------------------------------
@router.get("/profile", response_model=schemas.CandidateProfileOut)
def get_profile(
    db: Session = Depends(get_db),
    candidate: models.User = Depends(auth.get_candidate_user)
):
    if not candidate.profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return candidate.profile

@router.put("/profile", response_model=schemas.CandidateProfileOut)
def update_profile(
    profile_data: schemas.CandidateProfileUpdate,
    db: Session = Depends(get_db),
    candidate: models.User = Depends(auth.get_candidate_user)
):
    profile = candidate.profile
    if not profile:
        raise HTTPException(status_code=404, detail="Candidate profile not found")
        
    for key, val in profile_data.model_dump(exclude_unset=True).items():
        setattr(profile, key, val)
        
    db.commit()
    db.refresh(profile)
    return profile

# ---------------------------------------------------------
# 4. Job Application Endpoints
# ---------------------------------------------------------
@router.post("/applications", response_model=schemas.ApplicationOut, status_code=status.HTTP_201_CREATED)
def apply_to_job(
    app_data: schemas.ApplicationCreate,
    db: Session = Depends(get_db),
    candidate: models.User = Depends(auth.get_candidate_user)
):
    # Verify job exists and is open
    job = db.query(models.Job).filter(models.Job.id == app_data.job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job listing not found")
    if job.status != "open":
        raise HTTPException(status_code=400, detail="Cannot apply to a closed job listing")
        
    # Check for duplicate application
    existing_app = db.query(models.Application).filter(
        models.Application.job_id == app_data.job_id,
        models.Application.candidate_id == candidate.id
    ).first()
    if existing_app:
        raise HTTPException(status_code=400, detail="You have already applied to this job listing")

    new_app = models.Application(
        job_id=app_data.job_id,
        candidate_id=candidate.id,
        status="Applied"
    )
    db.add(new_app)
    db.commit()
    db.refresh(new_app)
    
    # Custom mapping to include candidate details in response
    return schemas.ApplicationOut(
        id=new_app.id,
        job_id=new_app.job_id,
        candidate_id=new_app.candidate_id,
        status=new_app.status,
        applied_at=new_app.applied_at,
        job=new_app.job,
        candidate_email=candidate.email,
        candidate_profile=schemas.CandidateProfileBase(
            name=candidate.profile.name if candidate.profile else "Candidate",
            skills=candidate.profile.skills if candidate.profile else "",
            education=candidate.profile.education if candidate.profile else "",
            project_summaries=candidate.profile.project_summaries if candidate.profile else "",
            location_preference=candidate.profile.location_preference if candidate.profile else "",
            role_type_preference=candidate.profile.role_type_preference if candidate.profile else "",
            domain_interest=candidate.profile.domain_interest if candidate.profile else "",
            resume_filename=candidate.profile.resume_filename if candidate.profile and candidate.profile.resume_filename else "",
            resume_filepath=candidate.profile.resume_filepath if candidate.profile and candidate.profile.resume_filepath else ""
        )
    )

@router.get("/applications", response_model=List[schemas.ApplicationOut])
def get_applications(
    job_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """
    If admin: get all applications (or filter by job_id).
    If candidate: get only their own applications.
    """
    if "admin" in current_user.role.split(","):
        query = db.query(models.Application).join(models.Job).filter(models.Job.owner_id == current_user.id)
        if job_id:
            query = query.filter(models.Application.job_id == job_id)
        apps = query.order_by(models.Application.applied_at.desc()).all()
    else:
        apps = db.query(models.Application).filter(
            models.Application.candidate_id == current_user.id
        ).order_by(models.Application.applied_at.desc()).all()
        
    out_list = []
    for app in apps:
        candidate_profile = None
        cand_user = db.query(models.User).filter(models.User.id == app.candidate_id).first()
        
        if cand_user and cand_user.profile:
            candidate_profile = schemas.CandidateProfileBase(
                name=cand_user.profile.name,
                skills=cand_user.profile.skills,
                education=cand_user.profile.education,
                project_summaries=cand_user.profile.project_summaries,
                location_preference=cand_user.profile.location_preference,
                role_type_preference=cand_user.profile.role_type_preference,
                domain_interest=cand_user.profile.domain_interest,
                resume_filename=cand_user.profile.resume_filename if cand_user.profile.resume_filename else "",
                resume_filepath=cand_user.profile.resume_filepath if cand_user.profile.resume_filepath else ""
            )
            
        out_list.append(
            schemas.ApplicationOut(
                id=app.id,
                job_id=app.job_id,
                candidate_id=app.candidate_id,
                status=app.status,
                applied_at=app.applied_at,
                job=app.job,
                candidate_email=cand_user.email if cand_user else "unknown",
                candidate_profile=candidate_profile
            )
        )
    return out_list

@router.put("/applications/{application_id}/status", response_model=schemas.ApplicationOut)
def update_application_status(
    application_id: int,
    status_data: schemas.ApplicationStatusUpdate,
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.get_admin_user)
):
    app = db.query(models.Application).filter(models.Application.id == application_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application record not found")
    if app.job.owner_id != admin.id:
        raise HTTPException(status_code=403, detail="Access denied. You do not own the job listing for this application.")
        
    if status_data.status not in ["Applied", "Shortlisted", "Rejected"]:
        raise HTTPException(status_code=400, detail="Invalid application status")
        
    app.status = status_data.status
    db.commit()
    db.refresh(app)
    
    # Map to schema output
    cand_user = db.query(models.User).filter(models.User.id == app.candidate_id).first()
    cand_prof = None
    if cand_user and cand_user.profile:
        cand_prof = schemas.CandidateProfileBase(
            name=cand_user.profile.name,
            skills=cand_user.profile.skills,
            education=cand_user.profile.education,
            project_summaries=cand_user.profile.project_summaries,
            location_preference=cand_user.profile.location_preference,
            role_type_preference=cand_user.profile.role_type_preference,
            domain_interest=cand_user.profile.domain_interest,
            resume_filename=cand_user.profile.resume_filename if cand_user.profile.resume_filename else "",
            resume_filepath=cand_user.profile.resume_filepath if cand_user.profile.resume_filepath else ""
        )
        
    return schemas.ApplicationOut(
        id=app.id,
        job_id=app.job_id,
        candidate_id=app.candidate_id,
        status=app.status,
        applied_at=app.applied_at,
        job=app.job,
        candidate_email=cand_user.email if cand_user else "unknown",
        candidate_profile=cand_prof
    )

# ---------------------------------------------------------
# 5. AI Semantic Matching Endpoint
# ---------------------------------------------------------
@router.post("/jobs/match", response_model=List[schemas.MatchResult])
def semantic_job_matching(
    query_data: schemas.MatchQuery,
    db: Session = Depends(get_db),
    candidate: models.User = Depends(auth.get_candidate_user)
):
    """
    RAG job matching for candidates. Embeds candidate query, gets top 5 vector matches,
    evaluates using gemini-2.5-flash reasoning.
    """
    # Build candidate profile dictionary for LLM context
    profile_dict = {
        "candidate_name": candidate.profile.name if candidate.profile else "Candidate",
        "skills": candidate.profile.skills if candidate.profile else "",
        "education": candidate.profile.education if candidate.profile else "",
        "project_summaries": candidate.profile.project_summaries if candidate.profile else "",
        "location_preference": candidate.profile.location_preference if candidate.profile else "",
        "role_type_preference": candidate.profile.role_type_preference if candidate.profile else "",
        "domain_interest": candidate.profile.domain_interest if candidate.profile else "",
    }
    
    # Run the matching algorithm
    match_list = ai_service.match_jobs_rag(
        candidate_query=query_data.query,
        candidate_profile_dict=profile_dict,
        db=db
    )
    
    # Merge matching scores and explanations with full job SQLite records
    detailed_matches = []
    for item in match_list:
        job_record = db.query(models.Job).filter(models.Job.id == item["job_id"]).first()
        if job_record:
            detailed_matches.append(
                schemas.MatchResult(
                    job_id=job_record.id,
                    title=job_record.title,
                    description=job_record.description,
                    skills=job_record.skills,
                    match_score=item["match_score"],
                    explanation=item["explanation"],
                    location=job_record.location,
                    experience_level=job_record.experience_level
                )
            )
            
    # Filter out poor matches (score < 30) and sort in descending order
    filtered_matches = [m for m in detailed_matches if m.match_score >= 30]
    filtered_matches.sort(key=lambda x: x.match_score, reverse=True)
    return filtered_matches

# ---------------------------------------------------------
# 6. Admin Analytics Endpoint
# ---------------------------------------------------------
@router.get("/admin/analytics")
def get_admin_analytics(
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.get_admin_user)
):
    """
    Analytical widgets details for dashboard:
    1. Applications per job (list of {title: str, count: int})
    2. Skill distribution (skills aggregated across all candidates who have applied)
    3. Pipeline status counts
    """
    # 1. Applications per job (only jobs owned by the admin)
    jobs = db.query(models.Job).filter(models.Job.owner_id == admin.id).all()
    apps_per_job = []
    for job in jobs:
        count = db.query(models.Application).filter(models.Application.job_id == job.id).count()
        apps_per_job.append({"title": job.title, "count": count})
        
    # 2. Skill distribution across applicants for admin's jobs
    applications = db.query(models.Application).join(models.Job).filter(models.Job.owner_id == admin.id).all()
    skills_list = []
    for app in applications:
        cand_user = db.query(models.User).filter(models.User.id == app.candidate_id).first()
        if cand_user and cand_user.profile and cand_user.profile.skills:
            # Split comma separated skills
            applicant_skills = [s.strip() for s in cand_user.profile.skills.split(",") if s.strip()]
            skills_list.extend(applicant_skills)
            
    # Count skills
    skill_counts = Counter(skills_list)
    skill_distribution = [{"skill": k, "count": v} for k, v in skill_counts.items()]
    skill_distribution.sort(key=lambda x: x["count"], reverse=True)
    
    # 3. Pipeline status counts for admin's jobs
    pipeline_counts = {
        "Applied": db.query(models.Application).join(models.Job).filter(models.Job.owner_id == admin.id, models.Application.status == "Applied").count(),
        "Shortlisted": db.query(models.Application).join(models.Job).filter(models.Job.owner_id == admin.id, models.Application.status == "Shortlisted").count(),
        "Rejected": db.query(models.Application).join(models.Job).filter(models.Job.owner_id == admin.id, models.Application.status == "Rejected").count(),
    }
    
    return {
        "applications_per_job": apps_per_job,
        "skill_distribution": skill_distribution,
        "pipeline_counts": pipeline_counts
    }

# ---------------------------------------------------------
# 7. Resume Upload and Download Endpoints
# ---------------------------------------------------------
import os
import shutil
from fastapi.responses import FileResponse
from fastapi import File, UploadFile

UPLOAD_DIR = "./uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("/profile/resume", response_model=schemas.CandidateProfileOut)
def upload_resume(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    candidate: models.User = Depends(auth.get_candidate_user)
):
    """
    Uploads a resume file (PDF, Word, or TXT) and saves it to the candidate profile.
    """
    # Validate extension
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in [".pdf", ".doc", ".docx", ".txt"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Please upload PDF, Word (.doc/.docx), or Text (.txt) files."
        )
        
    saved_filename = f"resume_{candidate.id}{file_ext}"
    file_path = os.path.join(UPLOAD_DIR, saved_filename)
    
    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save resume file on server."
        )
        
    if not candidate.profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidate profile not found."
        )
        
    candidate.profile.resume_filename = file.filename
    candidate.profile.resume_filepath = file_path
    db.commit()
    db.refresh(candidate.profile)
    return candidate.profile

@router.get("/profile/resume")
def download_resume(
    candidate_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """
    Downloads a candidate resume file. Owner and Admins have permission.
    """
    target_user_id = candidate_id if candidate_id is not None else current_user.id
    
    # Check permissions
    if target_user_id != current_user.id and "admin" not in current_user.role.split(","):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Only Admins or the owner can view this resume."
        )
        
    profile = db.query(models.CandidateProfile).filter(models.CandidateProfile.user_id == target_user_id).first()
    if not profile or not profile.resume_filepath or not os.path.exists(profile.resume_filepath):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume file not found."
        )
        
    return FileResponse(
        path=profile.resume_filepath,
        filename=profile.resume_filename,
        media_type="application/octet-stream"
    )


