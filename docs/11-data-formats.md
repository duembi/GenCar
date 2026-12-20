# 11 — Veri formatları

Tüm şemalar `packages/shared` içinde TypeScript tipi + `zod` doğrulayıcısı olarak tanımlanır. Python tarafı aynı alanları `pydantic` modelleriyle okur.

## 1. Genom (JSON)

```json
{
  "schemaVersion": 1,
  "id": "g-000123-0045",
  "parentIds": ["g-000122-0007", "g-000122-0031"],
  "birthGeneration": 123,
  "morphAge": 2,
  "speciesId": 7,
  "morph": { "encoding": "f32-base64", "length": 0, "data": "…" },
  "brain": {
    "nodes": [{ "id": 0, "kind": "input" }, { "id": 20, "kind": "output" }, { "id": 31, "kind": "hidden", "act": "tanh" }],
    "conns": [{ "innov": 5, "from": 0, "to": 20, "w": 0.42, "enabled": true }]
  }
}
```

- `morph.length` gen tablosu uzunluğuna eşittir (`docs/03-genome.md`); tablo `schemaVersion` ile birlikte sürümlenir.
- Kimlik biçimi: `g-<nesil 6 hane>-<carIndex 4 hane>`.
- Her `schemaVersion` artışı `packages/evo/src/migrations/` içinde `vN → vN+1` dönüştürücüsü ve testi gerektirir.

## 2. Koşu çıktıları (Node)

```
runs/<expId>/<seed>/
  manifest.json          # git hash, tam konfigürasyon, tohum, schemaVersion, model hash'leri, başlangıç/bitiş zamanı
  generations.jsonl      # nesil başına bir satır
  cars.jsonl             # (opsiyonel, --log-cars) araç başına bir satır
  failures.jsonl         # Faz 5+: arıza olayları
  windows.npz            # Faz 5+: PdM pencereleri (Python yazar, Node ham .bin + .json yazar)
  population/gen-XXXX.json   # her 25 nesilde popülasyon
  hall-of-fame.json
```

### `generations.jsonl` satırı

```json
{ "gen": 42, "simSteps": 10080000, "wallMs": 213400,
  "dist": { "best": 812.4, "top10": 640.2, "mean": 210.5, "median": 150.0 },
  "species": [ { "id": 3, "size": 18, "best": 812.4 } ],
  "diversity": { "meanDMorph": 0.21 },
  "causes": { "flipped": 31, "stuck": 52, "energy": 0, "mechanical": 0, "fell": 2, "timeout": 13, "finished": 2, "physics_error": 0 },
  "efficiency": { "meanMPerKJ": null },
  "pdm": { "failureRate": null, "modelVersion": null },
  "surrogate": { "enabled": false, "spearman": null },
  "era": 1 }
```

`null` = o fazda henüz yok. Değerler uydurulmaz (`AGENTS.md` §3.3).

### `cars.jsonl` satırı

`{ "gen", "carIndex", "genomeId", "dist", "timeS", "energyKJ", "cause", "speciesId", "ptPreset", "wheels", "massKg" }`

### `failures.jsonl` satırı

`{ "gen", "carIndex", "tS", "component": "axle|susp|powertrain", "slot": 0, "x": 812.4 }`

### PdM penceresi (Node ham çıktı)

- `windows.bin`: little-endian `float32`, art arda `[64 × 9]` pencere + `[4]` birikimli özellik.
- `windows.meta.jsonl`: pencere başına `{ "gen", "carIndex", "tEndS", "durationS", "event", "component" }`.
- Python `evodrive.data.build_npz()` bunları `windows.npz`'ye çevirir (`docs/06-wear-pdm.md` §4).

## 3. Snapshot tamponu (Worker → ana thread)

Her mesajda tek bir `Float32Array` (transferable). Başlık + araç kayıtları:

| Ofset | Alan |
| --- | --- |
| 0 | `simTimeS` |
| 1 | `generation` |
| 2 | `aliveCount` |
| 3 | `recordCount` (bu mesajdaki araç sayısı) |
| 4… | Araç kayıtları, her biri 24 float |

Araç kaydı (24 float): `carIndex, flags, x, y, angle, vx, vy, w0x, w0y, w0a, w1x, w1y, w1a, w2x, w2y, w2a, w3x, w3y, w3a, energyRatio, p5, throttle, reserved, reserved`.

- `flags` bit alanı: 0 canlı, 1 lider, 2 elendi (bu karede), 3 bitirdi, 4–7 elenme sebebi kodu.
- Aktif olmayan teker slotları `NaN`.
- Araç geometrisi (şasi köşeleri, teker yarıçapları) snapshot'ta yoktur; nesil başında `genomes` mesajıyla bir kez gönderilir ve ana thread önbelleğe alır.
- Lider aracın detay kanalları (aero panel kuvvetleri, beyin aktivasyonları, sensör şeridi) ayrı bir `leaderDetail` mesajıyla 10 Hz'de gelir.

## 4. Worker mesajları

Tüm mesajlar `{ type, ...payload }` biçiminde, `shared/src/protocol.ts` içinde ayrık birleşim tipi.

| Yön | `type` | Payload |
| --- | --- | --- |
| runner → sim | `init` | konfigürasyon, pist tohumu, worker kimliği |
| runner → sim | `startGeneration` | `generation`, `carIndices[]`, `genomes[]`, model sürümleri |
| runner → sim | `setSpeed` | `stepsPerFrame` veya `unlimited` |
| runner → sim | `setFocus` | snapshot istenen `carIndices[]` |
| runner → sim | `pause` / `resume` | — |
| sim → runner | `snapshot` | `Float32Array` (§3) |
| sim → runner | `leaderDetail` | lider detay kanalları |
| sim → runner | `carFinished` | `carIndex`, sonuç özeti |
| sim → runner | `generationDone` | `results[]` (carIndex sırasında) |
| sim → runner | `pdmWindows` | pencere tamponu + meta (Faz 5+) |
| sim → runner | `error` | mesaj, yığın izi, `carIndex` |

## 5. IndexedDB (tarayıcı)

Veritabanı `evodrive`, sürüm 1. Depolar: `runs` (anahtar `runId`), `population` (anahtar `runId`), `hallOfFame` (anahtar `[runId, generation]`), `settings`. Her kayıtta `schemaVersion`.

## 6. Modeller

`models/` altında: `hazard_v{N}.onnx`, `gcn_v{N}.onnx`, `policy_<kol>_<morfoloji>_v{N}.onnx` + her biri için `*.meta.json` (eğitim verisi koşuları, metrikler, girdi normalleştirme istatistikleri, sha256).
