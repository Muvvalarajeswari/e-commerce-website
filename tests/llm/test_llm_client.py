import pytest

from app.llm import client as llm_client


def test_generate_answer_uses_groq_primary(monkeypatch):
    captured = []

    class FakeResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {"choices": [{"message": {"content": "12-month warranty."}}]}

    def fake_post(url, headers, json, timeout):
        captured.append({"url": url, "headers": headers, "json": json})
        return FakeResponse()

    monkeypatch.setattr(llm_client.httpx, "post", fake_post)
    monkeypatch.setattr(llm_client.settings, "GROQ_API_KEY", "gsk_test_key")
    monkeypatch.setattr(llm_client.settings, "GROQ_CHAT_MODEL", "llama-3.1-8b-instant")
    monkeypatch.setattr(llm_client.settings, "GEMINI_API_KEY", "AIza_test_key")

    answer = llm_client.generate_answer("How long is the warranty?")

    assert answer == "12-month warranty."
    assert len(captured) == 1
    assert captured[0]["url"].endswith("/chat/completions")
    assert captured[0]["headers"]["Authorization"] == "Bearer gsk_test_key"
    assert captured[0]["json"]["model"] == "llama-3.1-8b-instant"


def test_generate_answer_falls_back_to_gemini_when_groq_fails(monkeypatch):
    calls = []

    class GeminiResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": "Fallback Gemini answer."}]}}
                ]
            }

    def fake_post(url, headers, json, timeout):
        calls.append(url)
        if "groq.com" in url:
            raise RuntimeError("Groq 429 rate limit")
        return GeminiResponse()

    monkeypatch.setattr(llm_client.httpx, "post", fake_post)
    monkeypatch.setattr(llm_client.settings, "GROQ_API_KEY", "gsk_test_key")
    monkeypatch.setattr(llm_client.settings, "GEMINI_API_KEY", "AIza_test_key")
    monkeypatch.setattr(llm_client.settings, "GEMINI_CHAT_MODEL", "gemini-2.5-flash")

    answer = llm_client.generate_answer("What is the return policy?")

    assert answer == "Fallback Gemini answer."
    assert len(calls) == 2
    assert "groq.com" in calls[0]
    assert "models/gemini-2.5-flash:generateContent" in calls[1]


def test_generate_answer_uses_gemini_directly_when_groq_unconfigured(monkeypatch):
    class GeminiResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": "Direct Gemini answer."}]}}
                ]
            }

    monkeypatch.setattr(llm_client.httpx, "post", lambda *a, **kw: GeminiResponse())
    monkeypatch.setattr(llm_client.settings, "GROQ_API_KEY", "")
    monkeypatch.setattr(llm_client.settings, "GEMINI_API_KEY", "AIza_test_key")

    assert llm_client.generate_answer("Hello") == "Direct Gemini answer."


def test_generate_answer_raises_when_no_keys_configured(monkeypatch):
    monkeypatch.setattr(llm_client.settings, "GROQ_API_KEY", "")
    monkeypatch.setattr(llm_client.settings, "GEMINI_API_KEY", "")

    with pytest.raises(RuntimeError, match="Neither GROQ_API_KEY nor GEMINI_API_KEY"):
        llm_client.generate_answer("Hello")


def test_generate_embedding_returns_768_dimensions_from_gemini(monkeypatch):
    captured = []
    expected_vec = [0.01] * 768

    class FakeResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {"embedding": {"values": expected_vec}}

    def fake_post(url, headers, json, timeout):
        captured.append({"url": url, "headers": headers, "json": json})
        return FakeResponse()

    monkeypatch.setattr(llm_client.httpx, "post", fake_post)
    monkeypatch.setattr(llm_client.settings, "GEMINI_API_KEY", "AIza_test_key")
    monkeypatch.setattr(
        llm_client.settings, "GEMINI_EMBEDDING_MODEL", "gemini-embedding-001"
    )
    monkeypatch.setattr(llm_client.settings, "EMBEDDING_DIMENSIONS", 768)

    vec = llm_client.generate_embedding("12-month warranty policy")

    assert vec == expected_vec
    assert len(vec) == 768
    assert len(captured) == 1
    assert "models/gemini-embedding-001:embedContent" in captured[0]["url"]
    assert captured[0]["headers"]["x-goog-api-key"] == "AIza_test_key"
    assert captured[0]["json"]["outputDimensionality"] == 768


def test_generate_embedding_validates_input_and_dimensions(monkeypatch):
    with pytest.raises(ValueError, match="empty text"):
        llm_client.generate_embedding("   ")

    monkeypatch.setattr(llm_client.settings, "GEMINI_API_KEY", "AIza_test_key")
    monkeypatch.setattr(llm_client.settings, "EMBEDDING_DIMENSIONS", 768)

    class BadDimResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {"embedding": {"values": [0.1, 0.2]}}

    monkeypatch.setattr(llm_client.httpx, "post", lambda *a, **kw: BadDimResponse())

    with pytest.raises(RuntimeError, match="Expected 768 embedding dimensions"):
        llm_client.generate_embedding("warranty")
