import logging
import os
import sys

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

# Add current directory to path just in case
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)

# Import our RAG agent
try:
    from rag_agent import AIProviderError, PortfolioAgent
except ImportError as e:
    logger.warning("Could not import rag_agent: %s", e)
    PortfolioAgent = None
    AIProviderError = None

app = FastAPI()

# Allow frontend to call backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    message: str


agent = None


def get_agent():
    """Return initialized agent, retrying once if startup initialization failed."""
    global agent
    if agent is not None:
        return agent
    if not PortfolioAgent:
        return None
    try:
        logger.info("Initializing Portfolio Agent...")
        agent = PortfolioAgent()
        logger.info("Portfolio Agent initialized successfully.")
    except Exception as e:
        logger.exception("Error initializing agent: %s", e)
        agent = None
    return agent


# Attempt startup initialization
get_agent()


@app.get("/")
def home():
    active = agent is not None
    status = "RAG Backend Running with Agent Active" if active else "RAG Backend Running (Agent Failed to Load)"
    return {"status": status, "agent_ready": active}


@app.get("/health")
def health():
    current_agent = get_agent()
    if current_agent is None:
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "agent_ready": False},
        )
    details = current_agent.get_status()
    return {"status": "ok", **details}


@app.post("/chat")
async def chat(request: ChatRequest):
    message = request.message.strip()
    if not message:
        return JSONResponse(
            status_code=400,
            content={"error": "empty_message", "message": "Please enter a question."},
        )

    current_agent = get_agent()
    if not current_agent:
        return JSONResponse(
            status_code=503,
            content={
                "error": "agent_unavailable",
                "message": "The AI assistant is temporarily unavailable. Please try again shortly.",
            },
        )

    try:
        response = current_agent.get_response(message)
        return {"response": response}
    except Exception as e:
        if AIProviderError and isinstance(e, AIProviderError):
            logger.warning("Chat failed (%s): %s", e.code, e.user_message)
            return JSONResponse(
                status_code=e.status_code,
                content={"error": e.code, "message": e.user_message},
            )
        logger.exception("Unexpected error during chat: %s", e)
        return JSONResponse(
            status_code=500,
            content={
                "error": "internal_error",
                "message": "The AI service encountered an unexpected error. Please try again shortly.",
            },
        )


@app.get("/linkedin_posts")
async def linkedin_posts():
    current_agent = get_agent()
    if not current_agent:
        return JSONResponse(
            status_code=503,
            content={"error": "agent_unavailable", "message": "RAG Agent is not active."},
        )

    try:
        response = current_agent.generate_linkedin_content()
        return {"content": response}
    except Exception as e:
        if AIProviderError and isinstance(e, AIProviderError):
            return JSONResponse(
                status_code=e.status_code,
                content={"error": e.code, "message": e.user_message},
            )
        logger.exception("Error generating LinkedIn content: %s", e)
        return JSONResponse(
            status_code=500,
            content={"error": "internal_error", "message": "Could not generate LinkedIn content right now."},
        )
