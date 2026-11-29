#!/usr/bin/env python3
import re, json, time, hashlib
from pathlib import Path
from urllib.parse import urljoin, urlparse, urldefrag
import requests
from bs4 import BeautifulSoup

START_URL = "https://www.aigimoveis.com.br/"
OUT_DIR = Path("aig_mirror")
STATE_FILE = OUT_DIR / "state.json"
DELAY = 0.7
MAX_PAGES = 5000
TIMEOUT = 20
SAVE_EVERY = 25

HOST = urlparse(START_URL).netloc.replace("www.", "")
session = requests.Session()
session.headers["User-Agent"] = "Mozilla/5.0 (site-migration; contato do dono)"

visited, queue, content = set(), [START_URL], []


# ---------- estado ----------
def save_state():
    OUT_DIR.mkdir(exist_ok=True)
    tmp = STATE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps({
        "visited": sorted(visited),
        "queue": queue,
        "content": content,
    }, ensure_ascii=False), encoding="utf-8")
    tmp.replace(STATE_FILE)
    (OUT_DIR / "content.json").write_text(
        json.dumps(content, ensure_ascii=False, indent=2), encoding="utf-8")


def load_state():
    global visited, queue, content
    if STATE_FILE.exists():
        s = json.loads(STATE_FILE.read_text(encoding="utf-8"))
        visited = set(s["visited"])
        queue = s["queue"]
        content = s["content"]
        print(f"Retomando: {len(visited)} visitadas, {len(queue)} na fila, {len(content)} páginas no content.json")


# ---------- utilidades ----------
def same_site(url):
    return urlparse(url).netloc.replace("www.", "") == HOST


def clean(url, base):
    url = urljoin(base, url.strip())
    url, _ = urldefrag(url)
    return url if url.startswith("http") else None


def local_path(url, is_html=False):
    p = urlparse(url)
    path = p.path
    if path.endswith("/") or path == "":
        path += "index.html"
    elif is_html and not Path(path).suffix:
        path += "/index.html"
    if p.query:
        stem, dot, ext = path.rpartition(".")
        h = hashlib.md5(p.query.encode()).hexdigest()[:8]
        path = f"{stem}__{h}.{ext}" if dot else f"{path}__{h}"
    host = p.netloc.replace(":", "_")
    return OUT_DIR / host / path.lstrip("/")


def have(path):
    """Existe no disco (como arquivo, ou como pasta com index.html)."""
    return path.is_file() or (path.is_dir() and (path / "index.html").is_file())


def read_local(path):
    if path.is_dir():
        path = path / "index.html"
    return path.read_bytes()


def save(path, data):
    # Se algum diretório pai existe como ARQUIVO, converte em pasta/index.html
    for parent in reversed(path.parents):
        if parent.is_file():
            tmp = parent.with_name(parent.name + ".__tmp__")
            parent.rename(tmp)
            parent.mkdir()
            tmp.rename(parent / "index.html")
    # Se o destino já é uma pasta, grava como index.html dentro dela
    if path.is_dir():
        path = path / "index.html"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def fetch(url):
    try:
        r = session.get(url, timeout=TIMEOUT)
        if r.status_code == 200:
            return r
        print(f"  [{r.status_code}] {url}")
    except requests.RequestException as e:
        print(f"  [ERRO] {url}: {e}")
    return None


def css_urls(css_text, base):
    for m in re.finditer(r'url\(\s*[\'"]?([^\'")]+)[\'"]?\s*\)', css_text):
        u = clean(m.group(1), base)
        if u and not u.startswith("data:"):
            yield u


def is_css_url(url):
    return urlparse(url).path.lower().endswith(".css")


def sitemap_urls():
    found = []
    for sm in ("/sitemap.xml", "/sitemap_index.xml"):
        r = fetch(urljoin(START_URL, sm))
        if r:
            found += re.findall(r"<loc>\s*(.*?)\s*</loc>", r.text)
    return found


# ---------- download ----------
def download_asset(url):
    """Retorna o texto do CSS (para varrer url(...)) ou None."""
    if url in visited:
        return None
    visited.add(url)
    path = local_path(url)

    if have(path):  # já baixado antes: não baixa de novo
        if is_css_url(url):
            return read_local(path).decode("utf-8", errors="ignore")
        return None

    time.sleep(DELAY / 3)
    r = fetch(url)
    if not r:
        return None
    save(path, r.content)
    if is_css_url(url) or "text/css" in r.headers.get("content-type", ""):
        return r.text
    return None


def handle_html(url, html_bytes, already_on_disk):
    soup = BeautifulSoup(html_bytes, "lxml")
    if not already_on_disk:
        save(local_path(url, True), html_bytes)

    def meta(name):
        t = soup.find("meta", attrs={"name": name}) or soup.find("meta", attrs={"property": name})
        return t.get("content") if t else None

    main_tag = soup.find("main") or soup.body
    canon = soup.find("link", rel="canonical")
    content.append({
        "url": url,
        "title": soup.title.string.strip() if soup.title and soup.title.string else None,
        "description": meta("description"),
        "og_image": meta("og:image"),
        "canonical": canon.get("href") if canon else None,
        "h1": [h.get_text(strip=True) for h in soup.find_all("h1")],
        "h2": [h.get_text(strip=True) for h in soup.find_all("h2")],
        "images": [clean(i.get("src") or i.get("data-src") or "", url)
                   for i in soup.find_all("img") if (i.get("src") or i.get("data-src"))],
        "text": main_tag.get_text("\n", strip=True) if main_tag else "",
    })

    queued = set(queue)
    for a in soup.find_all("a", href=True):
        u = clean(a["href"], url)
        if u and same_site(u) and u not in visited and u not in queued:
            if not re.search(r"\.(pdf|zip|jpg|jpeg|png|gif|webp|svg|mp4)$", u, re.I):
                queue.append(u)
                queued.add(u)

    assets = set()
    for tag, attr in (("link", "href"), ("script", "src"), ("img", "src"),
                      ("img", "data-src"), ("source", "src"), ("video", "poster")):
        for t in soup.find_all(tag, attrs={attr: True}):
            u = clean(t[attr], url)
            if u:
                assets.add(u)
    for t in soup.find_all(["img", "source"], srcset=True):
        for part in t["srcset"].split(","):
            u = clean(part.strip().split(" ")[0], url)
            if u:
                assets.add(u)
    for t in soup.find_all(style=True):
        assets.update(css_urls(t["style"], url))

    for u in assets:
        try:
            css_text = download_asset(u)
            if css_text:
                for sub in css_urls(css_text, u):
                    download_asset(sub)
        except Exception as e:
            print(f"  [ERRO asset] {u}: {type(e).__name__}: {e}")


def process_url(url):
    html_path = local_path(url, True)
    plain_path = local_path(url)

    # 1) Página HTML já salva: lê do disco (sem requisição) só para extrair links/conteúdo
    if have(html_path):
        print("  (já no disco, reaproveitando)")
        handle_html(url, read_local(html_path), already_on_disk=True)
        return

    # 2) Arquivo não-HTML já salvo: pula
    if have(plain_path):
        print("  (arquivo já existe, pulando)")
        return

    # 3) Baixa
    time.sleep(DELAY)
    r = fetch(url)
    if not r:
        return
    if "text/html" in r.headers.get("content-type", ""):
        handle_html(url, r.content, already_on_disk=False)
    else:
        save(plain_path, r.content)


# ---------- main ----------
def main():
    OUT_DIR.mkdir(exist_ok=True)
    load_state()

    if not STATE_FILE.exists():
        for u in sitemap_urls():
            if same_site(u) and u not in queue:
                queue.append(u)
        print(f"Fila inicial: {len(queue)} URLs")

    done_since_save = 0
    try:
        while queue and len(visited) < MAX_PAGES:
            url = queue.pop(0)
            if url in visited:
                continue
            visited.add(url)
            print(f"[{len(visited)}] {url}")
            try:
                process_url(url)
            except Exception as e:
                print(f"  [ERRO] {url}: {type(e).__name__}: {e}")
            done_since_save += 1
            if done_since_save >= SAVE_EVERY:
                save_state()
                done_since_save = 0
    except KeyboardInterrupt:
        print("\nInterrompido. Salvando progresso...")
    finally:
        save_state()

    print(f"\nFim. {len(content)} páginas no content.json | {len(queue)} ainda na fila | estado em {STATE_FILE}")


if __name__ == "__main__":
    main()