from pydantic import BaseModel, EmailStr
from typing import Optional, Dict, Any
from datetime import datetime

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserResponse(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: str
    created_at: datetime
    
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

class ModelCreate(BaseModel):
    name: str
    description: Optional[str] = None
    version: str

class ModelResponse(BaseModel):
    id: str
    name: str
    description: Optional[str]
    version: str
    status: str
    owner_id: str
    created_at: datetime
    
    class Config:
        from_attributes = True

class PredictRequest(BaseModel):
    model_id: str
    parameters: Optional[Dict[str, Any]] = None

class PredictResponse(BaseModel):
    task_id: str
    status: str
    created_at: datetime

class PredictResultResponse(BaseModel):
    task_id: str
    model_id: Optional[str] = None
    model_name: str
    status: str
    input_data_path: str
    output_data_path: Optional[str]
    error_message: Optional[str]
    created_at: datetime
    completed_at: Optional[datetime]
    output: Optional[Any] = None
    user_id: Optional[str] = None
    user_name: Optional[str] = None

    class Config:
        from_attributes = True

class UserPredictSummary(BaseModel):
    user_id: str
    user_name: str
    user_email: str
    task_count: int
    last_predict_time: Optional[datetime]