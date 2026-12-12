#!/usr/bin/env python3
"""Fetch data for the Virtual Observatory page and write data/vo.json.

Sources (all public, no login):
  JWST  - STScI weekly observing schedules + MAST CAOM positions
  ALMA  - ALMA Science Archive TAP (ivoa.obscore), proprietary metadata is public
  VLA   - NRAO archive TAP (tap_schema.obscore)
Each section is replaced only if its fetch succeeds, so one failing source never blanks the page.
Standard library only.
"""
import csv, io, json, re, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

OUT = "data/vo.json"
UA = {"User-Agent": "personal-website-virtual-observatory/1.0"}
NOW = datetime.now(timezone.utc)
MJD0 = datetime(1858, 11, 17, tzinfo=timezone.utc)
WEEK_MJD = (NOW - timedelta(days=7) - MJD0).total_seconds() / 86400
VLA_LP, ALMA_LP = "26B-312", "2026.1.00514.L"
CAL = re.compile(r"(=3C|^3C\d|^J\d{4}[+-]\d{2,4}$|^\d{4}[+-]\d{3}$|cal|^TauA$|^CygA|^VirA|^CasA)", re.I)


def get(url, data=None, timeout=90):
    for i in range(3):
        try:
            req = urllib.request.Request(url, data=data, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:
            if i == 2:
                raise
            print("retry", url[:80], e, file=sys.stderr)
            time.sleep(5 * (i + 1))


def tap(base, q):
    url = base + "?" + urllib.parse.urlencode({"REQUEST": "doQuery", "LANG": "ADQL", "FORMAT": "csv", "QUERY": q})
    txt = get(url, timeout=180)
    if txt.lstrip().startswith("<"):
        raise RuntimeError("TAP error: " + txt[:300])
    return list(csv.DictReader(io.StringIO(txt)))


def mjd2iso(m, time=True):
    d = MJD0 + timedelta(days=float(m))
    return d.strftime("%Y-%m-%d %H:%M" if time else "%Y-%m-%d")


def r3(x):
    return round(float(x), 4)


# ---------------- JWST ----------------
def jwst():
    page = get("https://www.stsci.edu/jwst/science-execution/observing-schedules")
    files = sorted(set(re.findall(r'(/files/live/[^"\']*?_documents/(\d{8})_report_\d{8}\.txt)', page)), key=lambda x: x[1])
    files = [f for f in files if datetime.strptime(f[1], "%Y%m%d").replace(tzinfo=timezone.utc) <= NOW][-3:]
    rows = []
    pat = re.compile(r"^(\d+):(\d+):(\d+)\s+\S+\s+(.{30})\s(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)\s+(\S+)\s+(.{50})\s+(.{32})")
    for path, _ in files:
        for line in get("https://www.stsci.edu" + path).splitlines():
            m = pat.match(line)
            if not m or not m.group(8).strip():
                continue
            t = datetime.strptime(m.group(5), "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
            if NOW - timedelta(days=7) <= t < NOW:
                rows.append((m.group(1), m.group(8).strip(), t, m.group(7).strip()))
    seen, uniq = set(), []
    for r in sorted(rows, key=lambda r: r[2]):
        if (r[0], r[1]) not in seen:
            seen.add((r[0], r[1])); uniq.append(r)
    progs = sorted({r[0] for r in uniq})
    pos = {}
    if progs:
        req = {"service": "Mast.Caom.Filtered", "format": "json", "pagesize": 20000,
               "params": {"columns": "proposal_id,target_name,s_ra,s_dec",
                          "filters": [{"paramName": "obs_collection", "values": ["JWST"]},
                                      {"paramName": "proposal_id", "values": progs}]}}
        body = urllib.parse.urlencode({"request": json.dumps(req)}).encode()
        for d in json.loads(get("https://mast.stsci.edu/api/v0/invoke", data=body, timeout=180)).get("data", []):
            if d.get("s_ra") is None or (d["s_ra"] == 0 and d["s_dec"] == 0):
                continue
            pos.setdefault((str(d["proposal_id"]), d["target_name"]), (d["s_ra"], d["s_dec"]))
    out = []
    for p, tg, t, inst in uniq:
        q = pos.get((p, tg))
        out.append(["JWST", p, tg, r3(q[0]) if q else None, r3(q[1]) if q else None, t.strftime("%Y-%m-%d %H:%M")])
    return out


# ---------------- ALMA ----------------
ALMA_TAP = "https://almascience.eso.org/tap/sync"


def alma():
    rows = tap(ALMA_TAP, f"SELECT DISTINCT proposal_id, target_name, s_ra, s_dec, t_min FROM ivoa.obscore WHERE t_min >= {WEEK_MJD:.5f}")
    by = {}
    for r in rows:
        if CAL.search(r["target_name"]):
            continue
        p = by.setdefault(r["proposal_id"], {"t": float(r["t_min"]), "tg": set(), "pos": None, "first": None})
        p["tg"].add(r["target_name"])
        if float(r["t_min"]) <= p["t"] or p["pos"] is None:
            p["t"] = min(p["t"], float(r["t_min"])); p["pos"] = (r["s_ra"], r["s_dec"]); p["first"] = r["target_name"]
    out = []
    for k, p in by.items():
        n = len(p["tg"])
        out.append(["ALMA", k, p["first"] + (f" (+{n-1})" if n > 1 else ""), r3(p["pos"][0]), r3(p["pos"][1]), mjd2iso(p["t"])])
    return out


def alma_lp():
    rows = tap(ALMA_TAP, f"SELECT DISTINCT schedblock_name, target_name, t_min, t_max, t_exptime, qa2_passed, s_region FROM ivoa.obscore WHERE proposal_id='{ALMA_LP}'")
    sb = {}
    for r in rows:
        if CAL.search(r["target_name"]):
            continue
        s = sb.setdefault(r["schedblock_name"], {"t0": 9e9, "t1": 0, "exp": 0.0, "qa": False, "poly": None})
        s["t0"] = min(s["t0"], float(r["t_min"])); s["t1"] = max(s["t1"], float(r["t_max"]))
        s["exp"] = max(s["exp"], float(r["t_exptime"])); s["qa"] = s["qa"] or r["qa2_passed"] in ("T", "true", "1")
        reg = r["s_region"].replace("Polygon ICRS", "").split()
        pts = [[round(float(reg[i]), 4), round(float(reg[i + 1]), 4)] for i in range(0, len(reg) - 1, 2)] if reg and "Polygon" in r["s_region"] else None
        if pts and (s["poly"] is None or len(pts) < len(s["poly"])):
            s["poly"] = pts
    singles = [s for s in sb.values() if s["t1"] - s["t0"] < 0.1]
    unit = sorted(s["exp"] for s in singles)[len(singles) // 2] if singles else 35.187
    dur = sorted((s["t1"] - s["t0"]) * 24 for s in singles)[len(singles) // 2] if singles else 1.02
    out = []
    for name, s in sorted(sb.items()):
        n = max(1, round(s["exp"] / unit))
        out.append({"sb": name, "n": n, "d0": mjd2iso(s["t0"], False), "d1": mjd2iso(s["t1"], False), "qa": s["qa"], "poly": s["poly"]})
    return {"code": ALMA_LP, "tot": 200.6, "per": round(dur, 3), "sbs": out}


# ---------------- VLA ----------------
NRAO_TAP = "https://data-query.nrao.edu/tap/sync"


def vla():
    rows = tap(NRAO_TAP, "SELECT project_code, target_name, MIN(t_min) AS t0, AVG(s_ra) AS ra, AVG(s_dec) AS dec FROM tap_schema.obscore "
                         f"WHERE t_min >= {WEEK_MJD:.5f} AND dataproduct_type='visibility' GROUP BY project_code, target_name")
    by = {}
    for r in rows:
        c = r["project_code"]
        if not re.match(r"^\d\d[AB]-\d+$", c) or c.endswith("-000") or CAL.search(r["target_name"]):
            continue
        p = by.setdefault(c, {"t": float(r["t0"]), "n": 0, "tg": r["target_name"], "pos": (r["ra"], r["dec"])})
        p["n"] += 1
        if float(r["t0"]) < p["t"]:
            p.update(t=float(r["t0"]), tg=r["target_name"], pos=(r["ra"], r["dec"]))
    return [["VLA", c, p["tg"] + (f" (+{p['n']-1})" if p["n"] > 1 else ""), r3(p["pos"][0]), r3(p["pos"][1]), mjd2iso(p["t"])] for c, p in by.items()]


def vla_lp():
    rows = tap(NRAO_TAP, "SELECT obs_publisher_did, target_name, MIN(t_min) AS t0, MAX(t_max) AS t1, AVG(s_ra) AS ra, AVG(s_dec) AS dec "
                         f"FROM tap_schema.obscore WHERE project_code='{VLA_LP}' AND dataproduct_type='visibility' GROUP BY obs_publisher_did, target_name")
    eb, pts = {}, {}
    for r in rows:
        e = eb.setdefault(r["obs_publisher_did"], {"t0": float(r["t0"]), "t1": float(r["t1"]), "p": None})
        e["t0"] = min(e["t0"], float(r["t0"])); e["t1"] = max(e["t1"], float(r["t1"]))
        if not CAL.search(r["target_name"]):
            p = re.sub(r"-\d+$", "", r["target_name"])
            e["p"] = p; pts[p] = [r3(r["ra"]), r3(r["dec"])]
    ebs = []
    for did, e in sorted(eb.items(), key=lambda x: x[1]["t0"]):
        m = re.search(r"\.(sb\d+)\.", did)
        ebs.append([m.group(1) if m else did, mjd2iso(e["t0"], False), e["p"], round((e["t1"] - e["t0"]) * 24, 2)])
    return {"code": VLA_LP, "tot": 157.43, "pointings": pts, "ebs": ebs}


def main():
    try:
        data = json.load(open(OUT))
    except Exception:
        data = {}
    ok = []
    for key, fn in [("jwst", jwst), ("alma", alma), ("vla", vla), ("alma_lp", alma_lp), ("vla_lp", vla_lp)]:
        try:
            data[key] = fn(); ok.append(key)
            print(key, "ok", len(data[key]) if isinstance(data[key], list) else "")
        except Exception as e:
            print(key, "FAILED:", e, file=sys.stderr)
    if not ok:
        sys.exit("all sources failed")
    data["updated"] = NOW.strftime("%Y-%m-%dT%H:%MZ")
    data.setdefault("status", {}).update({k: data["updated"] for k in ok})
    with open(OUT, "w") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
