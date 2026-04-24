import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";

describe("Design System - CSS Foundation", () => {
  const globalsCss = readFileSync(
    join(__dirname, "..", "globals.css"),
    "utf-8"
  );

  describe("Brand color tokens in globals.css", () => {
    it("defines --brand-primary: #BB0000", () => {
      expect(globalsCss).toContain("--brand-primary: #BB0000");
    });

    it("defines --brand-primary-hover: #9A0000", () => {
      expect(globalsCss).toContain("--brand-primary-hover: #9A0000");
    });

    it("defines --brand-primary-light: #FEE2E2", () => {
      expect(globalsCss).toContain("--brand-primary-light: #FEE2E2");
    });

    it("defines --brand-secondary: #CA8A04", () => {
      expect(globalsCss).toContain("--brand-secondary: #CA8A04");
    });

    it("defines --brand-secondary-hover: #A16207", () => {
      expect(globalsCss).toContain("--brand-secondary-hover: #A16207");
    });

    it("defines --brand-secondary-light: #FEF9C3", () => {
      expect(globalsCss).toContain("--brand-secondary-light: #FEF9C3");
    });

    it("defines --brand-secondary-text: #92400E", () => {
      expect(globalsCss).toContain("--brand-secondary-text: #92400E");
    });
  });

  describe("Semantic color tokens", () => {
    it("defines --success: #16A34A", () => {
      expect(globalsCss).toContain("--color-success: #16A34A");
    });

    it("defines --warning: #CA8A04", () => {
      expect(globalsCss).toContain("--color-warning: #CA8A04");
    });

    it("defines --error: #DC2626", () => {
      expect(globalsCss).toContain("--color-error: #DC2626");
    });

    it("defines --info: #2563EB", () => {
      expect(globalsCss).toContain("--color-info: #2563EB");
    });

    it("defines --line-green: #06C755", () => {
      expect(globalsCss).toContain("--color-line-green: #06C755");
    });
  });

  describe("Background and font settings", () => {
    it("sets background to off-white #FAFAF9", () => {
      expect(globalsCss).toContain("--background: #FAFAF9");
    });

    it("does not contain dark mode media query", () => {
      expect(globalsCss).not.toContain("prefers-color-scheme: dark");
    });

    it("does not reference Geist font", () => {
      expect(globalsCss).not.toContain("geist");
    });
  });
});

describe("Design System - Component Brand Compliance", () => {
  const notificationBellTsx = readFileSync(
    join(__dirname, "../../components/notifications/NotificationBell.tsx"),
    "utf-8"
  );

  it("NotificationBell uses hover:text-brand-primary instead of hover:text-stone-900", () => {
    expect(notificationBellTsx).toContain("hover:text-brand-primary");
    expect(notificationBellTsx).not.toContain("hover:text-stone-900");
  });
});

describe("Design System - Layout", () => {
  const layoutTsx = readFileSync(
    join(__dirname, "..", "layout.tsx"),
    "utf-8"
  );

  it("imports localFont from next/font/local", () => {
    expect(layoutTsx).toContain("next/font/local");
  });

  it("loads local Noto Sans and Noto Serif font files", () => {
    expect(layoutTsx).toContain("NotoSansCJKjp-Regular.otf");
    expect(layoutTsx).toContain("NotoSerifCJKjp-Bold.otf");
  });

  it("does not import Geist fonts", () => {
    expect(layoutTsx).not.toMatch(/import.*Geist/);
  });

  it("sets html lang to ja", () => {
    expect(layoutTsx).toContain('lang="ja"');
  });

  it("has title containing 建設円陣", () => {
    expect(layoutTsx).toContain("建設円陣");
  });
});
