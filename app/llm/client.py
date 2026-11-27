# app/llm/client.py
import logging

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

DEFAULT_SYSTEM_PROMPT = (
    "You are a helpful Indian e-commerce customer support assistant. "
    "Answer only from the supplied evidence. "
    "If the evidence is insufficient, say that you cannot verify the answer."
)


def _normalize_gemini_model(model_name: str) -> str:
    cleaned = (model_name or "").strip()
    if cleaned.startswith("models/"):
        return cleaned
    return f"models/{cleaned}"


def generate_chat_with_groq(
    prompt: str,
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
) -> str:
    """Generate a chat completion using Groq's OpenAI-compatible API."""
    api_key = settings.GROQ_API_KEY.strip()
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not configured.")

    base_url = settings.GROQ_BASE_URL.rstrip("/")
    url = f"{base_url}/chat/completions"

    response = httpx.post(
        url,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": settings.GROQ_CHAT_MODEL.strip(),
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.2,
        },
        timeout=30.0,
    )
    response.raise_for_status()

    data = response.json()
    choices = data.get("choices") or []
    content = (
        choices[0].get("message", {}).get("content", "")
        if choices
        else ""
    )
    if not content or not content.strip():
        raise RuntimeError("Groq returned an empty response.")

    return content.strip()


def generate_chat_with_gemini(
    prompt: str,
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
) -> str:
    """Generate a chat completion using Google Gemini's generateContent API."""
    api_key = settings.GEMINI_API_KEY.strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    model_path = _normalize_gemini_model(settings.GEMINI_CHAT_MODEL)
    base_url = settings.GEMINI_BASE_URL.rstrip("/")
    url = f"{base_url}/{model_path}:generateContent"

    response = httpx.post(
        url,
        headers={
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        },
        json={
            "systemInstruction": {
                "parts": [{"text": system_prompt}],
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": prompt}],
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
            },
        },
        timeout=30.0,
    )
    response.raise_for_status()

    data = response.json()
    candidates = data.get("candidates") or []
    parts = (
        candidates[0].get("content", {}).get("parts") or []
        if candidates
        else []
    )
    text_chunks = [part.get("text", "") for part in parts if part.get("text")]
    answer = "".join(text_chunks).strip()
    if not answer:
        raise RuntimeError("Gemini returned an empty chat response.")

    return answer


def generate_answer(
    prompt: str,
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
) -> str:
    """Generate a response using Groq as primary chat LLM and Gemini as backup."""
    groq_error: Exception | None = None

    if settings.GROQ_API_KEY.strip():
        try:
            return generate_chat_with_groq(prompt=prompt, system_prompt=system_prompt)
        except (httpx.HTTPError, RuntimeError, ValueError, KeyError) as exc:
            groq_error = exc
            logger.warning(
                "Groq chat generation failed (%s); falling back to Gemini.",
                exc,
            )

    if settings.GEMINI_API_KEY.strip():
        return generate_chat_with_gemini(prompt=prompt, system_prompt=system_prompt)

    if groq_error is not None:
        raise RuntimeError(
            f"Primary Groq chat failed ({groq_error}) and GEMINI_API_KEY backup is not configured."
        ) from groq_error

    raise RuntimeError(
        "Neither GROQ_API_KEY nor GEMINI_API_KEY is configured for chat generation."
    )


def generate_embedding(text: str) -> list[float]:
    """Create a 768-dimensional embedding using Google Gemini's embedContent API."""
    if not text or not text.strip():
        raise ValueError("Cannot create an embedding for empty text.")

    api_key = settings.GEMINI_API_KEY.strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured for embeddings.")

    model_path = _normalize_gemini_model(settings.GEMINI_EMBEDDING_MODEL)
    base_url = settings.GEMINI_BASE_URL.rstrip("/")
    url = f"{base_url}/{model_path}:embedContent"

    response = httpx.post(
        url,
        headers={
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        },
        json={
            "model": model_path,
            "content": {"parts": [{"text": text}]},
            "outputDimensionality": settings.EMBEDDING_DIMENSIONS,
        },
        timeout=30.0,
    )
    response.raise_for_status()

    data = response.json()
    values = (data.get("embedding") or {}).get("values") or []
    if not values:
        raise RuntimeError("Gemini returned an empty embedding.")

    if len(values) != settings.EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"Expected {settings.EMBEDDING_DIMENSIONS} embedding dimensions, "
            f"received {len(values)}."
        )

    return values


def check_llm_connection() -> dict:
    """Verify configured Groq chat, Gemini backup chat, and Gemini embeddings."""
    status_info = {
        "groq_configured": bool(settings.GROQ_API_KEY.strip()),
        "gemini_configured": bool(settings.GEMINI_API_KEY.strip()),
        "chat_answer": None,
        "backup_chat_answer": None,
        "embedding_dimensions": None,
    }

    if status_info["groq_configured"]:
        status_info["chat_answer"] = generate_chat_with_groq(
            "The product has a 12-month manufacturer's warranty. How long is the warranty?"
        )

    if status_info["gemini_configured"]:
        status_info["backup_chat_answer"] = generate_chat_with_gemini(
            "The product has a 12-month manufacturer's warranty. How long is the warranty?"
        )
        vector = generate_embedding("The mixer grinder has a 12-month warranty.")
        status_info["embedding_dimensions"] = len(vector)

    return status_info
