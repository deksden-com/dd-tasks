import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";

describe("App foundation health", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders connected status when /api/health returns ok", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, db: "connected" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<App />);
    expect(
      screen.getByRole("heading", { name: "dd-tasks" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveTextContent(
        "connected",
      );
    });
  });
});
