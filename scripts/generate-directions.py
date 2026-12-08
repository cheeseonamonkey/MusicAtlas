#!/usr/bin/env python3
"""Compile the authored genre ontology into the runtime area dictionary."""
import argparse
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEX = ROOT / 'research/lexicon'
AXES = [{'name': 'popularity', 'aliases': ['popular', 'fame']}]
FALLBACK = ('heavy metal', 'jazz', 'classical', 'funk', 'gospel', 'novelty',
            'pop', 'hip-hop', 'electronic', 'country', 'punk rock', 'blues', 'rock')
# Adjectival query forms are lexical conveniences, not additional areas.
PHRASES = {'jazz': 'jazzy', 'funk': 'funky'}


def normalize(s):
    return ' '.join(re.sub(r'[-\u2010-\u2015\u2212]', ' ',
                          unicodedata.normalize('NFKC', s).lower()).split())


def build():
    genres = json.loads((LEX / 'genres.json').read_text())['genres']
    resolved = json.loads((LEX / 'exemplars-mbid.json').read_text())['concepts']
    names = {}
    areas = []
    for g in genres:
        name = g['prefLabel']
        records = resolved[g['id']]
        assert {r['name_as_in_lexicon'] for r in records} == set(g['exemplars']), name
        seeds = list(dict.fromkeys(r['mbid'] for r in records
                                  if r.get('in_snapshot') and r.get('mbid')))
        assert seeds, name
        entry = {'name': name, 'seeds': seeds, 'descriptors': g['descriptors']}
        if g['altLabels']:
            entry['aliases'] = g['altLabels']
        if name in PHRASES:
            entry['phrase'] = PHRASES[name]
        for surface in [name, *g['altLabels'], *([entry['phrase']] if 'phrase' in entry else [])]:
            key = normalize(surface)
            assert key not in names or names[key] == name, (surface, name, names.get(key))
            names[key] = name
        areas.append(entry)
    # Use the curated identity decisions for *all* exemplars, not one artist.
    identities = {}
    for records in resolved.values():
        for r in records:
            if r.get('in_snapshot') and r.get('mbid'):
                identities.setdefault(r['name_as_in_lexicon'], set()).add(r['mbid'])
    exemplars = {name: next(iter(ids)) for name, ids in sorted(identities.items()) if len(ids) == 1}
    quantity = json.loads((LEX / 'quantity-lexicon.json').read_text())
    modifiers = sorted({(form, entry['scope']) for entry in quantity['modifiers']['entries'] for form in entry['forms']})
    priors = {e['phrase']: {'interval': quantity['bands'][e['band']], 'provisional': False}
              for e in quantity['entries'] if e['band'] in quantity['bands']}
    for e in quantity['quantity_candidates']:
        priors.setdefault(e['phrase'], {'interval': e['interval'], 'provisional': True})
    # Reuse the same chart source as the graph ranking. Keep names unique,
    # retain a broad popular pool and preserve rank order.
    chart = json.loads((ROOT / 'corpus/priority.json').read_text())['artists']
    popular = list(dict.fromkeys(a['artist_name'] for a in chart if a.get('artist_mbid') and a.get('artist_name')))
    return {'popularArtists': popular, 'axes': AXES, 'directions': areas, 'exemplars': exemplars, 'quantityPriors': priors, 'quantityAliases': sorted(e['phrase'] for e in quantity['entries'] if e.get('alias_of')), 'modifiers': [{'form': form, 'scope': scope} for form, scope in modifiers]}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    doc = build()
    data = json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n'
    js_path = ROOT / 'web/arithmetic.js'
    js = js_path.read_text()
    lookup = {d['name']: d for d in doc['directions']}
    fallback = [lookup[n] for n in FALLBACK] + [dict(a, kind='axis') for a in AXES]
    block = 'const DEFAULT_DIRECTIONS=[\n' + ',\n'.join(
        ' ' + json.dumps(d, ensure_ascii=False, separators=(',', ':')) for d in fallback) + '\n];'
    updated, count = re.subn(r'const DEFAULT_DIRECTIONS=\[.*?\n\];', lambda _: block, js, flags=re.S)
    assert count == 1
    path = ROOT / 'web/directions.json'
    if args.check:
        assert path.read_text() == data, 'Regenerate web/directions.json'
        assert js == updated, 'Regenerate default directions'
    else:
        path.write_text(data)
        js_path.write_text(updated)
    print(f"{len(doc['directions'])} areas, {sum(len(d['seeds']) for d in doc['directions'])} resolved seeds")


if __name__ == '__main__':
    main()
