"""Package/install profile data without duplicating or changing the base corpus."""
import argparse
import json
import pathlib
import tarfile
import tempfile
import shutil

SECTIONS = ("profile_embedding", "signals", "embedding", "neighbors", "phrases")


def digest(path):
    return path.read_text().split()[0]


def package(root, archive, base):
    manifest = json.loads((root / "manifest.json").read_text())
    sections = {k: v for k, v in manifest["sections"].items() if k in SECTIONS}
    assert "profile_embedding" in sections and "signals" in sections
    meta = {"base_sha256": digest(base), "sections": sections, "embeddings": manifest["embeddings"]}
    with tempfile.TemporaryDirectory() as d:
        p = pathlib.Path(d) / "overlay.json"
        p.write_text(json.dumps(meta))
        with tarfile.open(archive, "w") as tar:
            tar.add(p, arcname="overlay.json")
            for s in sections.values():
                for name in [s["index"], *s["packs"]]:
                    assert pathlib.Path(name).name == name
                    tar.add(root / name, arcname=name)


def install(root, archive, base):
    manifest_path = root / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    with tarfile.open(archive) as tar:
        meta = json.load(tar.extractfile("overlay.json"))
        if meta["base_sha256"] != digest(base):
            raise ValueError("profile overlay belongs to a different corpus")
        sections = meta["sections"]
        assert set(sections) <= set(SECTIONS)
        assert {"profile_embedding", "signals"} <= set(sections)
        for s in sections.values():
            for name in [s["index"], *s["packs"]]:
                assert pathlib.Path(name).name == name
                member = tar.getmember(name)
                assert member.isfile()
                with tar.extractfile(member) as src, (root / name).open("wb") as dest:
                    shutil.copyfileobj(src, dest)
    manifest["sections"].update(sections)
    manifest["embeddings"] = meta["embeddings"]
    manifest_path.write_text(json.dumps(manifest))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("mode", choices=["package", "install"])
    p.add_argument("root", type=pathlib.Path)
    p.add_argument("archive", type=pathlib.Path)
    p.add_argument("base_checksum", type=pathlib.Path)
    a = p.parse_args()
    (package if a.mode == "package" else install)(a.root, a.archive, a.base_checksum)
