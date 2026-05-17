from sqlalchemy import Column, String, Text, DateTime, ForeignKey, VARCHAR, Integer
from sqlalchemy.dialects.oracle import RAW
from sqlalchemy.orm import relationship
from app.database import Base
import uuid
from datetime import datetime

def generate_uuid():
    return uuid.uuid4().bytes

class User(Base):
    __tablename__ = "USERS"
    
    id = Column("ID", RAW(16), primary_key=True, default=generate_uuid)
    email = Column("EMAIL", VARCHAR(255), unique=True, index=True, nullable=False)
    password_hash = Column("PASSWORD_HASH", VARCHAR(255), nullable=False)
    name = Column("NAME", VARCHAR(100), nullable=False)
    role = Column("ROLE", VARCHAR(20), default="user")
    token_version = Column("TOKEN_VERSION", Integer, default=0)
    created_at = Column("CREATED_AT", DateTime, default=datetime.now)
    updated_at = Column("UPDATED_AT", DateTime, default=datetime.now, onupdate=datetime.now)
    
    models = relationship("Model", back_populates="owner")
    tasks = relationship("PredictTask", back_populates="user")

class Model(Base):
    __tablename__ = "MODELS"
    
    id = Column("ID", RAW(16), primary_key=True, default=generate_uuid)
    user_id = Column("USER_ID", RAW(16), ForeignKey("USERS.ID"), nullable=False)
    name = Column("NAME", VARCHAR(100), nullable=False)
    description = Column("DESCRIPTION", Text)
    version = Column("VERSION", VARCHAR(50), nullable=False)
    model_path = Column("MODEL_PATH", VARCHAR(500), nullable=False)
    predict_script_path = Column("PREDICT_SCRIPT_PATH", VARCHAR(500), nullable=True)
    normalization_scale_path = Column("NORMALIZATION_SCALE_PATH", VARCHAR(500), nullable=True)
    input_schema = Column("INPUT_SCHEMA", Text)
    output_schema = Column("OUTPUT_SCHEMA", Text)
    status = Column("STATUS", VARCHAR(20), default="pending")
    created_at = Column("CREATED_AT", DateTime, default=datetime.now)
    updated_at = Column("UPDATED_AT", DateTime, default=datetime.now, onupdate=datetime.now)
    
    owner = relationship("User", back_populates="models")
    tasks = relationship("PredictTask", back_populates="model")

class PredictTask(Base):
    __tablename__ = "PREDICT_TASKS"
    
    id = Column("ID", RAW(16), primary_key=True, default=generate_uuid)
    user_id = Column("USER_ID", RAW(16), ForeignKey("USERS.ID"), nullable=False)
    model_id = Column("MODEL_ID", RAW(16), ForeignKey("MODELS.ID"), nullable=False)
    input_data_path = Column("INPUT_DATA_PATH", VARCHAR(500), nullable=False)
    output_data_path = Column("OUTPUT_DATA_PATH", VARCHAR(500))
    status = Column("STATUS", VARCHAR(20), default="queued")
    error_message = Column("ERROR_MESSAGE", Text)
    created_at = Column("CREATED_AT", DateTime, default=datetime.now)
    completed_at = Column("COMPLETED_AT", DateTime)
    
    user = relationship("User", back_populates="tasks")
    model = relationship("Model", back_populates="tasks")

class Project(Base):
    __tablename__ = "PROJECTS"
    
    id = Column("ID", RAW(16), primary_key=True, default=generate_uuid)
    user_id = Column("USER_ID", RAW(16), ForeignKey("USERS.ID"), nullable=False)
    name = Column("NAME", VARCHAR(100), nullable=False)
    description = Column("DESCRIPTION", Text)
    file_path = Column("FILE_PATH", VARCHAR(500), nullable=False)
    file_size = Column("FILE_SIZE", VARCHAR(50))
    downloads = Column("DOWNLOADS", Integer, default=0)
    created_at = Column("CREATED_AT", DateTime, default=datetime.now)
    updated_at = Column("UPDATED_AT", DateTime, default=datetime.now, onupdate=datetime.now)
    
    owner = relationship("User")