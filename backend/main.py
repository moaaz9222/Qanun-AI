"""
main.py — FastAPI backend for the Legal RAG app (multi-law support)
"""
import os
import logging
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(name)s | %(message)s")
logger = logging.getLogger(__name__)

# ── Startup: auto-ingest all law types if not present ─────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    import rag

    status = rag.get_status()
    needs_ingest = [lt for lt, info in status.items() if not info["ready"]]

    if needs_ingest:
        logger.info(f"Law types needing ingestion: {needs_ingest}")
        for law_type in needs_ingest:
            data_dir = rag.LAW_TYPES[law_type]["data_dir"]
            if data_dir.exists() and any(data_dir.iterdir()):
                logger.info(f"Auto-ingesting '{law_type}' from {data_dir}...")
                try:
                    stats = await rag.ingest_law(law_type)
                    logger.info(f"Auto-ingestion of '{law_type}' done: {stats}")
                except Exception as e:
                    logger.error(f"Auto-ingestion of '{law_type}' failed: {e}")
            else:
                logger.warning(f"Data directory for '{law_type}' is empty or missing: {data_dir}")
    else:
        logger.info("All law types already loaded.")

    yield


app = FastAPI(
    title="Legal RAG API — المساعد القانوني المصري",
    description="Multi-law RAG-powered legal assistant for Egyptian Laws (Penal Code, Labor Law, etc.)",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3001", "http://127.0.0.1:3001"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Request / Response Models ─────────────────────────────────────────────────
class ChatRequest(BaseModel):
    question: str
    law_type: str = "penal"
    k: int = 5  # number of chunks to retrieve
    chat_history: list[dict] = []

class IngestRequest(BaseModel):
    law_type: str = "penal"

class IngestResponse(BaseModel):
    status: str
    stats: dict

# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/api/status")
async def status():
    """Check readiness of all law types."""
    import rag
    laws = rag.get_status()
    return {
        "ready": all(info["ready"] for info in laws.values()),
        "laws": laws,
    }


@app.get("/api/law-types")
async def law_types():
    """Return available law types with labels and icons."""
    import rag
    status = rag.get_status()
    result = []
    for lt_key, config in rag.LAW_TYPES.items():
        result.append({
            "key": lt_key,
            "label_ar": config["label_ar"],
            "label_en": config["label_en"],
            "icon": config["icon"],
            "ready": status[lt_key]["ready"],
        })
    # Add "all" option
    result.append({
        "key": "all",
        "label_ar": "جميع القوانين",
        "label_en": "All Laws",
        "icon": "🏛️",
        "ready": any(s["ready"] for s in status.values()),
    })
    return {"law_types": result}


@app.post("/api/ingest")
async def ingest(req: IngestRequest, background_tasks: BackgroundTasks):
    """Trigger (re-)ingestion for a specific law type."""
    import rag

    if req.law_type == "all":
        async def do_ingest():
            await rag.ingest_all_laws()
        background_tasks.add_task(do_ingest)
        return {"status": "ingestion_started", "law_type": "all"}

    if req.law_type not in rag.LAW_TYPES:
        raise HTTPException(status_code=400, detail=f"Unknown law type: {req.law_type}")

    data_dir = rag.LAW_TYPES[req.law_type]["data_dir"]
    if not data_dir.exists() or not any(data_dir.iterdir()):
        raise HTTPException(status_code=404, detail=f"No data files found for '{req.law_type}' at: {data_dir}")

    async def do_ingest():
        await rag.ingest_law(req.law_type)

    background_tasks.add_task(do_ingest)
    return {"status": "ingestion_started", "law_type": req.law_type}


@app.post("/api/chat/stream")
async def chat_stream(req: ChatRequest):
    """
    Streaming RAG chat endpoint with law type selection.
    Returns Server-Sent Events (SSE) with text/event-stream content type.
    """
    import rag

    if not req.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    async def event_generator():
        try:
            async for token in rag.chat_stream(
                req.question,
                law_type=req.law_type,
                chat_history=req.chat_history,
                k=req.k,
            ):
                # SSE format: "data: <token>\n\n"
                # Escape newlines within token
                safe = token.replace("\n", "\\n")
                yield f"data: {safe}\n\n"
        except Exception as e:
            logger.error(f"Streaming error: {e}")
            yield f"data: [ERROR] {str(e)}\n\n"
        finally:
            yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/chat/sources")
async def chat_sources(req: ChatRequest):
    """Return source chunks used to answer a question (for citation panel)."""
    import rag

    if not req.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    sources = await rag.get_sources(req.question, law_type=req.law_type, k=req.k)
    return {"sources": sources}


@app.get("/api/health")
async def health():
    return {"status": "ok"}
