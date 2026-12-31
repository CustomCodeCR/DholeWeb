#!/usr/bin/env python3
"""Require matching DholeSystem version on target or same-release PR candidate."""
import json
import os
import sys
from pathlib import Path
from time import time_ns
from urllib.parse import quote
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def contents_json(path: str, ref: str) -> dict:
    encoded = quote(ref, safe="")
    api_url = f"https://api.github.com/repos/CustomCodeCR/DholeSystem/contents/{path}?ref={encoded}"
    headers = {
        "Accept": "application/vnd.github.raw+json",
        "Cache-Control": "no-cache",
        "User-Agent": "Dhole-Version-Gate",
    }
    # GITHUB_TOKEN is scoped to DholeWeb. DholeSystem also exposes its release metadata publicly.
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        with urlopen(Request(api_url, headers=headers), timeout=20) as response:
            return json.load(response)
    except HTTPError as api_error:
        api_error.close()
        if api_error.code not in {403, 404, 429}:
            raise ValueError(f"DholeSystem/{ref}:{path}: GitHub API HTTP {api_error.code}") from api_error
        raw_url = (f"https://raw.githubusercontent.com/CustomCodeCR/DholeSystem/"
                   f"{quote(ref, safe='/')}/{quote(path, safe='/')}?release_check={time_ns()}")
        try:
            with urlopen(Request(raw_url, headers={
                "Accept": "application/json", "Cache-Control": "no-cache",
                "User-Agent": "Dhole-Version-Gate",
            }), timeout=20) as response:
                return json.load(response)
        except HTTPError as raw_error:
            raw_error.close()
            raise ValueError(f"DholeSystem/{ref}:{path}: GitHub API HTTP {api_error.code}; "
                             f"raw HTTP {raw_error.code}") from raw_error


def matches_release(web: dict, system: dict) -> bool:
    return (web["version"] == system["version"] == system["ecosystemVersion"]
            and web["releaseId"] == system["releaseId"]
            and web["businessReleaseId"] == system["businessReleaseId"])


def main():
    branch = os.environ.get("DH_SYSTEM_BRANCH", "develop").strip()
    if branch not in {"develop", "master"}:
        raise ValueError(f"Unsupported DholeSystem release branch: {branch}")

    metadata = json.loads(Path("version.json").read_text(encoding="utf-8"))
    version = metadata["version"]
    pkg = json.loads(Path("package.json").read_text(encoding="utf-8"))["version"]
    if not version == pkg == metadata["ecosystemVersion"]:
        raise ValueError(f"Web version metadata {version}, ecosystem {metadata['ecosystemVersion']}, package {pkg}")

    system = contents_json("version.json", branch)
    if matches_release(metadata, system):
        print(f"PASS Web/System shared release version {version} ({branch})")
        return

    # A coordinated Web/System release cannot update two repos atomically.
    # While validating a PR into develop, require matching System candidate branch,
    # release ID, and CENTRAL manifest. This is not a production/master bypass.
    candidate = os.environ.get("GITHUB_HEAD_REF", "").strip()
    is_pr = os.environ.get("GITHUB_EVENT_NAME") == "pull_request"
    if (branch == "develop" and is_pr
            and candidate.startswith(("fix/", "feat/", "feature/", "hotfix/"))):
        system = contents_json("version.json", candidate)
        manifest = contents_json("release-manifest.json", candidate)
        versions = {c["component"]: c["version"] for c in manifest["components"]}
        if (matches_release(metadata, system)
                and manifest["ecosystemVersion"] == version
                and manifest["releaseId"] == metadata["releaseId"]
                and manifest["businessReleaseId"] == metadata["businessReleaseId"]
                and manifest.get("productionDeploymentAuthorized") is False
                and versions.get("DholeWeb") == version
                and versions.get("DholeSystem") == version
                and candidate in manifest.get("branches", {}).values()):
            print(f"PASS Web/System coordinated PR candidate {version} ({candidate}); "
                  "develop still requires integration before deployment")
            return
        raise ValueError("DholeSystem candidate, component versions and central "
                         "release manifest do not match this Web release")

    raise ValueError(
        f"Web {version} (package {pkg}) does not match DholeSystem/{branch} "
        f"{system['version']} ({system['releaseId']}) for release {metadata['releaseId']}; "
        "no verified coordinated PR candidate is allowed")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as error:
        print(f"FAIL Dhole Web/System version sync: {error}", file=sys.stderr)
        sys.exit(1)
