from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import datetime

# --- User Schemas ---
class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    role: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str
    role: str

class UserOut(BaseModel):
    id: int
    email: EmailStr
    role: str
    
    class Config:
        from_attributes = True

# --- Token Schemas ---
class TokenOut(BaseModel):
    token_string: str
    role: str
    email: str

    class Config:
        from_attributes = True

# --- Candidate Profile Schemas ---
class CandidateProfileBase(BaseModel):
    name: str
    skills: Optional[str] = ""
    education: Optional[str] = ""
    project_summaries: Optional[str] = ""
    location_preference: Optional[str] = ""
    role_type_preference: Optional[str] = ""
    domain_interest: Optional[str] = ""
    resume_filename: Optional[str] = ""
    resume_filepath: Optional[str] = ""

class CandidateProfileOut(CandidateProfileBase):
    id: int
    user_id: int

    class Config:
        from_attributes = True

class CandidateProfileUpdate(BaseModel):
    name: Optional[str] = None
    skills: Optional[str] = None
    education: Optional[str] = None
    project_summaries: Optional[str] = None
    location_preference: Optional[str] = None
    role_type_preference: Optional[str] = None
    domain_interest: Optional[str] = None
    resume_filename: Optional[str] = None
    resume_filepath: Optional[str] = None

# --- Job Schemas ---
class JobBase(BaseModel):
    title: str
    description: str
    skills: str
    experience_level: str
    location: str
    status: str = "open"
    owner_id: Optional[int] = None

class JobCreate(JobBase):
    pass

class JobUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    skills: Optional[str] = None
    experience_level: Optional[str] = None
    location: Optional[str] = None
    status: Optional[str] = None

class JobOut(JobBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

# --- Application Schemas ---
class ApplicationCreate(BaseModel):
    job_id: int

class ApplicationStatusUpdate(BaseModel):
    status: str

class ApplicationOut(BaseModel):
    id: int
    job_id: int
    candidate_id: int
    status: str
    applied_at: datetime
    job: JobOut
    candidate_email: str
    candidate_profile: Optional[CandidateProfileBase] = None

    class Config:
        from_attributes = True

# --- AI Match Schemas ---
class MatchQuery(BaseModel):
    query: str

class MatchResult(BaseModel):
    job_id: int
    title: str
    description: str
    skills: str
    match_score: int
    explanation: str
    location: str
    experience_level: str


