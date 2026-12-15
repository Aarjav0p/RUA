import sys

from core.llm import stream_llm
from plugins.tools import ClientContext, client_context_scope


def _dim(text: str) -> str:
    if sys.stdout.isatty():
        return f"\033[2m{text}\033[0m"
    return text


def _run_turn(prompt: str) -> None:
    started_thinking = False
    started_content = False

    with client_context_scope(ClientContext(source="cli")):
        for event in stream_llm(prompt):
            if event.kind == "thinking":
                if not started_thinking:
                    print(_dim("\n[Thinking]"), flush=True)
                    started_thinking = True
                print(_dim(event.delta), end="", flush=True)
            elif event.kind == "content":
                if not started_content:
                    if started_thinking:
                        print(_dim("\n[/Thinking]\n"), flush=True)
                    print("RUA: ", end="", flush=True)
                    started_content = True
                print(event.delta, end="", flush=True)

    if not started_content:
        print("RUA: ", end="", flush=True)
    print(flush=True)


def main() -> None:
    while True:
        try:
            prompt = input("You: ")
        except (EOFError, KeyboardInterrupt):
            print()
            return

        if not prompt.strip():
            continue

        try:
            _run_turn(prompt)
        except KeyboardInterrupt:
            print()
            return
        except Exception as exc:  # keep the CLI alive on API or network failures
            print(f"\n{_dim('[error]')} {exc}\n", flush=True)


if __name__ == "__main__":
    main()
