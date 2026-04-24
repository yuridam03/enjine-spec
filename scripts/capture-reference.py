"""参考サイト全ページのスクリーンショットを取得するスクリプト"""
import asyncio
from playwright.async_api import async_playwright

BASE_URL = "https://kensetsu-engine.jp"
OUTPUT_DIR = "docs/reference-site/screenshots"

PAGES = [
    ("/", "01_top"),
    ("/about", "02_about"),
    ("/faq", "03_faq"),
    ("/terms", "04_terms"),
    ("/trade-law", "05_trade-law"),
    ("/privacypolicy", "06_privacypolicy"),
    ("/form/inquiry", "07_inquiry"),
]

VIEWPORTS = [
    ("sp", 375, 812),
    ("pc", 1440, 900),
]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()

        for device_name, width, height in VIEWPORTS:
            context = await browser.new_context(
                viewport={"width": width, "height": height},
                device_scale_factor=2,
            )
            page = await context.new_page()

            for path, slug in PAGES:
                url = f"{BASE_URL}{path}"
                print(f"Capturing {url} ({device_name})...")
                try:
                    await page.goto(url, wait_until="networkidle", timeout=30000)
                    await page.wait_for_timeout(1500)
                    filename = f"{OUTPUT_DIR}/{slug}_{device_name}.png"
                    await page.screenshot(path=filename, full_page=True)
                    print(f"  -> {filename}")
                except Exception as e:
                    print(f"  ERROR: {e}")

            await context.close()

        await browser.close()
        print("Done!")


asyncio.run(main())
