#!/usr/bin/env python3
"""Quantize the pinned MIT Potion model for local, static-browser inference."""
import argparse
import json
from pathlib import Path

import numpy as np
from safetensors.numpy import load_file

ROOT = Path(__file__).resolve().parents[1]
MODEL = 'minishlab/potion-base-2M'
REV = '389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('snapshot', type=Path, help=f'local {MODEL} snapshot at {REV}')
    args = parser.parse_args()
    path = args.snapshot
    if path.name != REV:
        raise ValueError(f'Expected pinned snapshot {REV}')
    matrix = load_file(path / 'model.safetensors')['embeddings']
    scale = np.maximum(np.abs(matrix).max(axis=1), 1e-12) / 127
    quantized = np.rint(matrix / scale[:, None]).clip(-127, 127).astype('i1')
    metadata = dict(model=MODEL, revision=REV, license='MIT', rows=matrix.shape[0],
                    dim=matrix.shape[1], tokenizer=json.loads((path / 'tokenizer.json').read_text()),
                    config=json.loads((path / 'tokenizer_config.json').read_text()))
    (ROOT / 'web/grounding-model.json').write_text(json.dumps(metadata, ensure_ascii=False, separators=(',', ':')) + '\n')
    (ROOT / 'web/grounding-model.bin').write_bytes(quantized.tobytes() + scale.astype('<f4').tobytes())


if __name__ == '__main__':
    main()
