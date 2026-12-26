import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { describe, expect, it } from "vitest";
import { StorefrontHeader } from "../client/src/components/storefront/StorefrontChrome";

function renderHeader(portal = false) {
  return renderToStaticMarkup(
    createElement(
      Router,
      { ssrPath: portal ? "/portal" : "/" },
      createElement(StorefrontHeader, { portal })
    )
  );
}

describe("public storefront navigation", () => {
  it("renders Admin Login at the existing manufacturer sign-in URL", () => {
    const html = renderHeader();
    expect(html).toMatch(/href="\/staff-login"[^>]*>[\s\S]*?Admin Login<\/a>/);
    expect(html).not.toContain("Staff sign in");
  });

  it("keeps distributor access separate from the ERP login", () => {
    const html = renderHeader();
    expect(html).toMatch(/href="\/client-auth"[^>]*>Distributor access<\/a>/);
    expect(html).toContain('aria-label="Storefront navigation"');
  });

  it("preserves distributor portal navigation and cart count", () => {
    const html = renderToStaticMarkup(
      createElement(
        Router,
        { ssrPath: "/portal" },
        createElement(StorefrontHeader, { portal: true, cartCount: 2 })
      )
    );
    expect(html).toContain('href="/store"');
    expect(html).toContain('aria-label="2 cart items"');
    expect(html).not.toContain('href="/staff-login"');
  });
});
