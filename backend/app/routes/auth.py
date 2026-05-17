from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import timedelta
from pydantic import BaseModel, EmailStr
from typing import Optional
from app.database import get_db
from app.models import User
from app.dependencies import get_current_user
from app.utils import verify_password, get_password_hash, create_access_token_with_version
from app.config import settings

router = APIRouter(prefix="/api/auth", tags=["auth"])

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    role: str
    created_at: str
    
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

@router.post("/register", response_model=UserResponse)
def register(user: UserCreate, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.email == user.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    hashed_password = get_password_hash(user.password)
    new_user = User(email=user.email, password_hash=hashed_password, name=user.name)
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    user_id = str(new_user.id.hex()) if hasattr(new_user.id, 'hex') else str(new_user.id)
    
    return UserResponse(
        id=user_id,
        email=new_user.email,
        name=new_user.name,
        role=new_user.role,
        created_at=str(new_user.created_at)
    )

@router.post("/login", response_model=Token)
def login(user: LoginRequest, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.email == user.email).first()
    if not db_user or not verify_password(user.password, db_user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    db_user.token_version += 1
    db.commit()
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token_with_version(
        data={"sub": db_user.email},
        token_version=db_user.token_version,
        expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}

@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    user_id = str(current_user.id.hex()) if hasattr(current_user.id, 'hex') else str(current_user.id)
    return UserResponse(
        id=user_id,
        email=current_user.email,
        name=current_user.name,
        role=current_user.role,
        created_at=str(current_user.created_at)
    )

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

@router.post("/change-password", status_code=status.HTTP_200_OK)
def change_password(
    request: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not verify_password(request.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="当前密码不正确")
    
    if len(request.new_password) < 6:
        raise HTTPException(status_code=400, detail="新密码长度至少为6位")
    
    current_user.password_hash = get_password_hash(request.new_password)
    current_user.token_version += 1
    db.commit()
    return {"message": "密码修改成功，请重新登录"}

class DeleteAccountRequest(BaseModel):
    password: str

@router.delete("/delete-account", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    request: DeleteAccountRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not verify_password(request.password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="密码不正确")
    
    from app.models import Model, PredictTask
    import os
    
    models = db.query(Model).filter(Model.user_id == current_user.id).all()
    for model in models:
        if model.model_path and os.path.exists(model.model_path):
            os.remove(model.model_path)
        if model.script_path and os.path.exists(model.script_path):
            os.remove(model.script_path)
        if model.scale_path and os.path.exists(model.scale_path):
            os.remove(model.scale_path)
        db.delete(model)
    
    tasks = db.query(PredictTask).filter(PredictTask.user_id == current_user.id).all()
    for task in tasks:
        if task.input_data_path and os.path.exists(task.input_data_path):
            os.remove(task.input_data_path)
        if task.output_data_path and os.path.exists(task.output_data_path):
            os.remove(task.output_data_path)
        db.delete(task)
    
    db.delete(current_user)
    db.commit()
    return None

def bytes_to_uuid(b: bytes) -> str:
    if b is None:
        return ""
    return b.hex()

@router.get("/users", response_model=list[UserResponse])
def get_users(
    skip: int = 0,
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="只有管理员可以查看用户列表")
    
    users = db.query(User).order_by(User.created_at.desc()).offset(skip).limit(limit).all()
    results = []
    for user in users:
        user_id = bytes_to_uuid(user.id)
        results.append(UserResponse(
            id=user_id,
            email=user.email,
            name=user.name,
            role=user.role,
            created_at=str(user.created_at)
        ))
    return results