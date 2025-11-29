from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form, Depends, Header
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorGridFSBucket
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
import gridfs
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import base64
import io
from PIL import Image
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'smcms_database')]
fs = AsyncIOMotorGridFSBucket(db)

# JWT configuration
JWT_SECRET = os.environ.get('JWT_SECRET', 'smcms_secret_key')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_DAYS = 30

# LLM configuration
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter()

# Department mappings
DEPARTMENTS = ["Road", "Electrical", "Sanitation", "Drainage"]
DEPARTMENT_TEAMS = {
    "Road": "Asphalt Repair Team",
    "Electrical": "Streetlight Maintenance Squad",
    "Sanitation": "Waste-Lift Crew",
    "Drainage": "Sewer Clearance Unit"
}

# ========== MODELS ==========
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str  # citizen, admin, department

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    name: str
    role: str
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class Complaint(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    citizen_id: str
    citizen_name: str
    title: str
    description: str
    image_id: Optional[str] = None
    department: Optional[str] = None
    team: Optional[str] = None
    issue_category: Optional[str] = None
    priority: Optional[str] = None
    confidence_score: Optional[float] = None
    status: str = "submitted"  # submitted, assigned, in_progress, fixed
    deadline: Optional[str] = None
    assigned_by: Optional[str] = None
    assigned_at: Optional[str] = None
    fixed_at: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class ComplaintResponse(BaseModel):
    id: str
    citizen_id: str
    citizen_name: str
    title: str
    description: str
    image_id: Optional[str]
    department: Optional[str]
    team: Optional[str]
    issue_category: Optional[str]
    priority: Optional[str]
    confidence_score: Optional[float]
    status: str
    deadline: Optional[str]
    assigned_by: Optional[str]
    assigned_at: Optional[str]
    fixed_at: Optional[str]
    created_at: str

class ComplaintAssign(BaseModel):
    department: str
    deadline: Optional[str] = None

class ComplaintStatusUpdate(BaseModel):
    status: str

class ChatbotQuery(BaseModel):
    complaint_id: str
    query_type: str  # department, status, time, upload

class ChatbotResponse(BaseModel):
    message: str
    data: Optional[dict] = None

class AIClassificationResponse(BaseModel):
    department: str
    team: str
    issue_category: str
    confidence_score: float
    priority: str

# ========== HELPER FUNCTIONS ==========
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRATION_DAYS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authorization header")
    
    token = authorization.replace("Bearer ", "")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def classify_complaint_with_ai(description: str, image_base64: Optional[str] = None) -> AIClassificationResponse:
    """Use GPT-5.1 to classify the complaint into department, team, priority"""
    try:
        system_message = """You are the intelligence core of the Smart Municipal Complaint Management System.
Analyze the complaint and classify it into one of these departments:
- Road Department: potholes, road cracks, footpath damage
- Electrical Department: streetlight not working, wires exposed, poles damaged  
- Sanitation Department: garbage, waste overflow, unhygienic areas
- Drainage Department: clogged drains, water stagnation, sewer issues

Respond ONLY with a JSON object in this exact format:
{
  "department": "Road|Electrical|Sanitation|Drainage",
  "issue_category": "brief category name",
  "confidence_score": 0.0-1.0,
  "priority": "low|medium|high"
}"""
        
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=str(uuid.uuid4()),
            system_message=system_message
        ).with_model("openai", "gpt-5.1")
        
        # Create message with or without image
        if image_base64:
            image_content = ImageContent(image_base64=image_base64)
            user_message = UserMessage(
                text=f"Complaint description: {description}",
                file_contents=[image_content]
            )
        else:
            user_message = UserMessage(text=f"Complaint description: {description}")
        
        response = await chat.send_message(user_message)
        
        # Parse JSON response
        result = json.loads(response)
        
        # Validate department
        if result["department"] not in DEPARTMENTS:
            result["department"] = "Road"  # Default fallback
        
        # Add team based on department
        result["team"] = DEPARTMENT_TEAMS[result["department"]]
        
        return AIClassificationResponse(**result)
    
    except Exception as e:
        logger.error(f"AI classification error: {e}")
        # Fallback to basic keyword matching
        description_lower = description.lower()
        
        if any(word in description_lower for word in ["road", "pothole", "crack", "footpath", "asphalt"]):
            department = "Road"
        elif any(word in description_lower for word in ["light", "electric", "wire", "pole", "power"]):
            department = "Electrical"
        elif any(word in description_lower for word in ["garbage", "waste", "trash", "clean", "dirty"]):
            department = "Sanitation"
        elif any(word in description_lower for word in ["drain", "water", "sewer", "flood", "clog"]):
            department = "Drainage"
        else:
            department = "Road"  # Default
        
        return AIClassificationResponse(
            department=department,
            team=DEPARTMENT_TEAMS[department],
            issue_category="General Issue",
            confidence_score=0.6,
            priority="medium"
        )

# ========== AUTH ENDPOINTS ==========
@api_router.post("/auth/register")
async def register(user_data: UserRegister):
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Validate role
    if user_data.role not in ["citizen", "admin", "department"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    
    # Create user
    hashed_pw = hash_password(user_data.password)
    user = User(
        email=user_data.email,
        name=user_data.name,
        role=user_data.role
    )
    
    user_doc = user.model_dump()
    user_doc["password_hash"] = hashed_pw
    
    await db.users.insert_one(user_doc)
    
    # Create token
    token = create_token(user.id, user.email, user.role)
    
    return {
        "token": token,
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "role": user.role
        }
    }

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user["id"], user["email"], user["role"])
    
    return {
        "token": token,
        "user": {
            "id": user["id"],
            "email": user["email"],
            "name": user["name"],
            "role": user["role"]
        }
    }

@api_router.get("/auth/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    user = await db.users.find_one({"id": current_user["user_id"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

# ========== COMPLAINT ENDPOINTS ==========
@api_router.post("/complaints/create", response_model=ComplaintResponse)
async def create_complaint(
    title: str = Form(...),
    description: str = Form(...),
    image: Optional[UploadFile] = File(None),
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] != "citizen":
        raise HTTPException(status_code=403, detail="Only citizens can file complaints")
    
    # Process image if provided
    image_id = None
    image_base64 = None
    if image:
        # Read and convert to base64 for AI
        image_data = await image.read()
        image_base64 = base64.b64encode(image_data).decode('utf-8')
        
        # Store in GridFS
        image_id = str(await fs.upload_from_stream(
            filename=image.filename,
            source=io.BytesIO(image_data),
            metadata={"content_type": image.content_type}
        ))
    
    # Classify with AI
    classification = await classify_complaint_with_ai(description, image_base64)
    
    # Create complaint
    complaint = Complaint(
        citizen_id=current_user["user_id"],
        citizen_name=current_user.get("name", "Unknown"),
        title=title,
        description=description,
        image_id=image_id,
        department=classification.department,
        team=classification.team,
        issue_category=classification.issue_category,
        priority=classification.priority,
        confidence_score=classification.confidence_score,
        status="submitted"
    )
    
    complaint_doc = complaint.model_dump()
    await db.complaints.insert_one(complaint_doc)
    
    return ComplaintResponse(**complaint_doc)

@api_router.get("/complaints/mine", response_model=List[ComplaintResponse])
async def get_my_complaints(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "citizen":
        raise HTTPException(status_code=403, detail="Only citizens can view their complaints")
    
    complaints = await db.complaints.find(
        {"citizen_id": current_user["user_id"]},
        {"_id": 0}
    ).sort("created_at", -1).to_list(1000)
    
    return [ComplaintResponse(**c) for c in complaints]

@api_router.get("/complaints/all", response_model=List[ComplaintResponse])
async def get_all_complaints(current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["admin", "department"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Department staff only see their department's complaints
    query = {}
    if current_user["role"] == "department":
        # In real system, user would have department field
        # For MVP, show all assigned complaints
        query["status"] = {"$in": ["assigned", "in_progress"]}
    
    complaints = await db.complaints.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    return [ComplaintResponse(**c) for c in complaints]

@api_router.get("/complaints/{complaint_id}", response_model=ComplaintResponse)
async def get_complaint(complaint_id: str, current_user: dict = Depends(get_current_user)):
    complaint = await db.complaints.find_one({"id": complaint_id}, {"_id": 0})
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    
    # Check access
    if current_user["role"] == "citizen" and complaint["citizen_id"] != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return ComplaintResponse(**complaint)

@api_router.patch("/complaints/{complaint_id}/assign")
async def assign_complaint(
    complaint_id: str,
    data: ComplaintAssign,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admins can assign complaints")
    
    complaint = await db.complaints.find_one({"id": complaint_id})
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    
    # Update complaint
    update_data = {
        "department": data.department,
        "team": DEPARTMENT_TEAMS.get(data.department, "General Team"),
        "status": "assigned",
        "assigned_by": current_user["user_id"],
        "assigned_at": datetime.now(timezone.utc).isoformat()
    }
    
    if data.deadline:
        update_data["deadline"] = data.deadline
    
    await db.complaints.update_one(
        {"id": complaint_id},
        {"$set": update_data}
    )
    
    return {"message": "Complaint assigned successfully"}

@api_router.patch("/complaints/{complaint_id}/status")
async def update_complaint_status(
    complaint_id: str,
    data: ComplaintStatusUpdate,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] not in ["admin", "department"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    complaint = await db.complaints.find_one({"id": complaint_id})
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    
    update_data = {"status": data.status}
    
    if data.status == "fixed":
        update_data["fixed_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.complaints.update_one(
        {"id": complaint_id},
        {"$set": update_data}
    )
    
    return {"message": "Status updated successfully"}

# ========== IMAGE ENDPOINT ==========
@api_router.get("/images/{image_id}")
async def get_image(image_id: str):
    try:
        grid_out = await fs.open_download_stream(image_id)
        contents = await grid_out.read()
        
        # Get content type from metadata
        content_type = grid_out.metadata.get("content_type", "image/jpeg")
        
        return StreamingResponse(io.BytesIO(contents), media_type=content_type)
    except Exception as e:
        raise HTTPException(status_code=404, detail="Image not found")

# ========== CHATBOT ENDPOINT ==========
@api_router.post("/chatbot/query", response_model=ChatbotResponse)
async def chatbot_query(query: ChatbotQuery, current_user: dict = Depends(get_current_user)):
    complaint = await db.complaints.find_one({"id": query.complaint_id}, {"_id": 0})
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    
    if query.query_type == "department":
        if complaint.get("department"):
            message = f"Your complaint has been assigned to the {complaint['department']} Department. The {complaint.get('team', 'assigned team')} will handle your issue."
        else:
            message = "Your complaint is being analyzed. A department will be assigned shortly."
        
        return ChatbotResponse(
            message=message,
            data={"department": complaint.get("department"), "team": complaint.get("team")}
        )
    
    elif query.query_type == "status":
        status_messages = {
            "submitted": "Your complaint has been submitted and is under review.",
            "assigned": f"Your complaint has been assigned to the {complaint.get('team', 'assigned team')}.",
            "in_progress": "Your complaint is currently being worked on by the department.",
            "fixed": "The issue has been resolved. Please verify in your dashboard."
        }
        
        message = status_messages.get(complaint["status"], "Status unknown.")
        
        if complaint.get("deadline") and complaint["status"] != "fixed":
            message += f" Expected completion: {complaint['deadline']}."
        
        return ChatbotResponse(
            message=message,
            data={"status": complaint["status"], "deadline": complaint.get("deadline")}
        )
    
    elif query.query_type == "time":
        if complaint.get("deadline"):
            message = f"Your complaint is expected to be resolved by {complaint['deadline']}."
        else:
            # Default estimates based on priority
            estimates = {"high": "24-48 hours", "medium": "3-5 days", "low": "5-7 days"}
            estimate = estimates.get(complaint.get("priority", "medium"), "5-7 days")
            message = f"Based on priority, estimated resolution time: {estimate}."
        
        return ChatbotResponse(
            message=message,
            data={"deadline": complaint.get("deadline"), "priority": complaint.get("priority")}
        )
    
    elif query.query_type == "upload":
        message = "To upload a complaint with an image: 1) Go to the 'File Complaint' section, 2) Fill in the title and description, 3) Click 'Choose Image' to select a photo from your device, 4) Click 'Submit Complaint'. Our AI will automatically analyze the image and assign it to the correct department."
        
        return ChatbotResponse(message=message)
    
    else:
        return ChatbotResponse(message="Please select a valid query option.")

# ========== STATS ENDPOINT ==========
@api_router.get("/stats")
async def get_stats(current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["admin", "department"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    total_complaints = await db.complaints.count_documents({})
    submitted = await db.complaints.count_documents({"status": "submitted"})
    assigned = await db.complaints.count_documents({"status": "assigned"})
    in_progress = await db.complaints.count_documents({"status": "in_progress"})
    fixed = await db.complaints.count_documents({"status": "fixed"})
    
    # Department breakdown
    dept_stats = {}
    for dept in DEPARTMENTS:
        count = await db.complaints.count_documents({"department": dept})
        dept_stats[dept] = count
    
    return {
        "total": total_complaints,
        "by_status": {
            "submitted": submitted,
            "assigned": assigned,
            "in_progress": in_progress,
            "fixed": fixed
        },
        "by_department": dept_stats
    }

# Include the router in the main app with /api prefix
app.include_router(api_router, prefix="/api")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()