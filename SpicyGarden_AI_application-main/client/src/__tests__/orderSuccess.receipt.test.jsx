import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiPost: vi.fn(),
  clearSession: vi.fn(),
}));

vi.mock("../lib/api", () => ({
  default: { post: mocks.apiPost },
}));
vi.mock("../hooks/useSession", () => ({
  default: () => ({ clearSession: mocks.clearSession }),
}));
vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

import OrderSuccess from "../pages/kiosk/OrderSuccess";

describe("OrderSuccess receipt ownership adapter", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.apiPost.mockReset().mockResolvedValue({ data: { success: true } });
    mocks.clearSession.mockReset();
  });

  it("keeps automatic receipt delivery working with the checkout kiosk session", async () => {
    localStorage.setItem("spicy_garden_last_order", JSON.stringify({
      orderId: "507f1f77bcf86cd799439011",
      orderNumber: "SG-1001",
      sessionId: "KS-OWNER",
      email: "customer@example.com",
      grandTotal: 105,
      emailSent: false,
    }));

    render(
      <MemoryRouter initialEntries={["/order-success"]}>
        <OrderSuccess />
      </MemoryRouter>
    );

    await waitFor(() => expect(mocks.apiPost).toHaveBeenCalledTimes(1));
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/orders/507f1f77bcf86cd799439011/email-receipt",
      { sessionId: "KS-OWNER" }
    );
    expect(mocks.apiPost.mock.calls[0][1]).not.toHaveProperty("email");
    expect(await screen.findByText("Bill sent successfully to your email.")).toBeTruthy();
  });
});
