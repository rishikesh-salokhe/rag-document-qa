# DocuMind: Ask Questions About Your PDFs

DocuMind lets you upload PDF documents and ask questions about them. It uses **RAG** (Retrieval-Augmented Generation): instead of sending a whole document to the model, it finds the few passages most relevant to your question and asks the model to answer from those.

**Live demo:** [rag-document-qa-tan.vercel.app](https://rag-document-qa-tan.vercel.app) — upload a PDF and ask questions. An access code is required (available on request). The backend runs on Google Cloud Run and sleeps when idle, so the first request can take a few seconds; uploaded documents reset when it restarts.

## Features

- Upload PDFs and index them for search
- Ask questions across all documents or a single selected one
- Answers show which files they came from
- Re-uploading a file replaces the earlier copy
- Optional access code and upload size limit to protect a public deployment

## How it works

**On upload**

1. The PDF is saved and its text is split into chunks of up to 500 characters (50 overlap).
2. OpenAI turns each chunk into an embedding (a list of numbers that represents its meaning).
3. The chunks and embeddings are stored in a Chroma vector database.

**On a question**

1. The question is turned into an embedding.
2. Chroma returns the 4 closest chunks.
3. `gpt-4o-mini` writes an answer from those chunks.
4. The page shows the answer and the source file names.

## Tech stack

| Part | Built with |
|---|---|
| Frontend | Next.js, React, Tailwind CSS |
| Backend | FastAPI, LangChain |
| Vector store | Chroma |
| Models | OpenAI embeddings and `gpt-4o-mini` |
| Evaluation | RAGAS (optional script) |

## Run it locally

You need Python 3.11+, Node.js and an OpenAI API key.

```bash
# Backend
cd backend
pip install -r requirements.txt
cp .env.example .env          # then put your real key in .env
uvicorn main:app --reload     # http://localhost:8000

# Frontend (second terminal)
cd frontend
npm install
npm run dev                   # http://localhost:3000
```

## Configuration

| Variable | Where | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | backend | Your OpenAI key (never commit it) |
| `ALLOWED_ORIGINS` | backend | Comma-separated web addresses allowed to call the API. Defaults to localhost. |
| `ACCESS_CODE` | backend | If set, uploads and questions require this code. Leave unset for local use. |
| `NEXT_PUBLIC_API_URL` | frontend | Backend address. Defaults to `http://localhost:8000`. |

## API

| Request | What it does |
|---|---|
| `GET /` | Confirms the backend is running |
| `GET /documents` | Lists the indexed file names |
| `POST /upload` | Takes a PDF (form field `file`, max 10 MB) and indexes it |
| `POST /query` | Takes `{"question": "...", "document": "name.pdf"}`; leave out `document` to search everything |

## Evaluation

`backend/evaluate.py` scores an answer with RAGAS (faithfulness, answer relevancy and context precision). Install `requirements-dev.txt` first. It is a single-question check, not a full benchmark.

## Limitations

- Each question is answered on its own; earlier chat messages are not sent to the model.
- Only 4 chunks are retrieved, so broad requests such as "summarize this document" cover only part of it.
- Scanned PDFs (images of text) are not read.
- Retrieval is vector search only. Keyword search or reranking could improve results.
- There is no way to delete a document from the app.
- The index is stored on the server's disk. On hosts with temporary storage it is lost when the service restarts.

For a deeper walkthrough, see [HOW_IT_WORKS.md](HOW_IT_WORKS.md).
