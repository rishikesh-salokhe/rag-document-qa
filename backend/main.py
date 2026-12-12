from fastapi import FastAPI, UploadFile, File, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
import os
import shutil
from pathlib import Path

from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from langchain_community.document_loaders import PyPDFLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain.chains import RetrievalQA

load_dotenv()

app = FastAPI()

ALLOWED_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"]

# CORS only stops other sites from reading responses. Browsers still send some
# cross-site requests (such as file uploads), so reject those outright.
@app.middleware("http")
async def block_foreign_origins(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and origin not in ALLOWED_ORIGINS:
        return JSONResponse({"detail": "Origin not allowed"}, status_code=403)
    return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)
CHROMA_DIR = "chroma_db"

embeddings = OpenAIEmbeddings()
vectorstore = None

class QueryRequest(BaseModel):
    question: str
    document: str | None = None  # file name; None searches every document

def get_vectorstore():
    global vectorstore
    if vectorstore is None:
        vectorstore = Chroma(
            persist_directory=CHROMA_DIR,
            embedding_function=embeddings
        )
    return vectorstore

@app.get("/")
def root():
    return {"status": "RAG backend running"}

@app.get("/documents")
def list_documents():
    metadatas = get_vectorstore().get(include=["metadatas"])["metadatas"]
    return {"documents": sorted({Path(m["source"]).name for m in metadatas if m.get("source")})}

@app.post("/upload")
def upload_pdf(file: UploadFile = File(...)):
    # Keep only the final path component so a crafted name cannot leave UPLOAD_DIR
    name = Path(file.filename or "").name
    if not name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
    file_path = UPLOAD_DIR / name
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    loader = PyPDFLoader(str(file_path))
    documents = loader.load()

    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    chunks = splitter.split_documents(documents)
    if not chunks:
        raise HTTPException(status_code=400, detail="No text could be read from this PDF.")

    # Replace any earlier copy of this file. Old chunks are removed only after
    # the new ones are stored, so a failed upload loses nothing.
    vs = get_vectorstore()
    old_ids = vs.get(where={"source": str(file_path)})["ids"]
    vs.add_documents(chunks)
    if old_ids:
        vs.delete(ids=old_ids)

    return {"message": f"Uploaded and indexed {len(chunks)} chunks from {name}"}

@app.post("/query")
def query(req: QueryRequest):
    vs = get_vectorstore()
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
    search_kwargs = {"k": 4}
    if req.document:
        search_kwargs["filter"] = {"source": str(UPLOAD_DIR / Path(req.document).name)}
    chain = RetrievalQA.from_chain_type(
        llm=llm,
        retriever=vs.as_retriever(search_kwargs=search_kwargs),
        return_source_documents=True
    )
    result = chain.invoke({"query": req.question})
    sources = list({doc.metadata.get("source", "") for doc in result["source_documents"]})
    return {
        "answer": result["result"],
        "sources": sources
    }