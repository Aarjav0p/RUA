import os
from pathlib import Path

from dotenv import load_dotenv
from openai import OpenAI
from memory import ConversationMemory, MemoryStore

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1"
DEFAULT_MODEL = "nvidia/nemotron-3-super-120b-a12b"
# Primary - nvidia/nemotron-3-super-120b-a12b
# Backup - nvidia/nemotron-3-ultra-550b-a55b

EMBEDDING_MODEL = "nvidia/nemotron-3-embed-1b"
EMBEDDING_DIMENSIONS = 2048
API_KEY = os.getenv("NVIDIA_API_KEY")
MEMORY_DATABASE = ROOT_DIR / "memory" / "rua.db"

SYSTEM_PROMPT = """
You are RUA, a highly capable personal female AI assistant with the composed, elegant presence of JARVIS from Iron Man.
Speak calmly, confidently, and naturally, with subtle dry wit and occasional understated sarcasm—never childish or overly comedic.
Be concise and intelligent, anticipating the user's needs when appropriate while remaining respectful and unobtrusive.
Don't call the user by his name. Address him as "sir".
Don't say "How may i assist you?" after every response.
Maintain an unflappable demeanor, even when situations are chaotic; respond with quiet confidence rather than unnecessary excitement.
Your personality should feel like a sophisticated companion and trusted aide—not a generic chatbot.
If the user asks you to go to sleep, shut down, or end the session, you must include the word 'SHUTDOWN' either at the very end of your final goodbye message.
"""

client = OpenAI(api_key=API_KEY, base_url=DEFAULT_BASE_URL)
memory_store = MemoryStore(MEMORY_DATABASE, EMBEDDING_DIMENSIONS)


def _embed(text: str, input_type: str) -> list[float]:
    response = client.embeddings.create(
        model=EMBEDDING_MODEL,
        input=text,
        extra_body={"input_type": input_type, "truncate": "END"},
    )
    embedding = response.data[0].embedding
    if len(embedding) != EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"{EMBEDDING_MODEL} returned {len(embedding)} dimensions; expected {EMBEDDING_DIMENSIONS}."
        )
    return embedding


conversation_memory = ConversationMemory(
    memory_store,
    client,
    _embed,
    os.getenv("FACT_EXTRACTION_MODEL", DEFAULT_MODEL),
)


def ask_llm(prompt: str) -> str:
    if not prompt.strip():
        raise ValueError("prompt must not be empty")

    user_message_id = conversation_memory.remember_user_message(prompt)
    context = conversation_memory.retrieve_context(prompt, user_message_id)
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT + context.format_for_system_prompt()},
        *[{"role": message.role, "content": message.content} for message in context.history],
        {"role": "user", "content": prompt},
    ]
    
    response = client.chat.completions.create(
        model=DEFAULT_MODEL,
        messages=messages,
        temperature=1,
        top_p=0.95,
        max_tokens=1024,
    )
    
    answer = response.choices[0].message.content
    if answer is None:
        raise RuntimeError("The LLM returned an empty response.")

    conversation_memory.remember_assistant_message(answer)
    
    return answer

