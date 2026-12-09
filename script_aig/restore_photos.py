"""Recupera capas públicas da AIG no catálogo eGO sem gravar no banco."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "apps/api/seed/properties-slugs.json"
SITE = "https://www.aigimoveis.com.br"
PHOTO_HOSTS = {"images.egorealestate.com", "media.egorealestate.com"}


class ListingData(HTMLParser):
    def __init__(self):
        super().__init__()
        self.read_json = False
        self.listings = []

    def handle_starttag(self, tag, attrs):
        self.read_json = tag == "script" and dict(attrs).get("type") == "application/ld+json"

    def handle_endtag(self, tag):
        if tag == "script":
            self.read_json = False

    def handle_data(self, data):
        if not self.read_json:
            return
        try:
            item = json.loads(data)
        except ValueError:
            return
        if isinstance(item, dict) and item.get("@type") == "RealEstateListing":
            self.listings.append(item)


def read(url, byte_limit, allowed_hosts):
    target = urlsplit(url)
    if target.scheme != "https" or target.hostname not in allowed_hosts:
        raise ValueError("origem fora dos domínios da AIG/eGO")
    request = Request(url, headers={"User-Agent": "AIG-Imoveis/1.0 (recuperacao de catalogo)"})
    with urlopen(request, timeout=12) as response:
        final_url = urlsplit(response.url)
        if final_url.scheme != "https" or final_url.hostname not in allowed_hosts:
            raise ValueError("redirecionamento para domínio inesperado")
        body = response.read(byte_limit + 1)
        if len(body) > byte_limit:
            raise ValueError("arquivo acima do limite")
        return body


def cover_map():
    sitemap = read(f"{SITE}/sitemap-pt-br.xml", 3_000_000, {urlsplit(SITE).hostname})
    result = {}
    for entry in ElementTree.fromstring(sitemap).findall("{*}url"):
        page = urlsplit(entry.findtext("{*}loc", default=""))
        cover = entry.findtext("{http://www.google.com/schemas/sitemap-image/1.1}image/{http://www.google.com/schemas/sitemap-image/1.1}loc")
        if page.hostname == urlsplit(SITE).hostname and page.path.startswith("/detalhes-do-imovel/") and cover:
            result[page.path.rstrip("/").split("/")[-1]] = cover
    return result


def recover(item, directory, covers, individual_lookup):
    ref = str(item["ref"])
    if not ref.isascii() or not ref.isdecimal():
        return ref, "referência inválida"
    destination = directory / f"{ref}.jpg"
    if destination.exists():
        return ref, "existente"
    try:
        url = covers.get(ref)
        if not url and individual_lookup:
            parser = ListingData()
            page_url = f"{SITE}/detalhes-do-imovel/{quote(item['slug'], safe='')}/{ref}"
            parser.feed(read(page_url, 2_000_000, {urlsplit(SITE).hostname}).decode("utf-8", errors="replace"))
            listing = next((listing for listing in parser.listings if urlsplit(listing.get("url", "")).path.rstrip("/").split("/")[-1] == ref), None)
            if listing:
                url = listing.get("primaryImageOfPage") or listing.get("image")
        if not isinstance(url, str):
            return ref, "sem capa na origem"
        photo = read(url, 8_000_000, PHOTO_HOSTS)
        if not photo.startswith(b"\xff\xd8\xff") or not photo.rstrip().endswith(b"\xff\xd9"):
            return ref, "resposta sem JPEG válido"
        with destination.open("xb") as file:
            file.write(photo)
        return ref, "baixada"
    except FileExistsError:
        return ref, "existente"
    except (OSError, ValueError) as error:
        return ref, f"falha na origem ({error})"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--upload-dir", type=Path, default=ROOT / "apps/api/uploads")
    parser.add_argument("--ref", nargs="+", help="Recupere apenas estas referências")
    args = parser.parse_args()
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    selected = set(args.ref or ())
    if selected:
        catalog = [item for item in catalog if item["ref"] in selected]
        if not catalog:
            parser.error("nenhuma referência selecionada está no catálogo legado")
    directory = args.upload_dir / "imoveis"
    directory.mkdir(parents=True, exist_ok=True)
    counts = {"baixada": 0, "existente": 0, "indisponível": 0}
    try:
        covers = cover_map()
    except (OSError, ValueError, ElementTree.ParseError) as error:
        if not selected:
            parser.exit(1, f"Falha ao carregar o catálogo público: {error}\n")
        covers = {}
    with ThreadPoolExecutor(max_workers=10) as executor:
        for ref, status in executor.map(lambda item: recover(item, directory, covers, bool(selected)), catalog):
            counts[status if status in counts else "indisponível"] += 1
            print(f"{ref}: {status}", flush=True)
    print(f"Capas baixadas: {counts['baixada']}. Existentes: {counts['existente']}. Indisponíveis: {counts['indisponível']}.")


if __name__ == "__main__":
    main()
