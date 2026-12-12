"""Read-only SPL Governance V2 native treasury sample. Requires solders."""

import json, base64, time, requests

from solders.pubkey import Pubkey

client = requests.Session()
program = "GovER5Lthms3bLBqWub97yVrMmEogzX7xNjdXpPPCVZw"


def rpc(method, params):
    for delay in (0, 12, 24, 36, 60, 90):
        time.sleep(delay)
        if method == "getTransaction":
            time.sleep(1.6)
        try:
            raw = client.post(
                "https://api.mainnet-beta.solana.com",
                json=dict(jsonrpc="2.0", id=1, method=method, params=params),
                timeout=45,
            ).content
        except requests.RequestException as exc:
            print(exc, flush=True)
            continue
        try:
            return json.loads(raw)["result"]
        except (KeyError, ValueError):
            print(raw[:150], flush=True)
    raise RuntimeError(method)


def sample(accounts):
    candidates = []
    for item in sorted(accounts, key=lambda x: x["pubkey"]):
        g = Pubkey.from_string(item["pubkey"])
        wallet = Pubkey.find_program_address(
            [b"native-treasury", bytes(g)], Pubkey.from_string(program)
        )[0]
        realm = Pubkey.from_bytes(base64.b64decode(item["account"]["data"][0])[1:])
        candidates.append(dict(governance=str(g), realm=str(realm), wallet=str(wallet)))
    rows = []
    for i in range(0, len(candidates), 100):
        group = candidates[i : i + 100]
        result = rpc(
            "getMultipleAccounts",
            [
                [x["wallet"] for x in group],
                {"commitment": "finalized", "encoding": "base64"},
            ],
        )
        for x, a in zip(group, result["value"], strict=True):
            if a and a["lamports"] >= 100000000 and a["owner"] == "1" * 32:
                rows.append(
                    dict(**x, lamports=a["lamports"], slot=result["context"]["slot"])
                )
        print(i, len(rows), flush=True)
        if len(rows) >= 50:
            break
    return rows[:50]


if __name__ == "__main__":
    accts = rpc(
        "getProgramAccounts",
        [
            program,
            dict(
                encoding="base64",
                dataSlice=dict(offset=0, length=33),
                filters=[dict(memcmp=dict(offset=0, bytes="K"))],
            ),
        ],
    )
    json.dump(sample(accts), open("sample.json", "w"), indent=2)
