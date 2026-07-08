import secrets
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from passlib.context import CryptContext
from backend.database import get_db
from backend import models

# Password Hashing Setup
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")
security_bearer = HTTPBearer()

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def generate_opaque_token() -> str:
    return secrets.token_urlsafe(32)

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security_bearer),
    db: Session = Depends(get_db)
) -> models.User:
    """
    Dependency to verify Opaque Bearer Token and return current user.
    """
    token_str = credentials.credentials
    token_record = db.query(models.Token).filter(models.Token.token_string == token_str).first()
    
    if not token_record:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    user = db.query(models.User).filter(models.User.id == token_record.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
        
    return user

def get_admin_user(current_user: models.User = Depends(get_current_user)) -> models.User:
    # ponytail: split by comma to support multiple roles on single account
    if "admin" not in current_user.role.split(","):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: Admin role required",
        )
    return current_user

def get_candidate_user(current_user: models.User = Depends(get_current_user)) -> models.User:
    # ponytail: split by comma to support multiple roles on single account
    if "candidate" not in current_user.role.split(","):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: Candidate role required",
        )
    return current_user
