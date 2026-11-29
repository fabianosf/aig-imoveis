"""Coleta galeria de fotos, quartos, banheiros, áreas e características de cada imóvel,
renderizando a página do site antigo (a API do eGO exige o token gerado pelo próprio site).

Saída: apps/api/seed/properties-gallery.json e fotos em apps/api/uploads/imoveis/<ref>-<n>.jpg
Uso: python3 script_aig/scrape_gallery.py   (retoma de onde parou; precisa do playwright e do chromium)
"""
import asyncio, json, re
from pathlib import Path
import requests
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
SLUGS = ROOT / "apps/api/seed/properties-slugs.json"
OUT = ROOT / "apps/api/seed/properties-gallery.json"
PHOTOS = ROOT / "apps/api/uploads/imoveis"
MAX_PHOTOS = 8
WORKERS = 4
PARKING = re.compile(r"garag|vaga|estacionamento", re.I)


def flat(features):
    for f in features or []:
        yield f
        yield from flat(f.get("Childs"))


def num(v):
    try:
        v = float(v)
        if v <= 0:
            return None
        return int(v) if v == int(v) else v
    except (TypeError, ValueError):
        return None


def parse(d, ref):
    feats = list(flat(d.get("Features")))
    parking = next((num(f.get("Value")) for f in feats if PARKING.search(f.get("Title", "")) and num(f.get("Value"))), None)
    names = [f["Title"] for f in feats if f.get("Title") and not f.get("Childs") and not f.get("Value") and f.get("GroupID") is None]
    urls = []
    for im in d.get("Images") or []:
        u = im.get("Thumbnail") or im.get("Original")
        if u and u not in urls:
            urls.append(u)
    return {
        "bedrooms": num(d.get("Rooms")) or None,
        "bathrooms": num(d.get("Bathrooms")) or None,
        "parking": parking,
        "areaBuilt": num(d.get("NetArea")) or num(d.get("GrossArea")) or None,
        "areaLand": num(d.get("LandArea")) or None,
        "features": names[:20],
        "urls": urls[:MAX_PHOTOS],
    }


def download(ref, urls):
    out = []
    for n, u in enumerate(urls):
        dest = PHOTOS / f"{ref}-{n}.jpg"
        if not dest.exists():
            try:
                r = requests.get(u, headers={"User-Agent": "Mozilla/5.0"}, timeout=60)
                r.raise_for_status()
                dest.write_bytes(r.content)
            except Exception:
                continue
        out.append(f"/uploads/imoveis/{ref}-{n}.jpg")
    return out


async def worker(browser, queue, done):
    ctx = await browser.new_context()
    page = await ctx.new_page()
    while True:
        try:
            p = queue.get_nowait()
        except asyncio.QueueEmpty:
            break
        ref, got = p["ref"], {}

        async def on(r, ref=ref, got=got):
            if "websiteapi" in r.url and f"/Properties/{ref}?" in r.url and r.ok:
                got["d"] = await r.json()

        page.on("response", on)
        try:
            await page.goto(f"https://www.aigimoveis.com.br/detalhes-do-imovel/{p['slug']}/{ref}", wait_until="networkidle", timeout=60000)
        except Exception:
            pass
        page.remove_listener("response", on)
        if "d" in got:
            data = parse(got["d"], ref)
            data["photos"] = await asyncio.to_thread(download, ref, data.pop("urls"))
            done[ref] = data
        if len(done) % 20 == 0:
            OUT.write_text(json.dumps(done, ensure_ascii=False))
            print(len(done), flush=True)
    await ctx.close()


async def main():
    PHOTOS.mkdir(parents=True, exist_ok=True)
    props = json.loads(SLUGS.read_text())
    done = json.loads(OUT.read_text()) if OUT.exists() else {}
    queue = asyncio.Queue()
    for p in props:
        if p["ref"] not in done:
            queue.put_nowait(p)
    print(f"{len(done)} prontos, {queue.qsize()} a coletar", flush=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        await asyncio.gather(*(worker(browser, queue, done) for _ in range(WORKERS)))
        await browser.close()
    OUT.write_text(json.dumps(done, ensure_ascii=False, indent=1))
    print(f"total {len(done)}, com galeria {sum(1 for d in done.values() if len(d['photos']) > 1)}")


asyncio.run(main())
