import contextlib
import importlib.util
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("verify_system_version", Path(__file__).with_name("verify_system_version.py"))
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


class CoordinatedVersionGate(unittest.TestCase):
    def test_feat_candidate_only_when_manifest_matches_on_develop(self):
        version, release, branch = "7.22.0", "coordinated-release", "feat/cargo-detail-7220"
        metadata = {"version": version, "ecosystemVersion": version, "releaseId": release}
        target = {"version": "7.21.5", "ecosystemVersion": "7.21.5"}
        manifest = {"ecosystemVersion": version, "releaseId": release, "productionDeploymentAuthorized": False,
                    "components": [{"component": "DholeWeb", "version": version}, {"component": "DholeSystem", "version": version}],
                    "branches": {"candidate": branch}}
        def fetch(path, ref):
            return target if ref in {"develop", "master"} else manifest if path == "release-manifest.json" else metadata
        cwd = os.getcwd()
        with tempfile.TemporaryDirectory() as temp:
            try:
                os.chdir(temp)
                Path("version.json").write_text(json.dumps(metadata))
                Path("package.json").write_text(json.dumps({"version": version}))
                with patch.dict(os.environ, {"GITHUB_TOKEN": "test", "GITHUB_HEAD_REF": branch, "GITHUB_EVENT_NAME": "pull_request", "DH_SYSTEM_BRANCH": "develop"}), patch.object(gate, "contents_json", side_effect=fetch):
                    with contextlib.redirect_stdout(io.StringIO()):
                        gate.main()
                    manifest["productionDeploymentAuthorized"] = True
                    with self.assertRaises(ValueError):
                        gate.main()
                    manifest["productionDeploymentAuthorized"] = False
                    with patch.dict(os.environ, {"DH_SYSTEM_BRANCH": "master"}):
                        with self.assertRaises(ValueError):
                            gate.main()
            finally:
                os.chdir(cwd)
