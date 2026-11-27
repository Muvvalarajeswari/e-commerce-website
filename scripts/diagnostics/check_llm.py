# scripts/diagnostics/check_llm.py
from app.llm.client import check_llm_connection


def main() -> None:
    print("Checking Groq & Gemini LLM/Embedding configuration...")
    result = check_llm_connection()

    if not result["groq_configured"]:
        print("WARNING: GROQ_API_KEY is not set.")
    else:
        print("SUCCESS: Groq primary chat answer:", result["chat_answer"])

    if not result["gemini_configured"]:
        print("WARNING: GEMINI_API_KEY is not set.")
    else:
        print("SUCCESS: Gemini backup chat answer:", result["backup_chat_answer"])
        print("SUCCESS: Gemini embedding dimensions:", result["embedding_dimensions"])


if __name__ == "__main__":
    main()
