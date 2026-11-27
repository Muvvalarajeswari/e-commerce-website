# scripts/maintenance/reembed_documents.py
"""Re-embed all existing document chunks using the configured Gemini embedding model."""

from app.db.session import SessionLocal
from app.llm.client import generate_embedding
from app.models import DocumentChunk


def reembed_all_chunks() -> None:
    db = SessionLocal()
    try:
        chunks = db.query(DocumentChunk).order_by(DocumentChunk.id.asc()).all()
        total = len(chunks)
        if total == 0:
            print("No document chunks found to re-embed.")
            return

        print(f"Re-embedding {total} document chunks...")
        for index, chunk in enumerate(chunks, start=1):
            chunk.embedding = generate_embedding(chunk.content)
            if index % 25 == 0 or index == total:
                db.commit()
                print(f"Processed {index}/{total} chunks.")

        print("SUCCESS: All document chunks re-embedded.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    reembed_all_chunks()
