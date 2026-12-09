"""Baixa as galerias visíveis nas fichas públicas do catálogo AIG."""
import argparse
import asyncio
import json
from pathlib import Path
import re
import subprocess
from tempfile import NamedTemporaryFile
from urllib.parse import quote, urlsplit
from playwright.async_api import async_playwright, TimeoutError as BrowserTimeout

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://www.aigimoveis.com.br"
CDN = "images.egorealestate.com"
PHOTO_ID = re.compile(r"/P\d+/Tphoto/")
HTML_IMAGES = r"""() => {
  const cover = document.querySelector('meta[property="og:image"]')?.content;
  const property = cover?.match(/\/P\d+\/Tphoto\//)?.[0];
  if (!property) return [];
  return [cover, ...Array.from(document.images, img =>
    img.getAttribute('data-src') || img.getAttribute('src') || ''
  )].filter(url => url.includes(property));
}"""


def image_urls(sources):
    result = {}
    for source in sources:
        url = urlsplit(source)
        if url.scheme != "https" or url.hostname != CDN or not PHOTO_ID.search(url.path):
            continue
        path = re.sub(r"/Z\d+x\d+/", "/Z1280x960/", url.path, count=1)
        path = re.sub(r"(\.jpe?g)\.webp$", r"\1", path, flags=re.I)
        if not re.search(r"\.jpe?g$", path, re.I):
            continue
        # A capa pode conter uma opção de marca-d'água ausente nas miniaturas.
        result.setdefault(path.rsplit("/", 1)[-1], f"https://{CDN}{path}")
    return list(result.values())


def download(url, destination):
    if destination.exists():
        return True
    with NamedTemporaryFile(dir=destination.parent) as temp:
        result = subprocess.run(
            ["curl", "--fail", "--silent", "--show-error", "--max-time", "30",
             "--max-filesize", "10000000", "--output", temp.name, url],
            capture_output=True,
        )
        if result.returncode:
            return False
        data = Path(temp.name).read_bytes()
        if not data.startswith(b"\xff\xd8\xff") or not data.rstrip().endswith(b"\xff\xd9"):
            return False
        try:
            with destination.open("xb") as file:
                file.write(data)
        except FileExistsError:
            pass
        return True


async def recover(page, item, dest, download_slots):
    ref = item["ref"]
    url = f"{SITE}/detalhes-do-imovel/{quote(item['slug'], safe='')}/{ref}"
    try:
        response = await page.goto(url, wait_until="domcontentloaded", timeout=35000)
        if not response or not response.ok or urlsplit(page.url).path.rstrip("/").rsplit("/", 1)[-1] != ref:
            return f"{ref}: ficha indisponível"
        await page.locator('img[src*="/Tphoto/"], img[data-src*="/Tphoto/"]').first.wait_for(state="attached", timeout=25000)
        sources = await page.evaluate(HTML_IMAGES)
    except BrowserTimeout:
        return f"{ref}: tempo limite aguardando as fotos"
    except Exception as error:
        return f"{ref}: falha de navegação ({type(error).__name__})"
    urls = image_urls(sources)
    if not urls:
        return f"{ref}: sem fotos verificadas"

    async def download_one(index, url):
        async with download_slots:
            return await asyncio.to_thread(download, url, dest / f"{ref}-ego-{index:03}.jpg")

    saved = await asyncio.gather(*(download_one(index, url) for index, url in enumerate(urls)))
    return f"{ref}: {sum(saved)}/{len(urls)} fotos disponíveis"


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--upload-dir", type=Path, default=ROOT / "apps/api/uploads")
    parser.add_argument("--ref", nargs="+")
    args = parser.parse_args()
    catalog = json.loads((ROOT / "apps/api/seed/properties-slugs.json").read_text())
    selected = set(args.ref or ())
    records = [item for item in catalog if item["ref"].isascii() and item["ref"].isdigit() and (not selected or item["ref"] in selected)]
    if not records:
        parser.error("nenhuma referência encontrada no catálogo")
    dest = args.upload_dir / "imoveis"
    dest.mkdir(parents=True, exist_ok=True)
    queue = asyncio.Queue()
    for record in records:
        queue.put_nowait(record)
    download_slots = asyncio.Semaphore(8)
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context()

        async def worker():
            page = await context.new_page()
            while not queue.empty():
                item = queue.get_nowait()
                print(await recover(page, item, dest, download_slots), flush=True)
            await page.close()

        await asyncio.gather(*(worker() for _ in range(min(4, len(records)))))
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
