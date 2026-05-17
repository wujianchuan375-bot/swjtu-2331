from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.database import engine
from app import models
from app.routes import auth, models as model_routes, predict, projects
from app.config import settings
import os

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Model Integration Platform", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/api/data", StaticFiles(directory=settings.DATA_STORAGE_PATH), name="data")

app.include_router(auth.router)
app.include_router(model_routes.router)
app.include_router(predict.router)
app.include_router(projects.router)

@app.get("/")
def read_root():
    return {"message": "Model Integration Platform API"}

@app.get("/favicon.ico", include_in_schema=False)
async def favicon():
    return {"message": "No favicon"}