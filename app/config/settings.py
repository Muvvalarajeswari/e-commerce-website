from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Project root: indian-ecommerce-support-chatbot/
PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    APP_NAME: str = "Indian E-commerce Support Chatbot"
    APP_ENV: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str

    # Primary chat LLM (Groq) and embeddings + backup chat (Gemini)
    GROQ_API_KEY: str = ""
    GROQ_CHAT_MODEL: str = "openai/gpt-oss-20b"
    GROQ_BASE_URL: str = "https://api.groq.com/openai/v1"

    GEMINI_API_KEY: str = ""
    GEMINI_CHAT_MODEL: str = "gemini-flash-lite-latest"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"
    GEMINI_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta"
    EMBEDDING_DIMENSIONS: int = 768

    UPLOAD_DIR: str = "storage/uploads"
    MAX_UPLOAD_SIZE_MB: int = 20
    TOP_K: int = 5

    APP_SECRET_KEY: str

    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""

    # Fixed administrator account
    ADMIN_USERNAME: str
    ADMIN_EMAIL: str
    ADMIN_PASSWORD_HASH: str

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()
