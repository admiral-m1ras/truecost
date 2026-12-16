import { afterEach, describe, expect, it, vi } from "vitest";
import { isMock } from "./adaption";

describe("isMock", () => {
  afterEach(() => vi.unstubAllEnvs());
  const withKey = (key: string) => {
    vi.stubEnv("MOCK_AI", "");
    vi.stubEnv("ADAPTION_API_KEY", key);
    return isMock();
  };
  it("no key, or a placeholder from .env.example, runs the demo", () => {
    expect(withKey("")).toBe(true);
    expect(withKey("  ")).toBe(true);
    expect(withKey("pt_live_xxx")).toBe(true);
    expect(withKey("pt_live_...")).toBe(true);
  });
  it("a real-looking key calls the API", () => {
    expect(withKey("pt_live_9fA3kQ7zL2mN8pR4")).toBe(false);
  });
  it("MOCK_AI=1 always runs the demo", () => {
    vi.stubEnv("MOCK_AI", "1");
    vi.stubEnv("ADAPTION_API_KEY", "pt_live_9fA3kQ7zL2mN8pR4");
    expect(isMock()).toBe(true);
  });
});
