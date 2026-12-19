#!/usr/bin/env python3
"""Check the public paper and mark-scheme URLs emitted by the Jekyll build."""
import concurrent.futures
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

HOSTS = {"apcentral.collegeboard.org", "www.cambridgeinternational.org", "qualifications.pearson.com"}


def check(url):
    address = urllib.parse.urlsplit(url)
    if address.scheme != "https" or address.hostname not in HOSTS or address.username or address.password:
        return url, False, "source is not an allowed HTTPS exam board"
    for retry in range(2):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "AllenLearningCatalog/1"})
            with urllib.request.urlopen(request, timeout=20) as response:
                final = urllib.parse.urlsplit(response.geturl())
                if final.scheme != "https" or final.hostname not in HOSTS:
                    return url, False, "unexpected redirect"
                return url, response.read(5) == b"%PDF-", "not PDF data"
        except (OSError, urllib.error.URLError) as error:
            if retry:
                return url, False, str(error)
            time.sleep(1)


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else "_site")
    papers = json.loads((site / "assets/data/exam-papers.json").read_text(encoding="utf-8"))
    links = list(dict.fromkeys(row[field] for row in papers for field in ("paper", "mark_scheme")))
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(check, links))
    failed = [(url, reason) for url, passed, reason in results if not passed]
    print(f"{len(links) - len(failed)}/{len(links)} official PDF URLs verified.")
    for url, reason in failed:
        print(f"{url}: {reason}", file=sys.stderr)
    return bool(failed) or not links


if __name__ == "__main__":
    sys.exit(main())
