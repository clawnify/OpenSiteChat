// The allowlist is the only thing standing between a copied snippet and
// somebody else's credits, so its edge cases are tested rather than reasoned
// about. Each case here is a way a real installation goes wrong.

import { describe, expect, it } from "vitest";
import { hashAddress, originAllowed, originHost, wildcardProblem } from "./perimeter.js";

describe("originHost", () => {
  it("accepts what an owner actually types", () => {
    expect(originHost("acme.com")).toBe("acme.com");
    expect(originHost("https://acme.com")).toBe("acme.com");
    expect(originHost("https://www.acme.com")).toBe("acme.com");
    expect(originHost("HTTPS://WWW.Acme.COM/pricing")).toBe("acme.com");
  });

  it("keeps the port, because two dev servers are two origins", () => {
    expect(originHost("http://localhost:5173")).toBe("localhost:5173");
  });

  it("is null for nothing and for nonsense", () => {
    expect(originHost(null)).toBeNull();
    expect(originHost("")).toBeNull();
    expect(originHost("   ")).toBeNull();
  });
});

describe("originAllowed", () => {
  it("refuses everything when the list is empty", () => {
    expect(originAllowed([], "https://acme.com")).toBe(false);
  });

  it("matches with or without www on either side", () => {
    expect(originAllowed(["acme.com"], "https://www.acme.com")).toBe(true);
    expect(originAllowed(["https://www.acme.com"], "https://acme.com")).toBe(true);
  });

  it("does not match a subdomain or a lookalike", () => {
    expect(originAllowed(["acme.com"], "https://shop.acme.com")).toBe(false);
    expect(originAllowed(["acme.com"], "https://acme.com.evil.test")).toBe(false);
    expect(originAllowed(["acme.com"], "https://notacme.com")).toBe(false);
  });

  it("lets *. cover a domain and every subdomain under it, when asked for", () => {
    expect(originAllowed(["*.acme.com"], "https://shop.acme.com")).toBe(true);
    expect(originAllowed(["*.acme.com"], "https://eu.shop.acme.com")).toBe(true);
    expect(originAllowed(["*.acme.com"], "https://www.acme.com")).toBe(true);
    expect(originAllowed(["*.acme.com"], "https://acme.com")).toBe(true);
    expect(originAllowed(["https://*.acme.com"], "https://shop.acme.com")).toBe(true);
    expect(originAllowed(["*.acme.com"], "https://notacme.com")).toBe(false);
    expect(originAllowed(["*.acme.com"], "https://acme.com.evil.test")).toBe(false);
  });

  it("never lets a wildcard cover strangers, even one stored before the check", () => {
    expect(originAllowed(["*.myclawnify.com"], "https://ws-4cc3e4b7.myclawnify.com")).toBe(false);
    expect(originAllowed(["*.vercel.app"], "https://anyone.vercel.app")).toBe(false);
    expect(originAllowed(["*.com"], "https://acme.com")).toBe(false);
    expect(originAllowed(["*.co.uk"], "https://acme.co.uk")).toBe(false);
    expect(originAllowed(["*"], "https://acme.com")).toBe(false);
  });

  it("allows a wildcard under the owner's own address on a shared host", () => {
    expect(originAllowed(["*.ws-4cc3e4b7.myclawnify.com"], "https://preview.ws-4cc3e4b7.myclawnify.com")).toBe(true);
    expect(originAllowed(["ws-4cc3e4b7.myclawnify.com"], "https://ws-4cc3e4b7.myclawnify.com")).toBe(true);
  });

  it("refuses a request with no Origin at all", () => {
    expect(originAllowed(["acme.com"], null)).toBe(false);
    expect(originAllowed(["acme.com"], undefined)).toBe(false);
  });

  it("always allows loopback, so a fresh clone is not dead on arrival", () => {
    expect(originAllowed([], "http://localhost:5173")).toBe(true);
    expect(originAllowed([], "http://127.0.0.1:8794")).toBe(true);
  });
});

describe("hashAddress", () => {
  it("is stable for the same visitor on the same mascot", async () => {
    expect(await hashAddress("1.2.3.4", "key-a")).toBe(await hashAddress("1.2.3.4", "key-a"));
  });

  it("cannot be used to follow one visitor across two mascots", async () => {
    expect(await hashAddress("1.2.3.4", "key-a")).not.toBe(await hashAddress("1.2.3.4", "key-b"));
  });

  it("does not contain the address", async () => {
    expect(await hashAddress("1.2.3.4", "key-a")).not.toContain("1.2.3.4");
  });
});

describe("wildcardProblem", () => {
  it("says nothing about ordinary entries or a wildcard on the owner's own domain", () => {
    expect(wildcardProblem("acme.com")).toBeNull();
    expect(wildcardProblem("myclawnify.com")).toBeNull();
    expect(wildcardProblem("*.acme.com")).toBeNull();
    expect(wildcardProblem("*.acme.co.uk")).toBeNull();
  });

  it("explains what to write instead when a wildcard would cover strangers", () => {
    expect(wildcardProblem("*.myclawnify.com")).toContain("yourname.myclawnify.com");
    expect(wildcardProblem("*.com")).toContain("*.acme.com");
    expect(wildcardProblem("*.co.uk")).toContain("*.acme.com");
  });
});
