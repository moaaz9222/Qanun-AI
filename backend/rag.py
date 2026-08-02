"""
rag.py — Multi-Collection RAG pipeline using LangChain, Groq, Google Embeddings, and ChromaDB
Supports multiple Egyptian law types: Penal Code, Labor Law, and combined search.
"""
import os
import time
import logging
from pathlib import Path
from typing import AsyncIterator, List, Dict, Any

from dotenv import load_dotenv
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_groq import ChatGroq
from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnablePassthrough
from langchain_core.messages import HumanMessage, AIMessage
from langchain_core.prompts import MessagesPlaceholder
from langchain_community.document_loaders import TextLoader
from operator import itemgetter

from pdf_utils import extract_text_from_pdf, get_pdf_metadata

load_dotenv()
logger = logging.getLogger(__name__)

# ── Configuration ──────────────────────────────────────────────────────────────
CHROMA_PERSIST_DIR = Path(__file__).parent / "chroma_db"
CHUNK_SIZE = 800
CHUNK_OVERLAP = 150

# Arabic-aware separators (articles, clauses, newlines)
ARABIC_SEPARATORS = [
    "\nمادة ",   # "Article" in Arabic
    "\nالمادة ",
    "\n\n",
    "\n",
    "؛",         # Arabic semicolon
    ".",
    " ",
    "",
]

# ── Law Type Registry ──────────────────────────────────────────────────────────
LAW_TYPES = {
    "penal": {
        "collection": "legal_penal",
        "data_dir": Path(__file__).parent / "data" / "penal",
        "label_ar": "قانون العقوبات المصري",
        "label_en": "Egyptian Penal Code",
        "icon": "⚖️",
    },
    "labor": {
        "collection": "legal_labor",
        "data_dir": Path(__file__).parent / "data" / "labor",
        "label_ar": "قانون العمل المصري",
        "label_en": "Egyptian Labor Law",
        "icon": "💼",
    },
}

# ── Specialized System Prompts ─────────────────────────────────────────────────
PENAL_SYSTEM_PROMPT = """أنت مساعد قانوني متخصص في قانون العقوبات المصري. 
You are a bilingual legal assistant specialized in the Egyptian Penal Code.

Use ONLY the provided context passages to answer the question.
- If the context contains relevant articles, cite them by article number (e.g., المادة 230).
- If you cannot find the answer in the context, say so clearly in both Arabic and English.
- Answer in the same language the user asked in. If they ask in Arabic, answer in Arabic. If in English, answer in English.
- Be precise, cite specific article numbers when available.
- Do NOT make up legal information not found in the provided context.

Context passages from the Penal Code:
{context}
"""

LABOR_SYSTEM_PROMPT = """أنت مساعد قانوني متخصص في قانون العمل المصري.
You are a bilingual legal assistant specialized in the Egyptian Labor Law.

Use ONLY the provided context passages to answer the question.
- Focus on labor-related topics: working hours, employee rights, contracts, termination, wages, leave, and workplace safety.
- If the context contains relevant articles, cite them by article number (e.g., المادة 85).
- If you cannot find the answer in the context, say so clearly in both Arabic and English.
- Answer in the same language the user asked in. If they ask in Arabic, answer in Arabic. If in English, answer in English.
- Be precise, cite specific article numbers when available.
- Do NOT make up legal information not found in the provided context.

Context passages from the Labor Law:
{context}
"""

ALL_SYSTEM_PROMPT = """أنت مساعد قانوني متخصص في القوانين المصرية.
You are a bilingual legal assistant specialized in Egyptian Law (covering the Penal Code, Labor Law, and other available legislation).

Use ONLY the provided context passages to answer the question.
- If the context contains relevant articles, cite them by article number and mention which law they belong to (e.g., المادة 230 من قانون العقوبات).
- If you cannot find the answer in the context, say so clearly in both Arabic and English.
- Answer in the same language the user asked in. If they ask in Arabic, answer in Arabic. If in English, answer in English.
- Be precise, cite specific article numbers when available.
- When multiple laws are relevant, mention all of them.
- Do NOT make up legal information not found in the provided context.

Context passages from Egyptian Laws:
{context}
"""

SYSTEM_PROMPTS = {
    "penal": PENAL_SYSTEM_PROMPT,
    "labor": LABOR_SYSTEM_PROMPT,
    "all": ALL_SYSTEM_PROMPT,
}

HUMAN_PROMPT = "{question}"

# ── Global state ───────────────────────────────────────────────────────────────
_vectorstores: Dict[str, Chroma] = {}      # keyed by law_type
_embeddings = None
_ingested_meta: Dict[str, Dict[str, Any]] = {}  # keyed by law_type


def _get_embeddings():
    global _embeddings
    if _embeddings is None:
        _embeddings = GoogleGenerativeAIEmbeddings(
            model="models/gemini-embedding-2",
            google_api_key=os.environ["GOOGLE_API_KEY"],
        )
    return _embeddings


def _is_law_ready(law_type: str) -> bool:
    """Check if a specific law type's vector store is loaded and has documents."""
    global _vectorstores

    if law_type in _vectorstores and _vectorstores[law_type] is not None:
        return True

    # Try to reload from disk
    if law_type not in LAW_TYPES:
        return False

    config = LAW_TYPES[law_type]
    persist_dir = CHROMA_PERSIST_DIR / config["collection"]

    if persist_dir.exists():
        try:
            vs = Chroma(
                collection_name=config["collection"],
                embedding_function=_get_embeddings(),
                persist_directory=str(persist_dir),
            )
            count = vs._collection.count()
            if count > 0:
                _vectorstores[law_type] = vs
                logger.info(f"Reloaded vectorstore for '{law_type}' with {count} chunks from disk.")
                return True
        except AttributeError:
            try:
                count = len(vs.get()["ids"])
                if count > 0:
                    _vectorstores[law_type] = vs
                    logger.info(f"Reloaded vectorstore for '{law_type}' with {count} chunks from disk.")
                    return True
            except Exception:
                pass
        except Exception as e:
            logger.warning(f"Failed to reload vectorstore for '{law_type}': {e}")

    return False


def is_ready(law_type: str = None) -> bool:
    """
    Return True if the vector store is loaded and has documents.
    If law_type is None, returns True only if ALL law types are ready.
    If law_type is given, checks just that one.
    """
    if law_type is not None:
        if law_type == "all":
            return all(_is_law_ready(lt) for lt in LAW_TYPES)
        return _is_law_ready(law_type)

    return all(_is_law_ready(lt) for lt in LAW_TYPES)


def get_status() -> Dict[str, Any]:
    """Return readiness status per law type."""
    result = {}
    for lt in LAW_TYPES:
        result[lt] = {
            "ready": _is_law_ready(lt),
            "meta": _ingested_meta.get(lt, {}),
            "label_ar": LAW_TYPES[lt]["label_ar"],
            "label_en": LAW_TYPES[lt]["label_en"],
            "icon": LAW_TYPES[lt]["icon"],
        }
    return result


def get_meta() -> Dict[str, Any]:
    """Return combined metadata for backward compatibility."""
    return _ingested_meta


async def ingest_law(law_type: str) -> Dict[str, Any]:
    """
    Ingest all PDFs and TXT files from a law type's data directory.
    Returns stats about the ingestion.
    """
    global _vectorstores, _ingested_meta

    if law_type not in LAW_TYPES:
        raise ValueError(f"Unknown law type: {law_type}. Available: {list(LAW_TYPES.keys())}")

    config = LAW_TYPES[law_type]
    data_dir = config["data_dir"]

    if not data_dir.exists():
        logger.warning(f"Data directory not found for '{law_type}': {data_dir}")
        return {"error": f"Data directory not found: {data_dir}"}

    logger.info(f"[Ingest:{law_type}] Starting ingestion from: {data_dir}")

    # 1. Load all PDFs
    documents = []
    pdf_files = list(data_dir.glob("*.pdf"))
    for pdf_file in pdf_files:
        logger.info(f"[Ingest:{law_type}] Loading PDF: {pdf_file.name}")
        try:
            pages = extract_text_from_pdf(str(pdf_file))
            meta = get_pdf_metadata(str(pdf_file))
            for p in pages:
                documents.append(
                    Document(
                        page_content=p["text"],
                        metadata={
                            "page": p["page_num"],
                            "source": meta["title"],
                            "law_type": law_type,
                        },
                    )
                )
        except Exception as e:
            logger.error(f"[Ingest:{law_type}] Error loading {pdf_file.name}: {e}")

    # 2. Load all TXT files
    txt_files = list(data_dir.glob("*.txt"))
    for txt_file in txt_files:
        logger.info(f"[Ingest:{law_type}] Loading TXT: {txt_file.name}")
        try:
            loader = TextLoader(str(txt_file), encoding="utf-8")
            txt_docs = loader.load()
            for doc in txt_docs:
                doc.metadata["law_type"] = law_type
            documents.extend(txt_docs)
        except Exception as e:
            logger.error(f"[Ingest:{law_type}] Error loading {txt_file.name}: {e}")

    if not documents:
        logger.warning(f"[Ingest:{law_type}] No documents found in {data_dir}")
        return {"error": "No documents found"}

    logger.info(f"[Ingest:{law_type}] Loaded {len(documents)} pages/documents total.")

    # 3. Split into chunks
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        separators=ARABIC_SEPARATORS,
        length_function=len,
    )
    chunks = splitter.split_documents(documents)
    logger.info(f"[Ingest:{law_type}] Split into {len(chunks)} chunks.")

    # 4. Embed and store in ChromaDB (persistent, per-collection subdirectory)
    persist_dir = CHROMA_PERSIST_DIR / config["collection"]
    persist_dir.mkdir(parents=True, exist_ok=True)

    batch_size = 90
    vs = Chroma(
        collection_name=config["collection"],
        embedding_function=_get_embeddings(),
        persist_directory=str(persist_dir),
    )

    for i in range(0, len(chunks), batch_size):
        batch = chunks[i:i + batch_size]
        logger.info(f"[Ingest:{law_type}] Ingesting batch {i // batch_size + 1}/{len(chunks) // batch_size + 1}...")
        vs.add_documents(batch)
        if i + batch_size < len(chunks):
            logger.info("Sleeping 65s to respect Google Embeddings Free Tier RPM limits...")
            time.sleep(65)

    _vectorstores[law_type] = vs

    total_pages = sum(1 for d in documents if d.metadata.get("page"))
    _ingested_meta[law_type] = {
        "title": config["label_en"],
        "chunk_count": len(chunks),
        "page_count": total_pages,
        "file_count": len(pdf_files) + len(txt_files),
    }

    logger.info(f"[Ingest:{law_type}] Done! Stored {len(chunks)} chunks.")
    return _ingested_meta[law_type]


async def ingest_all_laws() -> Dict[str, Any]:
    """Ingest all available law types."""
    results = {}
    for law_type in LAW_TYPES:
        try:
            results[law_type] = await ingest_law(law_type)
        except Exception as e:
            logger.error(f"Failed to ingest '{law_type}': {e}")
            results[law_type] = {"error": str(e)}
    return results


async def chat_stream(
    question: str,
    law_type: str = "penal",
    chat_history: List[Dict[str, str]] = None,
    k: int = 5,
) -> AsyncIterator[str]:
    """
    RAG chat: retrieve relevant chunks, stream LLM response.
    Yields text tokens as they arrive from Groq.
    Supports law_type: 'penal', 'labor', or 'all'.
    """
    # Determine which vectorstores to search
    if law_type == "all":
        # Check that at least one law type is ready
        ready_types = [lt for lt in LAW_TYPES if _is_law_ready(lt)]
        if not ready_types:
            yield "⚠️ لا توجد وثائق مفهرسة بعد. | No documents ingested yet."
            return
    else:
        if law_type not in LAW_TYPES:
            yield f"⚠️ نوع قانون غير معروف: {law_type} | Unknown law type: {law_type}"
            return
        if not _is_law_ready(law_type):
            yield f"⚠️ وثيقة {LAW_TYPES[law_type]['label_ar']} لم تُفهرس بعد. | {LAW_TYPES[law_type]['label_en']} not ingested yet."
            return

    chat_history = chat_history or []

    # 1. Convert history to LangChain messages
    formatted_history = []
    last_user_q = ""
    for msg in chat_history:
        if msg.get("role") == "user":
            formatted_history.append(HumanMessage(content=msg.get("content", "")))
            last_user_q = msg.get("content", "")
        else:
            formatted_history.append(AIMessage(content=msg.get("content", "")))

    # For better retrieval, append last user question for context
    search_query = f"{last_user_q} {question}" if last_user_q else question

    # 2. Retrieve top-k chunks
    if law_type == "all":
        # Merge results from all ready vectorstores
        all_docs = []
        per_store_k = max(2, k // len(ready_types))
        for lt in ready_types:
            retriever = _vectorstores[lt].as_retriever(
                search_type="similarity",
                search_kwargs={"k": per_store_k},
            )
            docs = await retriever.ainvoke(search_query)
            all_docs.extend(docs)
        # Sort by relevance isn't directly available, so just use the merged list
        # Trim to k total
        all_docs = all_docs[:k]

        # Build context manually
        def format_docs(docs: List[Document]) -> str:
            parts = []
            for i, doc in enumerate(docs, 1):
                page_label = f"[صفحة {doc.metadata.get('page', '?')}]"
                law_label = doc.metadata.get("law_type", "unknown")
                parts.append(f"--- مقطع {i} ({law_label}) {page_label} ---\n{doc.page_content}")
            return "\n\n".join(parts)

        context_text = format_docs(all_docs)
    else:
        retriever = _vectorstores[law_type].as_retriever(
            search_type="similarity",
            search_kwargs={"k": k},
        )

    # 3. Build prompt
    system_prompt = SYSTEM_PROMPTS.get(law_type, PENAL_SYSTEM_PROMPT)
    prompt = ChatPromptTemplate.from_messages([
        ("system", system_prompt),
        MessagesPlaceholder(variable_name="chat_history"),
        ("human", HUMAN_PROMPT),
    ])

    # 4. LLM — Groq with streaming
    llm = ChatGroq(
        model="llama-3.3-70b-versatile",
        groq_api_key=os.environ["GROQ_API_KEY"],
        temperature=0.1,
        streaming=True,
    )

    # 5. Build chain
    def format_docs_fn(docs: List[Document]) -> str:
        parts = []
        for i, doc in enumerate(docs, 1):
            page_label = f"[صفحة {doc.metadata.get('page', '?')}]"
            parts.append(f"--- مقطع {i} {page_label} ---\n{doc.page_content}")
        return "\n\n".join(parts)

    if law_type == "all":
        # For "all", we already built context_text
        chain = (
            {
                "context": lambda _: context_text,
                "question": itemgetter("question"),
                "chat_history": itemgetter("chat_history"),
            }
            | prompt
            | llm
            | StrOutputParser()
        )
    else:
        chain = (
            {
                "context": itemgetter("search_query") | retriever | format_docs_fn,
                "question": itemgetter("question"),
                "chat_history": itemgetter("chat_history"),
            }
            | prompt
            | llm
            | StrOutputParser()
        )

    # 6. Stream tokens
    async for token in chain.astream({
        "question": question,
        "search_query": search_query,
        "chat_history": formatted_history,
    }):
        yield token


async def get_sources(
    question: str,
    law_type: str = "penal",
    k: int = 5,
) -> List[Dict[str, Any]]:
    """Retrieve source chunks for a question (for citations panel)."""
    if law_type == "all":
        ready_types = [lt for lt in LAW_TYPES if _is_law_ready(lt)]
        if not ready_types:
            return []
        all_docs = []
        per_store_k = max(2, k // len(ready_types))
        for lt in ready_types:
            retriever = _vectorstores[lt].as_retriever(
                search_type="similarity",
                search_kwargs={"k": per_store_k},
            )
            docs = await retriever.ainvoke(question)
            for doc in docs:
                doc.metadata["law_type_label"] = LAW_TYPES[lt]["label_en"]
            all_docs.extend(docs)
        all_docs = all_docs[:k]
        return [
            {
                "page": doc.metadata.get("page", "?"),
                "source": doc.metadata.get("source", ""),
                "excerpt": doc.page_content[:400],
                "law_type": doc.metadata.get("law_type", ""),
            }
            for doc in all_docs
        ]
    else:
        if not _is_law_ready(law_type):
            return []
        retriever = _vectorstores[law_type].as_retriever(
            search_type="similarity",
            search_kwargs={"k": k},
        )
        docs = await retriever.ainvoke(question)
        return [
            {
                "page": doc.metadata.get("page", "?"),
                "source": doc.metadata.get("source", ""),
                "excerpt": doc.page_content[:400],
                "law_type": law_type,
            }
            for doc in docs
        ]
