#!/usr/bin/env python3
"""Shared HTTP, registry metadata, licensing and CLI helpers (stdlib only)."""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

VERSION = "1.0.0"
USER_AGENT = "tech-selection-verified/1.0.0 (read-only metadata verification)"
DEFAULT_TIMEOUT = 8.0
MAX_RETRIES = 2
ALLOWED_ECOSYSTEMS = ("npm", "pypi", "crates", "go", "nuget")
ALL_CHECKS = (
    "existence",
    "version_claim",
    "typosquat",
    "vulnerabilities",
    "license",
    "repo_activity",
    "release_freshness",
)
OSV_ECOSYSTEM = {
    "npm": "npm",
    "pypi": "PyPI",
    "crates": "crates.io",
    "go": "Go",
    "nuget": "NuGet",
}

DEFAULT_POLICY = {
    "schema_version": "1.0",
    "org_non_negotiables": {
        "allowed_licenses": [
            "MIT",
            "Apache-2.0",
            "BSD-2-Clause",
            "BSD-3-Clause",
            "ISC",
            "MPL-2.0",
            "PSF-2.0",
        ],
        "denied_licenses": [
            "GPL-2.0-only",
            "GPL-3.0-only",
            "AGPL-3.0-only",
            "LGPL-2.1-only",
            "LGPL-3.0-only",
        ],
        "license_unknown": "UNKNOWN",
    },
    "critical_checks": [
        "existence",
        "version_claim",
        "vulnerabilities",
        "license",
        "repo_activity",
    ],
    "vulnerabilities": {"max_critical": 0, "max_high": 2},
    "vulnerability_exemptions": [],
    "typosquat": {"max_distance": 2},
    "repo_activity": {
        "stale_days": 365,
        "archived_verdict": "FAIL",
        "stale_verdict": "WARN",
    },
    "release_freshness": {"stale_days": 365, "stale_verdict": "WARN"},
    "transitive": {"enabled": False},
}


def current_utc():
    return datetime.now(timezone.utc)


def now_utc():
    return current_utc().isoformat(timespec="seconds").replace("+00:00", "Z")


def parse_time(value):
    if value is None:
        return None
    if isinstance(value, (int, float)):
        timestamp = float(value)
        if timestamp > 1e12:
            timestamp /= 1000.0
        try:
            return datetime.fromtimestamp(timestamp, tz=timezone.utc)
        except (OverflowError, OSError, ValueError):
            return None
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    try:
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        parsed = datetime.fromisoformat(text)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except ValueError:
        return None


def days_since(value, now=None):
    parsed = parse_time(value)
    if parsed is None:
        return None
    reference = now or current_utc()
    return max(0, (reference - parsed).days)


def error_text(err):
    if err is None:
        return "unknown error"
    if isinstance(err, dict):
        return json.dumps(err, ensure_ascii=False, sort_keys=True)
    return str(err)


def _is_timeout(exc):
    return isinstance(exc, (TimeoutError, socket.timeout)) or "timed out" in str(exc).lower()


def _raw_request(url, method="GET", payload=None, headers=None, timeout=None):
    method = method.upper()
    data = None
    request_headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json, text/plain, */*",
    }
    if headers:
        request_headers.update(headers)
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        request_headers.setdefault("Content-Type", "application/json")
    request = urllib.request.Request(url, data=data, headers=request_headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout or DEFAULT_TIMEOUT) as response:
            raw = response.read().decode("utf-8", errors="replace")
            return response.status, raw, None
    except urllib.error.HTTPError as exc:
        code = exc.code
        try:
            body = exc.read().decode("utf-8", errors="replace")
        except Exception:
            body = ""
        kind = "not_found" if code == 404 else ("rate_limited" if code == 429 else "http")
        retry_after = exc.headers.get("Retry-After") if exc.headers else None
        return code, body, {
            "kind": kind,
            "status": code,
            "message": f"HTTP {code}",
            "retry_after": retry_after,
        }
    except urllib.error.URLError as exc:
        kind = "timeout" if _is_timeout(exc.reason) else "network"
        return None, "", {"kind": kind, "status": None, "message": f"URLError: {exc.reason}"}
    except Exception as exc:
        kind = "timeout" if _is_timeout(exc) else "network"
        return None, "", {"kind": kind, "status": None, "message": f"{type(exc).__name__}: {exc}"}


def _should_retry(err):
    if err.get("kind") in ("timeout", "network", "rate_limited"):
        return True
    status = err.get("status")
    return isinstance(status, int) and status >= 500


def _retry_delay(err, attempt):
    delay = min(2.0, 0.25 * (2 ** attempt))
    retry_after = err.get("retry_after")
    if retry_after is not None and str(retry_after).strip().isdigit():
        delay = min(2.0, float(str(retry_after).strip()))
    return delay


def _request_json(url, method="GET", payload=None, headers=None, timeout=None):
    last_error = None
    for attempt in range(MAX_RETRIES + 1):
        status, text, err = _raw_request(url, method, payload, headers, timeout)
        if err is None:
            try:
                return json.loads(text), None
            except json.JSONDecodeError as exc:
                return None, {
                    "kind": "invalid_json",
                    "status": status,
                    "message": f"invalid JSON: {exc}",
                }
        last_error = err
        if not _should_retry(err) or attempt >= MAX_RETRIES:
            break
        time.sleep(_retry_delay(err, attempt))
    return None, last_error


def _request_text(url, headers=None, timeout=None):
    last_error = None
    for attempt in range(MAX_RETRIES + 1):
        status, text, err = _raw_request(url, "GET", None, headers, timeout)
        if err is None:
            return text, None
        last_error = err
        if not _should_retry(err) or attempt >= MAX_RETRIES:
            break
        time.sleep(_retry_delay(err, attempt))
    return None, last_error


def http_get_json(url, headers=None, timeout=None):
    return _request_json(url, "GET", None, headers, timeout)


def http_post_json(url, payload, headers=None, timeout=None):
    return _request_json(url, "POST", payload, headers, timeout)


def http_get_text(url, headers=None, timeout=None):
    return _request_text(url, headers, timeout)


def deep_merge(base, override):
    merged = copy.deepcopy(base)
    for key, value in (override or {}).items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = deep_merge(merged[key], value)
        else:
            merged[key] = copy.deepcopy(value)
    return merged


def load_policy(path=None):
    policy = copy.deepcopy(DEFAULT_POLICY)
    if path:
        with open(path, encoding="utf-8") as handle:
            policy = deep_merge(policy, json.load(handle))
    return policy


def _version_numbers(version):
    core = re.split(r"[-+]", str(version), maxsplit=1)[0]
    numbers = []
    for part in re.split(r"[._]", core):
        match = re.match(r"(\d+)", part)
        if not match:
            break
        numbers.append(int(match.group(1)))
    while len(numbers) < 4:
        numbers.append(0)
    return tuple(numbers[:4])


def is_prerelease(version):
    core = str(version).split("+", 1)[0]
    if "-" in core:
        return True
    return bool(re.search(r"(?:a|b|rc|dev|alpha|beta|pre|preview)\d*$", core, re.I))


def version_major(version):
    return _version_numbers(version)[0]


def select_latest_stable(versions, hint=None):
    stable = [
        version
        for version, info in versions.items()
        if not info.get("yanked") and not is_prerelease(version)
    ]
    if not stable:
        return None
    if hint and hint in stable:
        return hint
    return max(stable, key=lambda version: (_version_numbers(version), version))


LICENSE_ALIASES = {
    "mit": "MIT",
    "mit license": "MIT",
    "the mit license": "MIT",
    "apache-2.0": "Apache-2.0",
    "apache 2.0": "Apache-2.0",
    "apache-2": "Apache-2.0",
    "apache license 2.0": "Apache-2.0",
    "apache license, version 2.0": "Apache-2.0",
    "bsd-2-clause": "BSD-2-Clause",
    "bsd-3-clause": "BSD-3-Clause",
    "bsd 2-clause": "BSD-2-Clause",
    "bsd 3-clause": "BSD-3-Clause",
    "isc": "ISC",
    "isc license": "ISC",
    "mpl-2.0": "MPL-2.0",
    "mozilla public license 2.0": "MPL-2.0",
    "psf-2.0": "PSF-2.0",
    "python software foundation license": "PSF-2.0",
    "gpl-2.0-only": "GPL-2.0-only",
    "gpl-2.0": "GPL-2.0-only",
    "gplv2": "GPL-2.0-only",
    "gpl-3.0-only": "GPL-3.0-only",
    "gpl-3.0": "GPL-3.0-only",
    "gplv3": "GPL-3.0-only",
    "lgpl-2.1-only": "LGPL-2.1-only",
    "lgpl-3.0-only": "LGPL-3.0-only",
    "agpl-3.0-only": "AGPL-3.0-only",
    "agpl-3.0": "AGPL-3.0-only",
    "unlicense": "Unlicense",
    "zlib": "Zlib",
    "bsl-1.0": "BSL-1.0",
    "0bsd": "0BSD",
}


def normalize_license(value):
    if value is None:
        return None
    if isinstance(value, dict):
        return normalize_license(
            value.get("spdx_id")
            or value.get("type")
            or value.get("name")
            or value.get("key")
        )
    if isinstance(value, list):
        parts = [normalize_license(item) for item in value]
        parts = [part for part in parts if part]
        return " OR ".join(parts) if parts else None
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw:
        return None
    upper = raw.upper()
    if upper == "NOASSERTION":
        return None
    if upper in ("UNLICENSED", "NONE"):
        return upper
    if len(raw) > 120 or "\n" in raw:
        return None
    tokens = re.split(r"\s+(OR|AND)\s+", raw)
    output = []
    for index, token in enumerate(tokens):
        if index % 2 == 1:
            output.append(token.upper())
            continue
        term = token.strip().strip("()").strip()
        if not term:
            continue
        if "/" in term and " " not in term:
            subs = [normalize_license(part) for part in term.split("/")]
            subs = [part for part in subs if part]
            if subs:
                output.append(" OR ".join(subs))
                continue
        mapped = LICENSE_ALIASES.get(term.lower())
        if mapped:
            output.append(mapped)
        elif re.match(r"^[A-Za-z0-9][A-Za-z0-9.+-]*$", term):
            output.append(term)
        else:
            return None
    return " ".join(output) if output else None


def license_compatible(spdx, allowed, denied):
    if not spdx:
        return False, "no SPDX license"
    allowed_set = {normalize_license(item) for item in (allowed or [])}
    denied_set = {normalize_license(item) for item in (denied or [])}
    allowed_set.discard(None)
    denied_set.discard(None)
    allowed_lower = {item.lower() for item in allowed_set}
    denied_lower = {item.lower() for item in denied_set}
    expression = spdx.replace("(", " ").replace(")", " ")
    branches = [branch.strip() for branch in re.split(r"\s+OR\s+", expression) if branch.strip()]
    reasons = []
    for branch in branches:
        terms = [term.strip() for term in re.split(r"\s+AND\s+", branch) if term.strip()]
        bad = []
        for term in terms:
            canonical = normalize_license(term) or term
            key = canonical.lower()
            if key in denied_lower:
                bad.append(f"denied {canonical}")
            elif allowed_lower and key not in allowed_lower:
                bad.append(f"not allowed {canonical}")
        if not bad:
            return True, f"branch satisfied: {branch}"
        reasons.append(f"{branch}: " + ", ".join(bad))
    return False, "; ".join(reasons) or "not allowed"


def license_from_classifiers(classifiers):
    mapping = {
        "MIT License": "MIT",
        "Apache Software License": "Apache-2.0",
        "ISC License (ISCL)": "ISC",
        "Mozilla Public License 2.0 (MPL 2.0)": "MPL-2.0",
        "BSD 3-Clause License": "BSD-3-Clause",
        "BSD 2-Clause License": "BSD-2-Clause",
        "GNU General Public License v3 (GPLv3)": "GPL-3.0-only",
        "GNU General Public License v2 (GPLv2)": "GPL-2.0-only",
        "GNU Affero General Public License v3": "AGPL-3.0-only",
        "Python Software Foundation License": "PSF-2.0",
    }
    for item in classifiers or []:
        if not isinstance(item, str) or not item.startswith("License ::"):
            continue
        leaf = item.split("::")[-1].strip()
        if leaf in mapping:
            return mapping[leaf]
        normalized = normalize_license(leaf)
        if normalized:
            return normalized
    return None


def extract_repository(value):
    if isinstance(value, dict):
        value = value.get("url") or value.get("directory")
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip()
    text = re.sub(r"^git\+", "", text)
    match = re.match(r"git@(github\.com|gitlab\.com):([^/]+/[^/]+?)(?:\.git)?$", text)
    if match:
        return f"https://{match.group(1)}/{match.group(2)}"
    match = re.search(r"https?://(github\.com|gitlab\.com)/([^/\s#?]+/[^/\s#?]+)", text)
    if match:
        path = match.group(2)
        if path.endswith(".git"):
            path = path[:-4]
        return f"https://{match.group(1)}/{path}"
    return None


def _meta_base(ecosystem, name, source, queried_at):
    return {
        "ecosystem": ecosystem,
        "name": name,
        "exists": None,
        "source": source,
        "queried_at": queried_at,
        "latest_stable": None,
        "latest_any": None,
        "versions": {},
        "license": None,
        "repository": None,
        "error": None,
    }


def fetch_npm(name):
    url = "https://registry.npmjs.org/" + urllib.parse.quote(name, safe="@")
    queried_at = now_utc()
    data, err = http_get_json(url)
    meta = _meta_base("npm", name, url, queried_at)
    if err:
        if err.get("kind") == "not_found":
            meta["exists"] = False
        meta["error"] = err
        return meta
    if not isinstance(data, dict) or not isinstance(data.get("versions"), dict):
        meta["error"] = {"kind": "invalid_payload", "message": "npm metadata missing versions"}
        return meta
    meta["exists"] = True
    versions = data.get("versions") or {}
    time_map = data.get("time") or {}
    latest_any = (data.get("dist-tags") or {}).get("latest")
    version_map = {}
    for version, version_data in versions.items():
        version_data = version_data if isinstance(version_data, dict) else {}
        version_map[version] = {
            "yanked": False,
            "deprecated": bool(version_data.get("deprecated")),
            "published_at": time_map.get(version),
        }
    meta["versions"] = version_map
    meta["latest_any"] = latest_any
    meta["latest_stable"] = select_latest_stable(version_map, hint=latest_any)
    latest_meta = versions.get(meta["latest_stable"] or latest_any) or {}
    meta["license"] = normalize_license(
        data.get("license") or data.get("licenses") or latest_meta.get("license")
    )
    meta["repository"] = extract_repository(
        data.get("repository") or latest_meta.get("repository") or data.get("homepage")
    )
    return meta


def fetch_pypi(name):
    url = f"https://pypi.org/pypi/{urllib.parse.quote(name)}/json"
    queried_at = now_utc()
    data, err = http_get_json(url)
    meta = _meta_base("pypi", name, url, queried_at)
    if err:
        if err.get("kind") == "not_found":
            meta["exists"] = False
        meta["error"] = err
        return meta
    if not isinstance(data, dict) or not isinstance(data.get("info"), dict):
        meta["error"] = {"kind": "invalid_payload", "message": "PyPI metadata missing info"}
        return meta
    meta["exists"] = True
    info = data.get("info") or {}
    releases = data.get("releases") or {}
    version_map = {}
    if isinstance(releases, dict):
        for version, files in releases.items():
            files = files if isinstance(files, list) else []
            yanked = bool(files) and all(
                bool(file.get("yanked")) for file in files if isinstance(file, dict)
            )
            times = []
            for file in files:
                if isinstance(file, dict):
                    timestamp = file.get("upload_time_iso_8601") or file.get("upload_time")
                    if timestamp:
                        times.append(timestamp)
            version_map[version] = {
                "yanked": yanked,
                "deprecated": False,
                "published_at": min(times) if times else None,
            }
    meta["versions"] = version_map
    latest_any = info.get("version")
    meta["latest_any"] = latest_any
    meta["latest_stable"] = select_latest_stable(version_map, hint=latest_any)
    license_value = normalize_license(info.get("license_expression") or info.get("license"))
    if not license_value:
        license_value = license_from_classifiers(info.get("classifiers") or [])
    meta["license"] = license_value
    urls = info.get("project_urls") if isinstance(info.get("project_urls"), dict) else {}
    candidates = []
    for key, value in urls.items():
        if value and key and any(
            token in key.lower()
            for token in ("source", "repository", "code", "github", "gitlab")
        ):
            candidates.append(value)
    candidates.extend([info.get("home_page"), info.get("project_url")])
    for candidate in candidates:
        repository = extract_repository(candidate)
        if repository:
            meta["repository"] = repository
            break
    return meta


def fetch_crates(name):
    url = f"https://crates.io/api/v1/crates/{urllib.parse.quote(name)}"
    queried_at = now_utc()
    data, err = http_get_json(url)
    meta = _meta_base("crates", name, url, queried_at)
    if err:
        if err.get("kind") == "not_found":
            meta["exists"] = False
        meta["error"] = err
        return meta
    if not isinstance(data, dict) or not isinstance(data.get("crate"), dict):
        meta["error"] = {"kind": "invalid_payload", "message": "crates.io metadata missing crate"}
        return meta
    meta["exists"] = True
    crate = data.get("crate") or {}
    versions = data.get("versions") if isinstance(data.get("versions"), list) else []
    version_map = {}
    license_by_version = {}
    for item in versions:
        if not isinstance(item, dict) or not item.get("num"):
            continue
        number = item["num"]
        version_map[number] = {
            "yanked": bool(item.get("yanked")),
            "deprecated": False,
            "published_at": item.get("created_at"),
        }
        license_by_version[number] = item.get("license")
    meta["versions"] = version_map
    latest_any = crate.get("max_version") or crate.get("newest_version")
    meta["latest_any"] = latest_any
    meta["latest_stable"] = crate.get("max_stable_version") or select_latest_stable(
        version_map, hint=latest_any
    )
    latest = meta["latest_stable"] or latest_any
    meta["license"] = normalize_license(
        license_by_version.get(latest)
        or (
            versions[0].get("license")
            if versions and isinstance(versions[0], dict)
            else None
        )
    )
    meta["repository"] = extract_repository(crate.get("repository"))
    return meta


def _escape_go_module(module):
    output = []
    for character in module:
        if "A" <= character <= "Z":
            output.append("!" + character.lower())
        else:
            output.append(character)
    return "".join(output)


def fetch_go(module):
    escaped = urllib.parse.quote(_escape_go_module(module), safe="/!.-_~")
    latest_url = f"https://proxy.golang.org/{escaped}/@latest"
    queried_at = now_utc()
    data, err = http_get_json(latest_url)
    meta = _meta_base("go", module, latest_url, queried_at)
    if err:
        if err.get("kind") == "not_found":
            meta["exists"] = False
        meta["error"] = err
        return meta
    if not isinstance(data, dict) or not data.get("Version"):
        meta["error"] = {"kind": "invalid_payload", "message": "Go proxy @latest missing Version"}
        return meta
    meta["exists"] = True
    latest = str(data["Version"])
    latest_time = data.get("Time")
    list_url = f"https://proxy.golang.org/{escaped}/@v/list"
    text, list_err = http_get_text(list_url)
    version_list = []
    if not list_err and text:
        version_list = [line.strip() for line in text.splitlines() if line.strip()]
    if latest not in version_list:
        version_list.append(latest)
    version_map = {}
    for version in version_list:
        version_map[version] = {
            "yanked": False,
            "deprecated": False,
            "published_at": latest_time if version == latest else None,
        }
    meta["versions"] = version_map
    meta["latest_any"] = latest
    meta["latest_stable"] = latest if not is_prerelease(latest) else select_latest_stable(version_map)
    parts = module.split("/")
    if len(parts) >= 3 and parts[0] in ("github.com", "gitlab.com"):
        meta["repository"] = f"https://{parts[0]}/{parts[1]}/{parts[2]}"
    return meta


def _nuget_nuspec(package_lower, version):
    url = (
        f"https://api.nuget.org/v3-flatcontainer/{package_lower}/"
        f"{version}/{package_lower}.nuspec"
    )
    text, err = http_get_text(url)
    if err or not text:
        return None, None, url, err
    try:
        root = ET.fromstring(text)
    except ET.ParseError as exc:
        return None, None, url, {"kind": "invalid_xml", "message": str(exc)}
    license_value = None
    repository = None
    for element in root.iter():
        tag = element.tag.split("}")[-1]
        if tag == "license" and element.text and element.text.strip():
            license_value = element.text.strip()
        elif tag == "licenseUrl" and element.text and not license_value:
            value = element.text.strip()
            lowered = value.lower()
            if "opensource.org/licenses/mit" in lowered:
                license_value = "MIT"
            elif "apache.org/licenses/license-2.0" in lowered:
                license_value = "Apache-2.0"
            elif "gnu.org/licenses" in lowered and ("gpl-3" in lowered or "gplv3" in lowered):
                license_value = "GPL-3.0-only"
        elif tag == "repository" and element.attrib.get("url"):
            repository = extract_repository(element.attrib["url"]) or element.attrib["url"]
    return normalize_license(license_value), repository, url, None


def _nuget_published(package_lower, version):
    index_url = (
        f"https://api.nuget.org/v3/registration5-semver1/{package_lower}/index.json"
    )
    data, err = http_get_json(index_url)
    if err or not isinstance(data, dict):
        return None, index_url, err

    def scan(items):
        for item in items or []:
            entry = item.get("catalogEntry") if isinstance(item, dict) else None
            if isinstance(entry, dict) and entry.get("version") == version:
                return entry.get("published")
        return None

    for page in data.get("items") or []:
        if not isinstance(page, dict):
            continue
        if page.get("items"):
            found = scan(page["items"])
            if found:
                return found, index_url, None
        elif page.get("@id"):
            page_data, page_err = http_get_json(page["@id"])
            if not page_err and isinstance(page_data, dict):
                found = scan(page_data.get("items"))
                if found:
                    return found, page["@id"], None
    return None, index_url, None


def fetch_nuget(name):
    package_lower = name.lower()
    url = (
        f"https://api.nuget.org/v3-flatcontainer/"
        f"{urllib.parse.quote(package_lower)}/index.json"
    )
    queried_at = now_utc()
    data, err = http_get_json(url)
    meta = _meta_base("nuget", name, url, queried_at)
    if err:
        if err.get("kind") == "not_found":
            meta["exists"] = False
        meta["error"] = err
        return meta
    if not isinstance(data, dict) or not isinstance(data.get("versions"), list):
        meta["error"] = {"kind": "invalid_payload", "message": "NuGet flat container missing versions"}
        return meta
    meta["exists"] = True
    versions = [str(item) for item in data["versions"] if item]
    version_map = {
        version: {"yanked": False, "deprecated": False, "published_at": None}
        for version in versions
    }
    meta["versions"] = version_map
    meta["latest_stable"] = select_latest_stable(version_map)
    meta["latest_any"] = (
        max(versions, key=lambda version: (_version_numbers(version), version))
        if versions
        else None
    )
    latest = meta["latest_stable"] or meta["latest_any"]
    if latest:
        license_value, repository, _, _ = _nuget_nuspec(package_lower, latest)
        meta["license"] = license_value
        meta["repository"] = repository
        published, _, _ = _nuget_published(package_lower, latest)
        if latest in version_map:
            version_map[latest]["published_at"] = published
    return meta


def get_metadata(ecosystem, name):
    if ecosystem == "npm":
        return fetch_npm(name)
    if ecosystem == "pypi":
        return fetch_pypi(name)
    if ecosystem == "crates":
        return fetch_crates(name)
    if ecosystem == "go":
        return fetch_go(name)
    if ecosystem == "nuget":
        return fetch_nuget(name)
    return _meta_base(ecosystem, name, "", now_utc()) | {
        "error": {
            "kind": "unsupported_ecosystem",
            "message": f"unsupported ecosystem: {ecosystem}",
        }
    }


def fetch_repo_info(repository):
    repo = extract_repository(repository)
    queried_at = now_utc()
    if not repo:
        return {
            "ok": False,
            "error": {"kind": "no_repository", "message": "no repository URL"},
            "source": "",
            "queried_at": queried_at,
        }
    match = re.match(r"https://(github\.com|gitlab\.com)/([^/]+)/([^/]+)", repo)
    if not match:
        return {
            "ok": False,
            "error": {"kind": "unsupported_host", "message": f"unsupported host: {repo}"},
            "source": repo,
            "queried_at": queried_at,
        }
    host, owner, name = match.group(1), match.group(2), match.group(3)
    if host == "github.com":
        url = f"https://api.github.com/repos/{owner}/{name}"
        headers = {"Accept": "application/vnd.github+json"}
        token = os.environ.get("GITHUB_TOKEN")
        if token:
            headers["Authorization"] = f"Bearer {token}"
        data, err = http_get_json(url, headers=headers)
        if err:
            return {"ok": False, "error": err, "source": url, "queried_at": queried_at}
        license_value = data.get("license") if isinstance(data, dict) else None
        if isinstance(license_value, dict):
            license_value = license_value.get("spdx_id")
        return {
            "ok": True,
            "archived": bool(data.get("archived")),
            "pushed_at": data.get("pushed_at") or data.get("updated_at"),
            "last_activity_at": data.get("updated_at"),
            "license": normalize_license(license_value),
            "html_url": data.get("html_url") or repo,
            "source": url,
            "queried_at": queried_at,
            "error": None,
        }
    project_path = urllib.parse.quote(f"{owner}/{name}", safe="")
    url = f"https://gitlab.com/api/v4/projects/{project_path}"
    headers = {}
    token = os.environ.get("GITLAB_TOKEN")
    if token:
        headers["PRIVATE-TOKEN"] = token
    data, err = http_get_json(url, headers=headers)
    if err:
        return {"ok": False, "error": err, "source": url, "queried_at": queried_at}
    license_value = data.get("license") if isinstance(data, dict) else None
    if isinstance(license_value, dict):
        license_value = license_value.get("key") or license_value.get("name")
    return {
        "ok": True,
        "archived": bool(data.get("archived")),
        "pushed_at": data.get("last_activity_at"),
        "last_activity_at": data.get("last_activity_at"),
        "license": normalize_license(license_value),
        "html_url": data.get("web_url") or repo,
        "source": url,
        "queried_at": queried_at,
        "error": None,
    }


def base_parser(description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--ecosystem", required=True, choices=ALLOWED_ECOSYSTEMS)
    parser.add_argument("--name", required=True)
    parser.add_argument("--version", default="")
    parser.add_argument("--policy", default=None)
    parser.add_argument("--out", default=None)
    return parser


def single_result(ecosystem, name, check_name, result):
    checks = {}
    for check in ALL_CHECKS:
        if check == check_name:
            checks[check] = result
        else:
            checks[check] = {
                "status": "UNKNOWN",
                "source": "",
                "evidence": "not evaluated by standalone check script",
                "queried_at": now_utc(),
            }
    status = result.get("status")
    if status == "FAIL":
        verdict = "DISQUALIFIED_BY_FACT"
    elif status == "UNKNOWN":
        verdict = "VERIFICATION_INCOMPLETE"
    elif status == "WARN":
        verdict = "PASS_WITH_WARNINGS"
    else:
        verdict = "PASS"
    disqualifying = []
    if verdict == "DISQUALIFIED_BY_FACT":
        codes = result.get("codes") or ([result.get("code")] if result.get("code") else [])
        disqualifying = [code for code in codes if code]
    warnings = [f"{check_name}: {result.get('evidence', '')}"] if status == "WARN" else []
    return {
        "candidate": name,
        "ecosystem": ecosystem,
        "checks": checks,
        "verdict": verdict,
        "disqualifying_facts": disqualifying,
        "warnings": warnings,
        "verification_complete": verdict != "VERIFICATION_INCOMPLETE",
        "queried_at": result.get("queried_at") or now_utc(),
    }


def emit(payload, out_path=None):
    text = json.dumps(payload, ensure_ascii=False, indent=2)
    if out_path:
        with open(out_path, "w", encoding="utf-8") as handle:
            handle.write(text + "\n")
    else:
        print(text)