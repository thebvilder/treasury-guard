"""Capture finalized native balance changes, newest first."""

import json
from sample import rpc


def capture(row):
    wallet = row["wallet"]
    signatures = rpc(
        "getSignaturesForAddress", [wallet, dict(limit=30, commitment="finalized")]
    )
    events = []
    for s in signatures[:30]:
        if s["err"]:
            continue
        tx = rpc(
            "getTransaction",
            [
                s["signature"],
                dict(
                    encoding="jsonParsed",
                    commitment="finalized",
                    maxSupportedTransactionVersion=0,
                ),
            ],
        )
        if not tx or not tx.get("meta") or not tx["blockTime"]:
            raise ValueError("Missing transaction metadata")
        idx = [a["pubkey"] for a in tx["transaction"]["message"]["accountKeys"]].index(
            wallet
        )
        meta = tx["meta"]
        if meta["err"] or tx["slot"] != s["slot"]:
            raise ValueError("Transaction mismatch")
        events.append(
            dict(
                time=tx["blockTime"],
                slot=tx["slot"],
                signature=s["signature"],
                before=meta["preBalances"][idx],
                after=meta["postBalances"][idx],
            )
        )
        if len(events) >= 3:
            break
    print(wallet, len(signatures), len(events), flush=True)
    return dict(**row, events=events)


if __name__ == "__main__":
    from pathlib import Path

    path = Path("history.jsonl")
    existing = (
        {r["wallet"]: r for r in map(json.loads, path.read_text().splitlines())}
        if path.exists()
        else {}
    )
    rows = json.loads(Path("sample.json").read_text())
    for row in rows:
        key = row["wallet"]
        if key not in existing:
            existing[key] = capture(row)
            with path.open("a") as out:
                print(json.dumps(existing[key]), file=out)
    Path("native.json").write_text(
        json.dumps([existing[r["wallet"]] for r in rows], indent=2)
    )
