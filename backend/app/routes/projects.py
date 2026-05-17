from fastapi import APIRouter, Depends, HTTPException, File, UploadFile, Form, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Project, User
from app.dependencies import get_current_user
from app.config import settings
import os
import uuid

router = APIRouter(prefix="/api/projects", tags=["projects"])

PROJECTS_DIR = "data/projects"
os.makedirs(PROJECTS_DIR, exist_ok=True)

def uuid_to_raw(uuid_str: str) -> bytes:
    return uuid.UUID(uuid_str).bytes

def bytes_to_uuid(b: bytes) -> str:
    if b is None:
        return ""
    return b.hex()

@router.post("/", status_code=status.HTTP_201_CREATED)
def upload_project(
    name: str = Form(...),
    description: str = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not file.filename.endswith(('.zip', '.rar', '.7z', '.tar.gz')):
        raise HTTPException(status_code=400, detail="只支持 zip、rar、7z、tar.gz 格式的压缩包")
    
    file_ext = os.path.splitext(file.filename)[1]
    file_uuid = str(uuid.uuid4())
    file_path = os.path.join(PROJECTS_DIR, f"{file_uuid}{file_ext}")
    
    try:
        content = file.file.read()
        file_size = len(content)
        
        if file_size > settings.MAX_UPLOAD_SIZE:
            raise HTTPException(status_code=400, detail=f"文件大小超过限制 (最大 {settings.MAX_UPLOAD_SIZE / (1024 * 1024):.0f}MB)")
        
        with open(file_path, "wb") as buffer:
            buffer.write(content)
    except Exception as e:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"文件上传失败: {str(e)}")
    
    file_size_str = f"{file_size / (1024 * 1024):.2f} MB" if file_size > 1024 * 1024 else f"{file_size / 1024:.2f} KB"
    
    new_project = Project(
        name=name,
        description=description,
        file_path=file_path,
        file_size=file_size_str,
        user_id=current_user.id
    )
    
    db.add(new_project)
    db.commit()
    db.refresh(new_project)
    
    return {
        "id": bytes_to_uuid(new_project.id),
        "name": new_project.name,
        "description": new_project.description,
        "file_size": new_project.file_size,
        "downloads": new_project.downloads,
        "created_at": str(new_project.created_at),
        "owner_name": current_user.name
    }

@router.get("/")
def get_projects(
    skip: int = 0,
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    projects = db.query(Project).order_by(Project.created_at.desc()).offset(skip).limit(limit).all()
    
    results = []
    for project in projects:
        owner = db.query(User).filter(User.id == project.user_id).first()
        results.append({
            "id": bytes_to_uuid(project.id),
            "name": project.name,
            "description": project.description,
            "file_size": project.file_size,
            "downloads": project.downloads,
            "created_at": str(project.created_at),
            "owner_name": owner.name if owner else "Unknown"
        })
    
    return results

@router.get("/download/{project_id}")
def download_project(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        project_id_bytes = uuid_to_raw(project_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid project ID format")
    
    project = db.query(Project).filter(Project.id == project_id_bytes).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    if not os.path.exists(project.file_path):
        raise HTTPException(status_code=404, detail="File not found")
    
    project.downloads += 1
    db.commit()
    
    filename = os.path.basename(project.file_path)
    return FileResponse(
        path=project.file_path,
        filename=filename,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        project_id_bytes = uuid_to_raw(project_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid project ID format")
    
    project = db.query(Project).filter(Project.id == project_id_bytes).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    if project.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="无法删除非本用户上传的项目文件")
    
    if project.file_path and os.path.exists(project.file_path):
        os.remove(project.file_path)
    
    db.delete(project)
    db.commit()
    return None