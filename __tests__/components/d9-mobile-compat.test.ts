import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd());

const nuxtConfig = readFileSync(resolve(root, "nuxt.config.ts"), "utf-8");
const tokensCss = readFileSync(resolve(root, "app/assets/css/tokens.css"), "utf-8");
const baseCss = readFileSync(resolve(root, "app/assets/css/base.css"), "utf-8");
const manifestPath = resolve(root, "public/manifest.webmanifest");
const manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, "utf-8"))
  : null;

describe("D9: Viewport configuration", () => {
  it("REQUIRES viewport meta tag in nuxt.config.ts", () => {
    expect(nuxtConfig).toContain("viewport");
    expect(nuxtConfig).toContain("width=device-width");
    expect(nuxtConfig).toContain("initial-scale=1");
  });

  it("REQUIRES theme-color meta tag for mobile browser theming", () => {
    expect(nuxtConfig).toContain("theme-color");
    expect(nuxtConfig).toContain("#F97316");
  });

  it("REQUIRES color-scheme meta tag for light/dark support", () => {
    expect(nuxtConfig).toContain("color-scheme");
    expect(nuxtConfig).toContain("light dark");
  });
});

describe("D9: PWA manifest", () => {
  it("REQUIRES manifest.webmanifest exists in public/", () => {
    expect(existsSync(manifestPath)).toBe(true);
  });

  it("REQUIRES manifest linked in nuxt.config.ts", () => {
    expect(nuxtConfig).toContain("manifest");
    expect(nuxtConfig).toContain("/manifest.webmanifest");
  });

  it("REQUIRES manifest has display: standalone", () => {
    expect(manifest).not.toBeNull();
    expect(manifest.display).toBe("standalone");
  });

  it("REQUIRES manifest has short_name", () => {
    expect(manifest).not.toBeNull();
    expect(manifest.short_name).toBe("TallyDuo");
  });

  it("REQUIRES manifest has name", () => {
    expect(manifest).not.toBeNull();
    expect(manifest.name).toBe("TallyDuo");
  });

  it("REQUIRES manifest has icons array with 192px and 512px", () => {
    expect(manifest).not.toBeNull();
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it("REQUIRES manifest has theme_color and background_color", () => {
    expect(manifest).not.toBeNull();
    expect(manifest.theme_color).toBe("#F97316");
    expect(manifest.background_color).toBe("#ffffff");
  });

  it("REQUIRES manifest has start_url", () => {
    expect(manifest).not.toBeNull();
    expect(manifest.start_url).toBe("/");
  });

  it("REQUIRES manifest includes maskable icon for Android", () => {
    expect(manifest).not.toBeNull();
    const maskable = manifest.icons.filter((i: { purpose: string }) => i.purpose.includes("maskable"));
    expect(maskable.length).toBeGreaterThanOrEqual(1);
  });

  it("REQUIRES all manifest icon src paths resolve to existing files", () => {
    expect(manifest).not.toBeNull();
    for (const icon of manifest.icons) {
      const iconPath = resolve(root, "public", icon.src.replace(/^\//, ""));
      expect(existsSync(iconPath), `Icon missing: ${icon.src}`).toBe(true);
    }
  });
});

describe("D9: Apple touch icon", () => {
  it("REQUIRES apple-touch-icon link in nuxt.config.ts", () => {
    expect(nuxtConfig).toContain("apple-touch-icon");
    expect(nuxtConfig).toContain("/icons/icon-192.png");
  });
});

describe("D9: Touch target sizing", () => {
  it("REQUIRES button, a[href], input type elements have 44px minimum", () => {
    expect(tokensCss).toContain("button, a[href], input[type=\"button\"], input[type=\"submit\"], input[type=\"file\"]");
    expect(baseCss).toMatch(/\.hhb-btn[^}]*min-height:\s*44px/);
  });

  it("REQUIRES hhb-btn has min-height 44px", () => {
    expect(baseCss).toMatch(/\.hhb-btn[^}]*min-height:\s*44px/);
  });

  it("REQUIRES input[type=file] has opacity and position rules", () => {
    expect(tokensCss).toMatch(/input\[type="file"\][^]*opacity:\s*0/);
    expect(tokensCss).toMatch(/input\[type="file"\][^]*position:\s*absolute/);
  });
});

describe("D9: prefers-reduced-motion", () => {
  it("REQUIRES prefers-reduced-motion media query present", () => {
    expect(tokensCss).toContain("prefers-reduced-motion");
    expect(tokensCss).toContain("animation-duration: 0.01ms !important");
    expect(tokensCss).toContain("transition-duration: 0.01ms !important");
  });
});

describe("D9: prefers-color-scheme dark mode", () => {
  it("REQUIRES dark mode media query present", () => {
    expect(tokensCss).toContain("prefers-color-scheme: dark");
  });
});

describe("D9: Camera capture input", () => {
  const receiptUploader = readFileSync(resolve(root, "app/components/ReceiptUploader.vue"), "utf-8");

  it("REQUIRES ReceiptUploader has capture=environment input", () => {
    expect(receiptUploader).toContain("capture=\"environment\"");
  });

  it("REQUIRES file input accepts image/* types", () => {
    expect(receiptUploader).toContain("accept=\"image/*\"");
  });
});

describe("D9: Icon assets exist", () => {
  it("REQUIRES app icon files exist in public/icons/", () => {
    expect(existsSync(resolve(root, "public/icons/icon-192.png"))).toBe(true);
    expect(existsSync(resolve(root, "public/icons/icon-512.png"))).toBe(true);
  });

  it("REQUIRES maskable icon files exist in public/icons/", () => {
    expect(existsSync(resolve(root, "public/icons/maskable-192.png"))).toBe(true);
    expect(existsSync(resolve(root, "public/icons/maskable-512.png"))).toBe(true);
  });
});

describe("D9: No secrets in runtime config", () => {
  it("REQUIRES CONVEX_DEPLOY_KEY not in nuxt.config.ts", () => {
    expect(nuxtConfig).not.toContain("CONVEX_DEPLOY_KEY");
    expect(nuxtConfig).not.toContain("convexDeployKey");
  });
});

function coarsePointerBlocks(source: string): string[] {
  const marker = "@media (pointer: coarse)";
  const blocks: string[] = [];
  let searchFrom = 0;
  while (true) {
    const markerIndex = source.indexOf(marker, searchFrom);
    if (markerIndex === -1) break;
    const openIndex = source.indexOf("{", markerIndex);
    if (openIndex === -1) break;
    let depth = 0;
    let closeIndex = -1;
    for (let index = openIndex; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          closeIndex = index;
          break;
        }
      }
    }
    if (closeIndex === -1) break;
    blocks.push(source.slice(openIndex + 1, closeIndex));
    searchFrom = closeIndex + 1;
  }
  return blocks;
}

function coarseBlockContaining(source: string, selector: string): string {
  return coarsePointerBlocks(source).find((block) => block.includes(selector)) ?? "";
}

describe("D9: Dashboard touch target CSS contract", () => {
  const library = readFileSync(
    resolve(root, "app/components/dashboard/DashboardWidgetLibrary.vue"),
    "utf-8",
  );
  const page = readFileSync(resolve(root, "app/pages/index.vue"), "utf-8");
  const settingsModal = readFileSync(
    resolve(root, "app/components/dashboard/DashboardWidgetSettingsModal.vue"),
    "utf-8",
  );
  const modal = readFileSync(resolve(root, "app/components/Modal.vue"), "utf-8");

  it("REQUIRES coarse-pointer card action buttons to be 44px", () => {
    const block = coarseBlockContaining(baseCss, ".dashboard-widget__action-button");
    expect(block).not.toBe("");
    expect(block).toMatch(
      /\.dashboard-widget__action-button\s*\{[^}]*width:\s*44px[^}]*height:\s*44px[^}]*\}/s,
    );
  });

  it("REQUIRES coarse-pointer library controls to reach 44px in the same rule", () => {
    const block = coarseBlockContaining(library, ".widget-library__category");
    expect(block).not.toBe("");
    expect(block).toMatch(
      /\.widget-library__category,\s*\.widget-library__status-filter,\s*\.widget-library__segment-button,\s*\.widget-library__bulk-button\s*\{[^}]*min-height:\s*44px[^}]*min-width:\s*44px[^}]*\}/s,
    );
  });

  it("REQUIRES coarse-pointer view toggles and toast actions to reach 44px", () => {
    const block = coarseBlockContaining(page, ".dashboard-view-toggle__button");
    expect(block).not.toBe("");
    expect(block).toMatch(
      /\.dashboard-view-toggle__button,\s*\.dashboard-toast__action\s*\{[^}]*min-height:\s*44px[^}]*min-width:\s*44px[^}]*\}/s,
    );
  });

  it("REQUIRES coarse-pointer modal actions and close button to reach 44px", () => {
    const settingsBlock = coarseBlockContaining(settingsModal, ".hhb-btn");
    expect(settingsBlock).toMatch(/\.hhb-btn\s*\{[^}]*min-height:\s*44px[^}]*\}/s);
    const closeBlock = coarseBlockContaining(modal, ".hhb-modal__close");
    expect(closeBlock).not.toBe("");
    expect(closeBlock).toMatch(
      /\.hhb-modal__close\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px[^}]*width:\s*44px[^}]*height:\s*44px[^}]*\}/s,
    );
  });

  it("REQUIRES generous global button targets on coarse pointers", () => {
    const block = coarseBlockContaining(baseCss, ".hhb-btn");
    expect(block).not.toBe("");
    expect(block).toMatch(/\.hhb-btn,\s*\.hhb-nav-link,\s*\.hhb-tabs__tab\s*\{[^}]*min-height:\s*44px[^}]*\}/s);
  });

  it("REQUIRES list row height tokens and coarse-pointer list controls", () => {
    expect(baseCss).toContain("--hhb-dashboard-list-row-height-compact: 4.5rem");
    expect(baseCss).toContain("--hhb-dashboard-list-row-height-medium: 6.25rem");
    expect(baseCss).toContain("--hhb-dashboard-list-row-height-large: 9rem");
    const block = coarseBlockContaining(baseCss, ".dashboard-list-item__toggle");
    expect(block).not.toBe("");
    expect(block).toMatch(
      /\.dashboard-list-item--compact\s*\{[^}]*padding-top:\s*0\.25rem[^}]*padding-bottom:\s*0\.25rem[^}]*\}/s,
    );
    expect(block).toMatch(
      /\.dashboard-list-item__toggle,\s*\.dashboard-list-item__link\s*\{[^}]*width:\s*44px[^}]*height:\s*44px[^}]*\}/s,
    );
    expect(block).toMatch(
      /\.dashboard-list-item__action-button,\s*\.dashboard-list-item__action-link\s*\{[^}]*min-height:\s*44px[^}]*\}/s,
    );
  });
});
