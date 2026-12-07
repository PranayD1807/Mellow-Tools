import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import NotFound from "./NotFound";
import { renderWithProviders } from "@/test/testUtils";

describe("NotFound page", () => {
  it("renders 404 message and navigates home when Go Home is clicked", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/" element={<div>Home Destination</div>} />
        <Route path="*" element={<NotFound />} />
      </Routes>,
      { route: "/missing-page" }
    );

    expect(screen.getByText(/Looks like you've wandered off the map/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /go home/i }));
    expect(await screen.findByText("Home Destination")).toBeInTheDocument();
  });
});
