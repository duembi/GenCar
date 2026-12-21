import {
  GenomeJsonSchema,
  MORPH_GENE_COUNT,
  SCHEMA_VERSION,
  type Genome,
  type GenomeJson,
} from '@evodrive/shared';

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i] ?? 0;
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? (bytes[i + 1] ?? 0) : 0;
    const b2 = has2 ? (bytes[i + 2] ?? 0) : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;

    out += BASE64_ALPHABET[(triple >>> 18) & 0x3f] ?? '';
    out += BASE64_ALPHABET[(triple >>> 12) & 0x3f] ?? '';
    out += has1 ? (BASE64_ALPHABET[(triple >>> 6) & 0x3f] ?? '') : '=';
    out += has2 ? (BASE64_ALPHABET[triple & 0x3f] ?? '') : '=';
  }
  return out;
}

function decodeBase64(encoded: string): Uint8Array {
  const clean = encoded.replace(/[\r\n\s]/g, '');
  if (clean.length % 4 !== 0) {
    throw new Error('Invalid base64 length');
  }
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLen = (clean.length / 4) * 3 - padding;
  const out = new Uint8Array(byteLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_ALPHABET.indexOf(clean[i] ?? '');
    const c1 = BASE64_ALPHABET.indexOf(clean[i + 1] ?? '');
    const s2 = clean[i + 2] ?? '=';
    const s3 = clean[i + 3] ?? '=';
    const c2 = s2 === '=' ? 0 : BASE64_ALPHABET.indexOf(s2);
    const c3 = s3 === '=' ? 0 : BASE64_ALPHABET.indexOf(s3);
    if (c0 < 0 || c1 < 0 || (s2 !== '=' && c2 < 0) || (s3 !== '=' && c3 < 0)) {
      throw new Error('Invalid base64 character');
    }
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < byteLen) out[outIdx++] = (triple >>> 16) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = (triple >>> 8) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = triple & 0xff;
  }

  return out;
}

export function encodeMorphToBase64(morph: Float32Array): string {
  if (morph.length !== MORPH_GENE_COUNT) {
    throw new RangeError(
      `Expected morph genome length ${String(MORPH_GENE_COUNT)}, got ${String(morph.length)}`,
    );
  }
  const buffer = new ArrayBuffer(MORPH_GENE_COUNT * 4);
  const view = new DataView(buffer);
  for (let i = 0; i < MORPH_GENE_COUNT; i += 1) {
    view.setFloat32(i * 4, morph[i] ?? 0, true);
  }
  return encodeBase64(new Uint8Array(buffer));
}

export function decodeMorphFromBase64(data: string): Float32Array {
  const bytes = decodeBase64(data);
  if (bytes.byteLength !== MORPH_GENE_COUNT * 4) {
    throw new RangeError(
      `Expected ${String(MORPH_GENE_COUNT * 4)} bytes for morph genome, got ${String(bytes.byteLength)}`,
    );
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const morph = new Float32Array(MORPH_GENE_COUNT);
  for (let i = 0; i < MORPH_GENE_COUNT; i += 1) {
    morph[i] = view.getFloat32(i * 4, true);
  }
  return morph;
}

export function serializeGenome(genome: Genome): GenomeJson {
  return GenomeJsonSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: genome.meta.id,
    parentIds: [...genome.meta.parentIds],
    birthGeneration: genome.meta.birthGeneration,
    morphAge: genome.meta.morphAge,
    speciesId: genome.meta.speciesId,
    morph: {
      encoding: 'f32-base64',
      length: MORPH_GENE_COUNT,
      data: encodeMorphToBase64(genome.morph),
    },
    brain: genome.brain,
  });
}

export function deserializeGenome(raw: unknown): Genome {
  const parsed = GenomeJsonSchema.parse(raw);
  return {
    meta: {
      id: parsed.id,
      parentIds: parsed.parentIds,
      birthGeneration: parsed.birthGeneration,
      morphAge: parsed.morphAge,
      speciesId: parsed.speciesId,
      schemaVersion: parsed.schemaVersion,
    },
    morph: decodeMorphFromBase64(parsed.morph.data),
    brain: parsed.brain,
  };
}
