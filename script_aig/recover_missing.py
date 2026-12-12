import asyncio
import json
from pathlib import Path
from io import BytesIO
from urllib.parse import urlsplit

import requests
from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / "apps/api/uploads/imoveis"
SLUGS = ROOT / "apps/api/seed/properties-slugs.json"

REFS = {
    "22743756", "25984636", "26554009",
    "25073665", "26673772", "26685860",
    "26749447", "24522132", "26725033",
    "24826260"
}

props = json.loads(SLUGS.read_text())
pendentes = {}

for linha in Path("/tmp/aig-fotos-ausentes.txt").read_text().splitlines():
    ref, _, url = linha.partition("|")
    nome = Path(urlsplit(url).path).name
    if ref in REFS:
        pendentes.setdefault(ref, set()).add(nome)

def download(ref, urls):
    recuperadas = 0

    for n, url in enumerate(urls[:8]):
        nome = f"{ref}-{n}.jpg"

        if nome not in pendentes.get(ref, set()):
            continue

        dest = PHOTOS / nome

        if dest.exists() and dest.stat().st_size > 0:
            continue

        try:
            r = requests.get(
                url,
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=60
            )
            r.raise_for_status()

            with Image.open(BytesIO(r.content)) as img:
                img.load()
                temp = dest.with_suffix(".tmp")
                img.convert("RGB").save(
                    temp, format="JPEG", quality=92
                )
                temp.replace(dest)

            recuperadas += 1
            print("RECUPERADA:", nome, flush=True)

        except Exception as e:
            print("FALHA:", nome, str(e), flush=True)

    return recuperadas

async def main():
    PHOTOS.mkdir(parents=True, exist_ok=True)
    total = 0

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)

        for p in props:
            ref = str(p["ref"])

            if ref not in REFS:
                continue

            page = await browser.new_page()

            url = (
                "https://www.aigimoveis.com.br/"
                f"detalhes-do-imovel/{p['slug']}/{ref}"
            )

            print("\nIMOVEL:", ref, flush=True)

            try:
                async with page.expect_response(
                    lambda r: (
                        "websiteapi" in r.url
                        and f"/Properties/{ref}?" in r.url
                        and r.ok
                    ),
                    timeout=60000
                ) as response:
                    await page.goto(
                        url,
                        wait_until="domcontentloaded",
                        timeout=60000
                    )

                r = await response.value
                data = await r.json()

                urls = []

                for img in data.get("Images") or []:
                    u = img.get("Thumbnail") or img.get("Original")

                    if u and u not in urls:
                        urls.append(u)

                print("Fotos na origem:", len(urls))

                total += await asyncio.to_thread(
                    download, ref, urls
                )

            except Exception as e:
                print("FALHA NA ORIGEM:", ref, str(e))

            finally:
                await page.close()

        await browser.close()

    print("\nTOTAL RECUPERADO:", total)

asyncio.run(main())
