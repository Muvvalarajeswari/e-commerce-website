"""Phase 2 generation evaluator for the customer-support RAG engine.

Scores each generated response with an LLM judge on a 1-5 scale:
- faithfulness
- answer_relevance
- context_relevance
- answer_correctness

The judge is an evaluator only. It does not generate customer-facing answers.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.services.answer_service import answer_customer_question

logger = logging.getLogger(__name__)

JUDGE_MODEL = settings.GROQ_CHAT_MODEL
JUDGE_VERSION = "generation-judge-v1"
SCORE_MIN = 1
SCORE_MAX = 5

PROJECT_ROOT = Path(__file__).resolve().parents[1]
RESULTS_DIR = PROJECT_ROOT / "evaluation_results"
REPORT_PATH = RESULTS_DIR / "generation_evaluation_report.json"
CACHE_PATH = RESULTS_DIR / "generation_judge_cache.json"

METRICS = (
    "faithfulness",
    "answer_relevance",
    "context_relevance",
    "answer_correctness",
)

JUDGE_SYSTEM_PROMPT = """You are a strict evaluator of an Indian e-commerce RAG
customer-support answer. Evaluate only the supplied question, retrieved context,
generated answer, and reference answer. Do not add outside facts.

Return valid JSON only, with this exact structure:
{
  "faithfulness": {"score": 1, "reason": "brief reason"},
  "answer_relevance": {"score": 1, "reason": "brief reason"},
  "context_relevance": {"score": 1, "reason": "brief reason"},
  "answer_correctness": {"score": 1, "reason": "brief reason"}
}

Each score must be an integer from 1 to 5:
1 = very poor / unsupported / incorrect
2 = poor / major omissions or problems
3 = partial / mixed quality
4 = good / mostly correct and relevant
5 = excellent / fully supported, direct, relevant, and correct

Metric definitions:
- faithfulness: Are factual claims in the generated answer supported by the retrieved context?
  Penalize invented or contradictory claims. If context is empty, score 1.
- answer_relevance: Does the answer directly address the customer's question without
  irrelevant material or avoiding the question?
- context_relevance: Does the retrieved context contain evidence useful for answering
  the customer's question? Judge the actual context, not the generated answer.
- answer_correctness: Does the generated answer agree with the reference answer while
  respecting the retrieved context? Do not reward unsupported claims even if they
  happen to match the reference.

Be strict. A warning about sample/test policy data is appropriate and should not be
penalized when it does not obscure the answer. Do not penalize harmless paraphrasing.
Reasons must be concise and specific. Do not include markdown fences.
"""


def _load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        logger.warning("Could not read JSON file %s; starting fresh.", path)
        return default


def _normalise_score(value: Any) -> int:
    if isinstance(value, bool):
           RESULTS_DIR.mkdir(parents=True, exist_ok=True)

    # Use the inspection database for this evaluation run only.
    inspection_url = make_url(settings.DATABASE_URL).set(
        database="ecommerce_chatbot_backup_inspect"
    )
    engine = create_engine(inspection_url, pool_pre_ping=True)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    client = None
    cache = _load_json(CACHE_PATH, {})
    results = []

    try:
        with engine.connect() as connection:
            connection.exec_driver_sql("SELECT 1")

        db = Session()
        try:
            for index, item in enumerate(dataset, start=1):
                question_id = item["id"]
                logger.info("[%s/%s] Evaluating %s", index, len(dataset), question_id)
                row = {
                    "id": question_id,
                    "question": item["question"],
                    "product_id": item.get("product_id"),
                    "category": item.get("category"),
                    "reference_answer": item["reference_answer"],
                    "status": "failed",
                }

                try:
                    generated = answer_customer_question(
                        db=db,
                        question=item["question"],
                        product_id=item.get("product_id"),
                        category=item.get("category"),
                        evaluation_mode=True,
                    )
                    answer = str(generated.get("answer", "")).strip()
                    context = str(generated.get("retrieved_context", "")).strip()
                    chunks = generated.get("retrieved_chunks", [])

                    row.update(
                        {
                            "generated_answer": answer,
                            "retrieved_context": context,
                            "retrieved_chunks": chunks,
                            "sources": generated.get("sources", []),
                        }
                    )

                    if not answer:
                        raise ValueError("The answer service returned an empty answer.")
                    if not context or not chunks:
                        raise ValueError(
                            "No retrieved policy context/chunks. "
                            "Check product ID, category, active document version, "
                            "and inspection database retrieval."
                        )

                    judgment = judge_generation(
                        client=client,
                        question=item["question"],
                        context=context,
                        answer=answer,
                        reference_answer=item["reference_answer"],
                        cache=cache,
                    )
                    row["scores"] = judgment
                    row["status"] = "success"

                except Exception as exc:
                    db.rollback()
                    row["error"] = f"{type(exc).__name__}: {exc}"
                    logger.exception("Evaluation failed for %s", question_id)

                results.append(row)
                CACHE_PATH.write_text(
                    json.dumps(cache, ensure_ascii=False, indent=2),
                    encoding="utf-8",
                )

                print(
                    f"{question_id}: {row['status']}"
                    + (
                        " | " + ", ".join(
                            f"{metric}={row['scores'][metric]['score']}/5"
                            for metric in METRICS
                        )
                        if row["status"] == "success"
                        else f" | {row.get('error', 'unknown error')}"
                    )
                )
        finally:
            db.close()
    finally:
        engine.dispose()

    report = {
        "evaluation_name": "Phase 2 - RAG Generation Evaluation",
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "database": "ecommerce_chatbot_backup_inspect",
        "generation_model": settings.GROQ_CHAT_MODEL,
        "embedding_model": settings.GEMINI_EMBEDDING_MODEL,
        "judge_model": JUDGE_MODEL,
        "judge_version": JUDGE_VERSION,
        "score_scale": "1-5; percentage = score / 5 * 100",
        "metric_definitions": {
            "faithfulness": "Factual claims in the answer are supported by retrieved context.",
            "answer_relevance": "The answer directly addresses the customer question.",
            "context_relevance": "Retrieved context is useful for answering the question.",
            "answer_correctness": "The answer agrees with the verified reference answer and context.",
        },
        "summary": _build_summary(results),
        "results": results,
    }

    REPORT_PATH.write_text(
        json.dumps(report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print("\n========== PHASE 2 SUMMARY ==========")
    print(json.dumps(report["summary"], ensure_ascii=False, indent=2))
    print(f"\nReport saved to: {REPORT_PATH}")
    print(f"Judge cache saved to: {CACHE_PATH}")
    return report