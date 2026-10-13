from core.llm import ask_llm


def main() -> None:
    while True:
        prompt = input("You: ")
        response = ask_llm(prompt)
        
        if response.endswith("SHUTDOWN"):
            response = response[:-len("SHUTDOWN")].strip()
            print(f"RUA: {response}")
            break
        
        print(f"RUA: {response}")
        continue


if __name__ == "__main__":
    main()
