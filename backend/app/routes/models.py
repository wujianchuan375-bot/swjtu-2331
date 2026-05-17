from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Form
from typing import Optional
from sqlalchemy.orm import Session
import uuid
import os
from app.database import get_db
from app.models import User, Model
from app.schemas import ModelResponse
from app.dependencies import get_current_user
from app.config import settings
import onnxruntime as ort
from pydantic import BaseModel

router = APIRouter(prefix="/api/models", tags=["models"])

def uuid_to_raw(uuid_str: str) -> bytes:
    return uuid.UUID(uuid_str).bytes

def bytes_to_uuid(b: bytes) -> str:
    return b.hex()

class ModelUploadResponse(BaseModel):
    id: str
    name: str
    description: str = None
    version: str
    status: str
    owner_id: str
    owner_name: str = None
    created_at: str

@router.post("/", response_model=ModelUploadResponse)
def upload_model(
    name: str = Form(...),
    version: str = Form(...),
    description: str = Form(None),
    file: UploadFile = File(...),
    predict_script: Optional[UploadFile] = File(None),
    normalization_scale: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not file.filename.endswith(".onnx"):
        raise HTTPException(status_code=400, detail="Only ONNX files are allowed")
    
    if predict_script and not predict_script.filename.endswith(".py"):
        raise HTTPException(status_code=400, detail="Predict script must be a Python file (.py)")
    
    model_id = str(uuid.uuid4())
    model_path = os.path.join(settings.MODEL_STORAGE_PATH, f"{model_id}.onnx")
    
    with open(model_path, "wb") as f:
        f.write(file.file.read())
    
    predict_script_path = None
    if predict_script:
        predict_script_path = os.path.join(settings.MODEL_STORAGE_PATH, f"{model_id}_script.py")
        with open(predict_script_path, "wb") as f:
            f.write(predict_script.file.read())
    
    normalization_scale_path = None
    if normalization_scale:
        ext = os.path.splitext(normalization_scale.filename)[1].lower()
        normalization_scale_path = os.path.join(settings.MODEL_STORAGE_PATH, f"{model_id}_scale{ext}")
        with open(normalization_scale_path, "wb") as f:
            f.write(normalization_scale.file.read())
    
    try:
        session = ort.InferenceSession(model_path)
        input_schema = str([{"name": i.name, "shape": i.shape, "type": i.type} for i in session.get_inputs()])
        output_schema = str([{"name": o.name, "shape": o.shape, "type": o.type} for o in session.get_outputs()])
        status_val = "validated"
    except Exception as e:
        os.remove(model_path)
        if predict_script_path and os.path.exists(predict_script_path):
            os.remove(predict_script_path)
        if normalization_scale_path and os.path.exists(normalization_scale_path):
            os.remove(normalization_scale_path)
        raise HTTPException(status_code=400, detail=f"Invalid ONNX model: {str(e)}")
    
    new_model = Model(
        name=name,
        version=version,
        description=description,
        model_path=model_path,
        predict_script_path=predict_script_path,
        normalization_scale_path=normalization_scale_path,
        input_schema=input_schema,
        output_schema=output_schema,
        status=status_val,
        user_id=current_user.id
    )
    
    db.add(new_model)
    db.commit()
    db.refresh(new_model)
    
    owner_id = bytes_to_uuid(new_model.user_id) if new_model.user_id else ""
    
    return ModelUploadResponse(
        id=bytes_to_uuid(new_model.id),
        name=new_model.name,
        description=new_model.description,
        version=new_model.version,
        status=new_model.status,
        owner_id=owner_id,
        created_at=str(new_model.created_at)
    )

@router.get("/", response_model=list[ModelUploadResponse])
def get_models(
    skip: int = 0,
    limit: int = 10,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    models = db.query(Model).filter(Model.status == "validated").order_by(Model.created_at.desc()).offset(skip).limit(limit).all()
    results = []
    for m in models:
        owner_id = bytes_to_uuid(m.user_id) if m.user_id else ""
        owner = db.query(User).filter(User.id == m.user_id).first()
        owner_name = owner.name if owner else "Unknown"
        results.append(ModelUploadResponse(
            id=bytes_to_uuid(m.id),
            name=m.name,
            description=m.description,
            version=m.version,
            status=m.status,
            owner_id=owner_id,
            owner_name=owner_name,
            created_at=str(m.created_at)
        ))
    return results

@router.get("/{model_id}", response_model=ModelUploadResponse)
def get_model(
    model_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        model_id_bytes = uuid_to_raw(model_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
    
    model = db.query(Model).filter(Model.id == model_id_bytes, Model.status == "validated").first()
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    
    owner_id = bytes_to_uuid(model.user_id) if model.user_id else ""
    owner = db.query(User).filter(User.id == model.user_id).first()
    owner_name = owner.name if owner else "Unknown"
    return ModelUploadResponse(
        id=bytes_to_uuid(model.id),
        name=model.name,
        description=model.description,
        version=model.version,
        status=model.status,
        owner_id=owner_id,
        owner_name=owner_name,
        created_at=str(model.created_at)
    )

@router.delete("/{model_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_model(
    model_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        model_id_bytes = uuid_to_raw(model_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
    
    model = db.query(Model).filter(Model.id == model_id_bytes).first()
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    
    if not model.user_id or model.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="没有删除该模型的权限")
    
    if os.path.exists(model.model_path):
        os.remove(model.model_path)
    
    if model.predict_script_path and os.path.exists(model.predict_script_path):
        os.remove(model.predict_script_path)
    
    if model.normalization_scale_path and os.path.exists(model.normalization_scale_path):
        os.remove(model.normalization_scale_path)
    
    db.delete(model)
    db.commit()
    return None