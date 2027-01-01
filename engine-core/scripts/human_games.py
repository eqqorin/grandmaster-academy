"""Crownforge offline research. No database or player identifiers stored."""
import urllib.request

ARCHIVE = "https://database.lichess.org/standard/lichess_db_standard_rated_2016-06.pgn.zst"
if __name__ == "__main__":
    with urllib.request.urlopen(ARCHIVE, timeout=60) as response:
        assert response.read(4) == bytes.fromhex("28b52ffd")
        print("Archive available", response.headers.get("Content-Length"))
