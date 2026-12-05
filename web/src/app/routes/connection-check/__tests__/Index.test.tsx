import ConnectionCheckRoute from "@/app/routes/connection-check/Index";
import { fireEvent, render, screen } from "@testing-library/react";

const apiMocks = vi.hoisted(() => ({
  post: vi.fn(),
  baseURL: "https://api.example.test/api",
}));

vi.mock("@/config/axios", () => ({
  default: {
    post: apiMocks.post,
    defaults: { baseURL: apiMocks.baseURL },
  },
}));

describe("temporary API connection check", () => {
  beforeEach(() => {
    apiMocks.post.mockReset();
  });

  it("posts to the health endpoint and displays the response", async () => {
    apiMocks.post.mockResolvedValue({
      status: 200,
      data: {
        success: true,
        message: "API is running",
        data: { status: "ok" },
      },
    });

    render(<ConnectionCheckRoute />);

    expect(
      screen.getByText("https://api.example.test/api"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Check API connection" }),
    );

    expect(apiMocks.post).toHaveBeenCalledWith("/health");
    expect(
      await screen.findByRole("status", { name: "API response" }),
    ).toHaveTextContent('"status": 200');
    expect(
      screen.getByRole("status", { name: "API response" }),
    ).toHaveTextContent('"message": "API is running"');
  });

  it("displays request errors on the page", async () => {
    apiMocks.post.mockRejectedValue(new Error("Network Error"));

    render(<ConnectionCheckRoute />);
    fireEvent.click(
      screen.getByRole("button", { name: "Check API connection" }),
    );

    expect(
      await screen.findByRole("status", { name: "API response" }),
    ).toHaveTextContent('"error": "Network Error"');
  });
});
