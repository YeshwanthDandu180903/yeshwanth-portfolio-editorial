
import logging
import os
from dotenv import load_dotenv
from groq import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AuthenticationError,
    Groq,
    NotFoundError,
    RateLimitError,
)
from langchain_community.vectorstores import FAISS

# Load environment variables
load_dotenv()

logger = logging.getLogger(__name__)

DEFAULT_PRIMARY_MODEL = "openai/gpt-oss-20b"
DEFAULT_FALLBACK_MODELS = ("openai/gpt-oss-120b", "qwen/qwen3.6-27b")


class AIProviderError(Exception):
    """Structured, user-safe error raised when all configured AI models fail."""

    def __init__(self, code: str, user_message: str, status_code: int = 503):
        super().__init__(user_message)
        self.code = code
        self.user_message = user_message
        self.status_code = status_code


def _load_model_candidates() -> list[str]:
    primary = (os.getenv("GROQ_MODEL") or DEFAULT_PRIMARY_MODEL).strip()
    raw_fallbacks = os.getenv("GROQ_FALLBACK_MODELS")
    if raw_fallbacks is None:
        fallbacks = list(DEFAULT_FALLBACK_MODELS)
    else:
        fallbacks = [m.strip() for m in raw_fallbacks.split(",") if m.strip()]

    candidates: list[str] = []
    for model in [primary, *fallbacks]:
        if model and model not in candidates:
            candidates.append(model)
    return candidates


class PortfolioAgent:
    def __init__(self):
        self.api_key = os.getenv("GROQ_API_KEY")
        if not self.api_key:
            raise ValueError("GROQ_API_KEY environment variable not set")

        timeout_seconds = float(os.getenv("GROQ_TIMEOUT_SECONDS", "15"))
        self.client = Groq(
            api_key=self.api_key,
            timeout=timeout_seconds,
            max_retries=1,
        )
        self.models = _load_model_candidates()
        self.active_model = None
        self.system_prompt = self._load_system_prompt()

        # Initialize as None for lazy loading
        self.embeddings = None
        self.vector_store = None
        self.vector_store_error = None
        logger.info("Agent initialized with models: %s", ", ".join(self.models))

    def get_status(self) -> dict:
        return {
            "agent_ready": True,
            "vector_store_loaded": self.vector_store is not None,
            "models_configured": self.models,
            "active_model": self.active_model,
        }

    def _lazy_load(self):
        if self.vector_store is not None:
            return

        logger.info("Lazy loading vector store...")
        try:
            from langchain_community.embeddings import FastEmbedEmbeddings

            current_dir = os.path.dirname(os.path.abspath(__file__))
            index_path = os.path.join(current_dir, "faiss_index")

            if not os.path.exists(index_path):
                logger.warning("Index not found at %s; checking fallback rag_backend/faiss_index", index_path)
                root_dir = os.path.dirname(current_dir)
                index_path = os.path.join(root_dir, "rag_backend", "faiss_index")

            self.embeddings = FastEmbedEmbeddings(model_name="BAAI/bge-small-en-v1.5")
            # Allow dangerous deserialization because we created the index ourselves locally
            self.vector_store = FAISS.load_local(
                index_path,
                self.embeddings,
                allow_dangerous_deserialization=True,
            )
            self.vector_store_error = None
            logger.info("Vector store loaded successfully.")
        except Exception as e:
            self.vector_store_error = str(e)
            logger.warning("Could not load vector store; continuing with system prompt only: %s", e)
            self.vector_store = None

    def _load_system_prompt(self):
        try:
            current_dir = os.path.dirname(os.path.abspath(__file__))
            file_path = os.path.join(current_dir, "context_engineering_prompt_new_file.md")

            with open(file_path, "r", encoding="utf-8") as f:
                return f.read()
        except FileNotFoundError:
            return "You are a helpful assistant for Yeshwanth's portfolio."

    def _load_linkedin_prompt(self):
        try:
            current_dir = os.path.dirname(os.path.abspath(__file__))
            file_path = os.path.join(current_dir, "linkedin_prompt.md")

            with open(file_path, "r", encoding="utf-8") as f:
                return f.read()
        except FileNotFoundError:
            return "You are a helpful assistant for generating LinkedIn content."

    def _generate_completion(self, messages: list[dict], temperature: float = 0.5, max_tokens: int = 512) -> str:
        """Call Groq across configured models with graceful fallback and safe errors."""
        last_error_code = "service_unavailable"
        last_status = 503

        for model in self.models:
            try:
                logger.info("Attempting completion with model: %s", model)
                chat_completion = self.client.chat.completions.create(
                    messages=messages,
                    model=model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )

                content = (chat_completion.choices[0].message.content or "").strip()
                if not content:
                    logger.warning("Model %s returned empty content; trying fallback.", model)
                    last_error_code = "empty_response"
                    last_status = 502
                    continue

                usage = getattr(chat_completion, "usage", None)
                if usage:
                    logger.info(
                        "Token usage (%s) -> prompt: %s, completion: %s, total: %s",
                        model,
                        usage.prompt_tokens,
                        usage.completion_tokens,
                        usage.total_tokens,
                    )

                self.active_model = model
                return content

            except AuthenticationError as e:
                logger.exception("Groq authentication failed: %s", e)
                raise AIProviderError(
                    code="auth_error",
                    user_message="The AI assistant is temporarily misconfigured. Please try again later or email yeshwanthdandu2003@gmail.com.",
                    status_code=503,
                ) from e

            except NotFoundError as e:
                logger.warning("Model '%s' not found or inaccessible; trying next fallback. Details: %s", model, e)
                last_error_code = "model_unavailable"
                last_status = 503
                continue

            except RateLimitError as e:
                logger.warning("Rate limited on model '%s'; trying next fallback. Details: %s", model, e)
                last_error_code = "rate_limited"
                last_status = 429
                continue

            except APITimeoutError as e:
                logger.warning("Timeout on model '%s'; trying next fallback. Details: %s", model, e)
                last_error_code = "timeout"
                last_status = 504
                continue

            except APIConnectionError as e:
                logger.warning("Connection error on model '%s'; trying next fallback. Details: %s", model, e)
                last_error_code = "upstream_unreachable"
                last_status = 502
                continue

            except APIStatusError as e:
                logger.warning(
                    "Groq API error on model '%s' (status=%s); trying next fallback. Details: %s",
                    model,
                    getattr(e, "status_code", "unknown"),
                    e,
                )
                last_error_code = "provider_error"
                last_status = 502
                continue

            except Exception as e:
                logger.exception("Unexpected error on model '%s': %s", model, e)
                last_error_code = "service_unavailable"
                last_status = 503
                continue

        if last_error_code == "rate_limited":
            msg = "The AI assistant is temporarily busy due to high demand. Please retry in a moment."
        elif last_error_code == "timeout":
            msg = "The AI service took too long to respond. Please try again."
        else:
            msg = "The AI service is temporarily unavailable. Please try again shortly."

        raise AIProviderError(code=last_error_code, user_message=msg, status_code=last_status)

    def generate_linkedin_content(self):
        self._lazy_load()
        system_prompt = self._load_linkedin_prompt()

        context = ""
        if self.vector_store:
            try:
                docs = self.vector_store.similarity_search("recent AI projects RAG systems deployment learning", k=4)
                context = "\n\n".join([doc.page_content for doc in docs])
            except Exception as e:
                logger.warning("Error retrieving context for LinkedIn content: %s", e)

        if context:
            system_prompt += f"\n\n## RELEVANT PORTFOLIO CONTEXT:\n{context}\n\n"

        return self._generate_completion(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": "Generate the LinkedIn content previews now."},
            ],
            temperature=0.5,
            max_tokens=1024,
        )

    def get_response(self, user_query):
        self._lazy_load()
        self.system_prompt = self._load_system_prompt()

        context = ""
        if self.vector_store:
            try:
                docs = self.vector_store.similarity_search(user_query, k=6)
                context = "\n\n".join([doc.page_content for doc in docs])
            except Exception as e:
                logger.warning("Error retrieving context: %s", e)

        final_system_prompt = self.system_prompt
        if context:
            final_system_prompt += f"\n\n## RELEVANT CONTEXT FROM RESUME/PORTFOLIO:\n{context}\n\n"

        final_system_prompt += f"""

        ## INSTRUCTION FOR RESPONSE:
        User Question: "{user_query}"

        Using the above context (if relevant) and your general knowledge, answer the question.

        CRITICAL TOKEN-SAVING RULES:
        1. BE EXTREMELY CONCISE. Aim for 1-2 sentences max.
        2. NO LISTS unless absolutely necessary.
        3. DIRECT ANSWER ONLY.
        4. STOP generating as soon as the answer is complete.
        5. NO MARKDOWN BOLD/ITALICS. Use double quotes (" ") for highlighting.

        NEGATIVE CONSTRAINTS (STRICT):
        - DO NOT add a "Skills" section unless the user asks for skills OR role fitness OR project details (mentioning tech stack is required for projects).
        - DO NOT list "Projects" unless the user asks for projects OR asks about role fitness. If asking about role fitness, you MUST mention relevant project names.
        - DO NOT repeat the answer in bullet points if you already wrote a sentence.
        - IF THE QUESTION IS ABOUT A DATE, PROVIDE THE DATE ONLY.
        """

        return self._generate_completion(
            messages=[
                {"role": "system", "content": final_system_prompt},
                {"role": "user", "content": user_query},
            ],
            temperature=0.5,
            max_tokens=512,
        )

if __name__ == "__main__":
    # fast test
    try:
        agent = PortfolioAgent()
        print("Agent initialized. Type 'quit' to exit.")
        while True:
            user_input = input("You: ")
            if user_input.lower() in ["quit", "exit"]:
                break
            response = agent.get_response(user_input)
            print(f"AI: {response}")
    except ValueError as e:
        print(e)
