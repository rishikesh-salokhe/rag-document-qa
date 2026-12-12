# DocuMind: how it works

DocuMind lets you upload PDFs and ask questions about them. It uses **RAG** (Retrieval-Augmented Generation): instead of sending a whole document to the AI model, it finds the few passages most relevant to your question and asks the model to answer from those.

## The parts

| Part | Built with | Runs on |
|---|---|---|
| Frontend (the page you see) | Next.js, React, Tailwind CSS | `http://localhost:3000` |
| Backend (the API) | FastAPI, LangChain | `http://localhost:8000` |
| Search index | Chroma, stored in `backend/chroma_db/` | inside the backend |
| AI models | OpenAI (embeddings, and `gpt-4o-mini` for answers) | OpenAI's servers |

## What happens on upload

1. The PDF is saved to `backend/uploads/`.
2. Its text is split into chunks of up to 500 characters, with up to 50 characters of overlap.
3. OpenAI turns each chunk into an *embedding*, a list of numbers that represents its meaning.
4. The chunks and embeddings are stored in Chroma.

Uploading a file with the same name again replaces the earlier copy.

## What happens when you ask a question

1. The question is turned into an embedding.
2. Chroma returns the 4 closest chunks, from all documents or only the one you selected.
3. `gpt-4o-mini` writes an answer from those chunks.
4. The page shows the answer and the names of the source files.

Each question is answered on its own. Earlier messages in the chat are not sent along, so follow-ups such as "explain that more" may not work well.

Because only 4 chunks are used, broad requests such as "summarize this document" cover only part of it.

## Running it

You need `OPENAI_API_KEY` set in `backend/.env`. Uploading and asking both use OpenAI credit.

Start the backend, in the `rag-project` conda environment:

```
cd rag-qa/backend
uvicorn main:app --reload
```

Start the frontend, in a second terminal:

```
cd rag-qa/frontend
npm run dev
```

Then open `http://localhost:3000`.

## API

| Request | What it does |
|---|---|
| `GET /` | Confirms the backend is running |
| `GET /documents` | Lists the indexed file names |
| `POST /upload` | Takes a PDF (form field `file`) and indexes it |
| `POST /query` | Takes `{"question": "...", "document": "name.pdf"}`; leave out `document` to search everything |

## Where to change things

| To change | Edit |
|---|---|
| Layout, chat, suggested questions | `frontend/app/page.tsx` |
| Colors and animation | `frontend/app/globals.css` |
| Browser tab title | `frontend/app/layout.tsx` |
| Chunk size, number of chunks, model | `backend/main.py` |
| Which web addresses may call the API | `ALLOWED_ORIGINS` in `backend/main.py` |

## Current limits

- There is no login. The origin check blocks other websites in a browser, but not other programs that can reach the backend.
- There is no way to delete a document from the app.
- Chat history is lost when you refresh the page.
- Text inside scanned images is not read.
