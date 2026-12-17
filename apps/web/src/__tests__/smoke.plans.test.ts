import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/plans/route";
import type { Plan } from "@/lib/types";

const { plans } = vi.hoisted(() => {
  const plans: Plan[] = [
    {
      id: "basic",
      name: "Basic Care",
      description: "One consultation per month",
      price: 499,
      durationMonths: 1,
      features: ["One consultation"],
      highlights: ["Monthly"],
    },
  ];
  return { plans };
});

vi.mock("@/lib/store", () => ({
  store: {
    getPlans: vi.fn(async () => plans),
  },
}));

describe("GET /api/plans", () => {
  it("returns the plans from the store with status 200", async () => {
    const res = await GET();

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(plans);
  });
});
