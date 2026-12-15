import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Composer } from "./Composer";

describe("Composer", () => {
  it("presents a minimal composer with visible send behavior", () => {
    render(<Composer onSend={vi.fn()} />);

    expect(screen.getByRole("form", { name: "Message RUA" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Attach file" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use microphone" })).not.toBeInTheDocument();
  });

  it("removes the native textarea edge while keeping automatic growth", () => {
    render(<Composer onSend={vi.fn()} />);
    const textarea = screen.getByRole("textbox", { name: "Message RUA" });

    expect(textarea).toHaveClass("border-0");
    expect(textarea).toHaveClass("composer-field");
    expect(textarea).toHaveClass("field-sizing-content");
    expect(textarea).toHaveClass("resize-y");
  });

  it("sends with Enter and inserts a newline with Shift+Enter", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    const textarea = screen.getByRole("textbox", { name: "Message RUA" });

    await user.type(textarea, "hello");
    await user.keyboard("{Enter}");
    expect(onSend).toHaveBeenCalledWith("hello");

    await user.type(textarea, "line one");
    await user.keyboard("{Shift>}{Enter}{/Shift}line two");
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(textarea).toHaveValue("line one\nline two");
  });

  it("ignores Enter while IME composition is active", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    const textarea = screen.getByRole("textbox", { name: "Message RUA" });

    await user.type(textarea, "nihon");
    fireEvent.keyDown(textarea, { key: "Enter", isComposing: true });

    expect(onSend).not.toHaveBeenCalled();
  });

  it("keeps send disabled for empty input", () => {
    render(<Composer onSend={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  });
});
