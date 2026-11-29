"""Coleta preço, descrição, bairro e foto principal de cada imóvel do site antigo.

Saída: apps/api/seed/properties-data.json e fotos em apps/api/uploads/imoveis/<ref>.jpg
Uso: python3 script_aig/scrape_properties.py   (retoma de onde parou)
"""
import json, re, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parent.parent
SLUGS = ROOT / "apps/api/seed/properties-slugs.json"
OUT = ROOT / "apps/api/seed/properties-data.json"
PHOTOS = ROOT / "apps/api/uploads/imoveis"
PHOTOS.mkdir(parents=True, exist_ok=True)
H = {"User-Agent": "Mozilla/5.0"}
LD = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)


def fetch(p):
    url = f"https://www.aigimoveis.com.br/detalhes-do-imovel/{p['slug']}/{p['ref']}"
    for _ in range(3):
        try:
            r = requests.get(url, headers=H, timeout=30)
            if r.status_code == 404:
                return p["ref"], {"gone": True}
            r.raise_for_status()
            break
        except Exception:
            time.sleep(2)
    else:
        return p["ref"], None
    data = {}
    for raw in LD.findall(r.text):
        try:
            j = json.loads(raw)
        except Exception:
            continue
        if j.get("@type") == "BreadcrumbList":
            names = [i["name"] for i in j["itemListElement"]]
            if len(names) >= 5:
                data["type"], data["city"], data["neighborhood"] = names[0], names[2], names[3]
        elif j.get("@type") == "RealEstateListing":
            data["title"] = j.get("name")
            data["description"] = (j.get("description") or "").replace("\r\n", "\n").strip()
            data["price"] = float(j["offers"]["price"]) if j.get("offers", {}).get("price") else None
            data["image"] = j.get("primaryImageOfPage") or j.get("image")
    img = data.get("image")
    if img:
        dest = PHOTOS / f"{p['ref']}.jpg"
        if not dest.exists():
            try:
                ir = requests.get(img.split("?")[0], headers=H, timeout=60)
                ir.raise_for_status()
                dest.write_bytes(ir.content)
            except Exception:
                img = None
        if img:
            data["photo"] = f"/uploads/imoveis/{p['ref']}.jpg"
    data.pop("image", None)
    return p["ref"], data


def main():
    props = json.loads(SLUGS.read_text())
    done = json.loads(OUT.read_text()) if OUT.exists() else {}
    todo = [p for p in props if p["ref"] not in done]
    print(f"{len(done)} prontos, {len(todo)} a coletar", flush=True)
    with ThreadPoolExecutor(6) as ex:
        for n, (ref, d) in enumerate(ex.map(fetch, todo), 1):
            if d is not None:
                done[ref] = d
            if n % 25 == 0:
                OUT.write_text(json.dumps(done, ensure_ascii=False))
                print(n, flush=True)
    OUT.write_text(json.dumps(done, ensure_ascii=False, indent=1))
    ok = sum(1 for d in done.values() if d.get("photo"))
    print(f"total {len(done)}, com foto {ok}")


if __name__ == "__main__":
    sys.exit(main())
