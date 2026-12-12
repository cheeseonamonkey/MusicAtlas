#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
output=${1:-.cache/pages}
release=${PAGES_RELEASE:-}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
api="$output/api/v1"
if [[ -n "$release" ]]; then
 python3 scripts/pages-release.py "$release" "$tmp"
 if [[ -f "$tmp/profile-overlay.tar" ]]; then
  mkdir "$tmp/index"
  tar -xf "$tmp/web-atlas-index.tar" -C "$tmp/index"
  python3 scripts/profile-overlay.py install "$tmp/index" "$tmp/profile-overlay.tar" "$tmp/web-atlas-index.sha256"
  python3 scripts/install-index.py "$tmp/index" "$api"
 else
  python3 scripts/install-index.py "$tmp/web-atlas-index.tar" "$api"
 fi
else
 go build -o "$tmp/degrees" .
 db="$tmp/seed.sqlite"
 "$tmp/degrees" -db "$db" import corpus/*.jsonl
 "$tmp/degrees" -db "$db" stats > "$tmp/stats.txt"
 "$tmp/degrees" -db "$db" export-static | gzip -n -6 > "$tmp/graph.json.gz"
 uv run --no-project --with orjson==3.11.4 scripts/static-index.py "$tmp/graph.json.gz" "$tmp/index" --stats "$tmp/stats.txt"
 uv run --no-project --with orjson==3.11.4 scripts/static-index.py "$tmp/graph.json.gz" "$tmp/index" --stats "$tmp/stats.txt" --verify
 # The seed site must carry the sparse profile section like a release
 # build: the pages/browser arithmetic fixtures gate on it and would
 # otherwise silently skip in CI.
 uv run --no-project --python 3.12 --with numpy==2.2.6 --with scipy==1.15.3 --with orjson==3.11.4 python scripts/embeddings.py "$tmp/index" --profile-only
 python3 scripts/install-index.py "$tmp/index" "$api"
fi
mkdir -p "$api/ontology"
cp web/{index.html,style.css,app.js,export-svg.js,export-scene.js,fflate.min.js,fflate.LICENSE,three.module.min.js,GLTFExporter.js,three.LICENSE,graph.js,graph-client.js,graph-worker.js,cytoscape.min.js,cytoscape.LICENSE,force-graph-3d.min.js,force-graph-3d.min.js.LEGAL.txt,force-graph-3d.LICENSE,viewer.js,relationships.js,arithmetic.js,panel.js,directions.json,grounding.js,grounding-model.json,grounding-model.bin,grounding-tokenizers.LICENSE,grounding-model.LICENSE,layout-worker.min.js,layout-worker.LICENSE,chains-paper.pdf,arithmetic-paper.pdf,music-atlas-paper.pdf} "$output/"
mkdir -p "$output/Label"
cp web/Label/index.html "$output/Label/"
version=$(git rev-parse --short HEAD)
sed -i 's/<head>/<head><meta name="static-graph" content="true">/' "$output/index.html"
sed -i -E 's/(src|href)="([^"]+\.(js|css))"/\1="\2?v='"$version"'"/g' "$output/index.html"
cp ontology/{relations,categories}.json "$api/"
cp ontology/*.ttl "$api/ontology/"
touch "$output/.nojekyll"
