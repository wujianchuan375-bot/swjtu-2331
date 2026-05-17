from fastapi import APIRouter, Depends, HTTPException, File, UploadFile, Form, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import Optional
import uuid
import os
import json
from app.database import get_db
from app.models import User, Model, PredictTask
from app.schemas import PredictResponse, PredictResultResponse, UserPredictSummary
from app.dependencies import get_current_user
from app.config import settings
from app.predict_utils import run_prediction
from datetime import datetime
from pydantic import BaseModel

router = APIRouter(prefix="/api/predict", tags=["predict"])

def uuid_to_raw(uuid_str: str) -> bytes:
    return uuid.UUID(uuid_str).bytes

def bytes_to_uuid(b: bytes) -> str:
    return b.hex()

def build_predict_result(task, db: Session) -> PredictResultResponse:
    model = db.query(Model).filter(Model.id == task.model_id).first()
    model_name = model.name if model else "Unknown"
    user = db.query(User).filter(User.id == task.user_id).first()
    user_name = user.name if user else "Unknown"

    output_data = None
    if task.status == "completed" and task.output_data_path and os.path.exists(task.output_data_path):
        try:
            with open(task.output_data_path, "r", encoding="utf-8") as f:
                output_data = json.load(f)
        except Exception:
            pass

    return PredictResultResponse(
        task_id=bytes_to_uuid(task.id),
        model_id=bytes_to_uuid(task.model_id) if task.model_id else None,
        model_name=model_name,
        status=task.status,
        input_data_path=task.input_data_path,
        output_data_path=task.output_data_path,
        error_message=task.error_message,
        created_at=task.created_at,
        completed_at=task.completed_at,
        output=output_data,
        user_id=bytes_to_uuid(task.user_id),
        user_name=user_name,
    )

@router.get("/users/summary", response_model=list[UserPredictSummary])
def get_users_predict_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    results = db.query(
        PredictTask.user_id,
        func.count(PredictTask.id).label('task_count'),
        func.max(PredictTask.created_at).label('last_predict_time')
    ).group_by(PredictTask.user_id).all()

    summaries = []
    for row in results:
        user = db.query(User).filter(User.id == row.user_id).first()
        if user:
            summaries.append(UserPredictSummary(
                user_id=bytes_to_uuid(user.id),
                user_name=user.name,
                user_email=user.email,
                task_count=row.task_count,
                last_predict_time=row.last_predict_time
            ))

    summaries.sort(key=lambda s: s.last_predict_time or datetime.min, reverse=True)
    return summaries

@router.post("/", response_model=PredictResponse, status_code=status.HTTP_201_CREATED)
def create_predict_task(
    model_id: str = Form(...),
    file: UploadFile = File(...),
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
    
    task_id = str(uuid.uuid4())
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    
    input_filename = f"{task_id}_{file.filename}"
    input_data_path = os.path.join(settings.DATA_STORAGE_PATH, input_filename)
    
    with open(input_data_path, "wb") as f:
        f.write(file.file.read())
    
    output_filename = f"{task_id}_output.json"
    output_data_path = os.path.join(settings.DATA_STORAGE_PATH, output_filename)
    
    new_task = PredictTask(
        id=uuid_to_raw(task_id),
        user_id=current_user.id,
        model_id=model.id,
        input_data_path=input_data_path,
        output_data_path=output_data_path,
        status="queued"
    )
    
    db.add(new_task)
    db.commit()
    db.refresh(new_task)
    
    success, error_msg = run_prediction(
        model.model_path,
        input_data_path,
        output_data_path,
        model.predict_script_path,
        model.normalization_scale_path
    )
    
    if success:
        new_task.status = "completed"
        new_task.completed_at = datetime.now()
    else:
        new_task.status = "failed"
        new_task.error_message = error_msg
        new_task.completed_at = datetime.now()
    
    db.commit()
    
    return PredictResponse(
        task_id=task_id,
        status=new_task.status,
        created_at=new_task.created_at
    )

@router.get("/export")
def export_predict_tasks(
    format: str = "json",
    user_id: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if format not in ["json", "csv"]:
        raise HTTPException(status_code=400, detail="不支持的导出格式，仅支持 json 或 csv")
    
    query = db.query(PredictTask)

    if user_id:
        try:
            user_id_bytes = uuid_to_raw(user_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid UUID format")
        query = query.filter(PredictTask.user_id == user_id_bytes)

    tasks = query.order_by(PredictTask.created_at.desc()).all()
    
    export_data = []
    for task in tasks:
        model = db.query(Model).filter(Model.id == task.model_id).first()
        model_name = model.name if model else "Unknown"
        user = db.query(User).filter(User.id == task.user_id).first()
        user_name = user.name if user else "Unknown"
        
        output_data = None
        if task.status == "completed" and task.output_data_path and os.path.exists(task.output_data_path):
            try:
                with open(task.output_data_path, "r", encoding="utf-8") as f:
                    output_data = json.load(f)
            except Exception:
                pass
        
        task_data = {
            "task_id": bytes_to_uuid(task.id),
            "user_id": bytes_to_uuid(task.user_id),
            "user_name": user_name,
            "model_id": bytes_to_uuid(task.model_id) if task.model_id else None,
            "model_name": model_name,
            "status": task.status,
            "input_data_path": task.input_data_path,
            "output_data_path": task.output_data_path,
            "error_message": task.error_message,
            "created_at": task.created_at.isoformat() if task.created_at else None,
            "completed_at": task.completed_at.isoformat() if task.completed_at else None,
            "output": output_data
        }
        export_data.append(task_data)
    
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    
    if format == "json":
        export_filename = f"predict_history_{timestamp}.json"
        export_path = os.path.join(settings.DATA_STORAGE_PATH, export_filename)
        
        with open(export_path, "w", encoding="utf-8") as f:
            json.dump(export_data, f, ensure_ascii=False, indent=2)
        
        return FileResponse(
            path=export_path,
            filename=export_filename,
            media_type="application/json",
            headers={"Content-Disposition": f"attachment; filename={export_filename}"}
        )
    elif format == "csv":
        import csv
        
        export_filename = f"predict_history_{timestamp}.csv"
        export_path = os.path.join(settings.DATA_STORAGE_PATH, export_filename)
        
        if not export_data:
            fieldnames = ["task_id", "user_id", "user_name", "model_id", "model_name", "status", "input_data_path", "output_data_path", "error_message", "created_at", "completed_at"]
        else:
            fieldnames = list(export_data[0].keys())
            fieldnames.remove("output")
        
        with open(export_path, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            for task_data in export_data:
                row_data = {k: v for k, v in task_data.items() if k != "output"}
                writer.writerow(row_data)
        
        return FileResponse(
            path=export_path,
            filename=export_filename,
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename={export_filename}"}
        )

@router.get("/{task_id}", response_model=PredictResultResponse)
def get_predict_result(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        task_id_bytes = uuid_to_raw(task_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
    
    task = db.query(PredictTask).filter(PredictTask.id == task_id_bytes).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    return build_predict_result(task, db)

@router.get("/")
def get_predict_tasks(
    skip: int = 0,
    limit: int = 20,
    user_id: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(PredictTask)

    if user_id:
        try:
            user_id_bytes = uuid_to_raw(user_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid UUID format")
        query = query.filter(PredictTask.user_id == user_id_bytes)
    else:
        query = query.filter(PredictTask.user_id == current_user.id)
    
    tasks = query.order_by(PredictTask.created_at.desc()).offset(skip).limit(limit).all()
    
    results = [build_predict_result(task, db) for task in tasks]
    return results

@router.delete("/", status_code=status.HTTP_204_NO_CONTENT)
def delete_predict_tasks(
    task_ids: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if task_ids:
        task_id_list = task_ids.split(",")
        for task_id in task_id_list:
            task_id = task_id.strip()
            try:
                task_id_bytes = uuid_to_raw(task_id)
            except ValueError:
                continue
            
            task = db.query(PredictTask).filter(PredictTask.id == task_id_bytes, PredictTask.user_id == current_user.id).first()
            if task:
                if task.input_data_path and os.path.exists(task.input_data_path):
                    os.remove(task.input_data_path)
                if task.output_data_path and os.path.exists(task.output_data_path):
                    os.remove(task.output_data_path)
                db.delete(task)
    else:
        tasks = db.query(PredictTask).filter(PredictTask.user_id == current_user.id).all()
        for task in tasks:
            if task.input_data_path and os.path.exists(task.input_data_path):
                os.remove(task.input_data_path)
            if task.output_data_path and os.path.exists(task.output_data_path):
                os.remove(task.output_data_path)
            db.delete(task)
    
    db.commit()
    return None

@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_predict_task(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        task_id_bytes = uuid_to_raw(task_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
    
    task = db.query(PredictTask).filter(PredictTask.id == task_id_bytes).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    if task.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="没有删除该任务的权限")
    
    if task.input_data_path and os.path.exists(task.input_data_path):
        os.remove(task.input_data_path)
    
    if task.output_data_path and os.path.exists(task.output_data_path):
        os.remove(task.output_data_path)
    
    db.delete(task)
    db.commit()
    
    return None