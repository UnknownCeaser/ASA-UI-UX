#!/usr/bin/env python3
"""
color-extract.py — Layer 2 of the Style Dropper pipeline.

Renders an HTML file at 1440px width via Playwright (headless Chromium),
then uses Color Thief to extract a semantic color palette.

Output: JSON to stdout — { vibrant, muted, darkVibrant, lightVibrant, dominant }

Usage: python3 color-extract.py /path/to/design.html
"""

import sys
import json
import tempfile
import os

def extract_palette(html_path: str) -> dict:
    try:
        from playwright.sync_api import sync_playwright
        from colorthief import ColorThief

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.goto(f"file://{os.path.abspath(html_path)}")
            page.wait_for_timeout(500)  # brief settle for fonts/animations

            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                screenshot_path = tmp.name

            page.screenshot(path=screenshot_path, full_page=False)
            browser.close()

        cf = ColorThief(screenshot_path)
        dominant = cf.get_color(quality=1)
        palette = cf.get_palette(color_count=6, quality=1)

        # Sort by perceived brightness to map to semantic roles
        def brightness(rgb):
            return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]

        sorted_palette = sorted(palette, key=brightness)

        def rgb_to_hex(rgb):
            return "#{:02X}{:02X}{:02X}".format(*rgb)

        result = {
            "dominant": rgb_to_hex(dominant),
            "darkVibrant": rgb_to_hex(sorted_palette[0]) if sorted_palette else None,
            "muted": rgb_to_hex(sorted_palette[len(sorted_palette)//3]) if sorted_palette else None,
            "vibrant": rgb_to_hex(sorted_palette[2*len(sorted_palette)//3]) if sorted_palette else None,
            "lightVibrant": rgb_to_hex(sorted_palette[-1]) if sorted_palette else None,
        }

        os.unlink(screenshot_path)
        return result

    except ImportError as e:
        # Playwright or ColorThief not installed — return empty
        return {"error": f"Missing dependency: {e}"}
    except Exception as e:
        return {"error": str(e)}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: color-extract.py <html_file>"}))
        sys.exit(1)

    result = extract_palette(sys.argv[1])
    print(json.dumps(result))
