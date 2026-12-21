# İlerleme günlüğü

**Aktif faz:** 1

Ajan her faz sonunda aşağıdaki şablonla bir giriş ekler (en yeni en üstte).

---

## Faz 1 — Fizik çekirdeği · 2026-12-21

**Durum:** Tamamlandı (Kapı 7/7 geçti, bağımsız inceleme bulguları kapatıldı; PR #6 merge onayı bekleniyor)

**Tamamlanan görevler**
- [x] `config/sim.default.json` ve `packages/shared` (`schemaVersion = 1`, 92 genlik `GENE_TABLE`, `TrigProvider` zorunlu `decodeMorph()`, 24-float snapshot ve genişletilmiş Worker protokolü).
- [x] `packages/sim-core/src/detmath.ts` (saf JS SunSoft FDLIBM 5.3 portu: `detSin`, `detCos`, `detTan`, `detAtan`, `detAtan2`, `detLog`, `detExp`, `DET_TRIG`, `float64ToHex`; global `Math` mutasyonu yok) ve `patches/planck@1.5.1.patch` (`setTrigImpl` yaması, `ADR-011`).
- [x] `eslint.config.mjs`: `sim-core`, `evo`, `ml` ve `shared/src` içinde native `Math.{sin,cos,tan,atan2,exp,log,pow}` yasağı.
- [x] `packages/evo/src/genome/`: `randomGenome()`, idempotent `repairMorph()` (`ADR-013`), `f32-base64` serileştirme.
- [x] `packages/sim-core/src/{track,controller,car-sim}.ts`: AR(1) deterministik pist (3000 m), parçalı `ChainShape` (`ADR-015`), `sampleGroundYAt()` gözlem sorgusu (`ADR-016`), `WheelJoint`, `AutoController`, elenme kuralları, `writeSnapshot()`, `computeStateHash()`, `dispose()`.
- [x] `packages/runner`: `WorkerLike`, runtime-bağımsız `sim-worker-core`, Node `worker_threads` (tembel `node:v8` GC kancalı) + Browser Web Worker, `carIndex` sıralı `WorkerPool`, küresel `frameSeq` snapshot birleştirici (`global aliveCount` + en fazla 1 `SNAPSHOT_FLAG_LEADER`), hız modları (`1/5/20/unlimited`).
- [x] `apps/lab`: `run-random` ve `--warmup-steps` destekli, Worker içi canlı bellek ve `allAlive` penceresi raporlayan `bench` komutları (`ADR-014`).
- [x] `tests/golden/phase1-v1.json` (3 tohum × 20 araç, `golden.test.ts` tohum başına asenkron; `prng-v1.json` dokunulmadı).
- [x] `tests/cross-env/`: `v8-cos-repro.spec.ts`, `detmath-parity.spec.ts` (1.000.000 girdi), `worker-parity.spec.ts` (5 genom); `.github/workflows/ci.yml`'e eklendi.
- [x] İnceleme sonrası eksik testler ve kapsam: `fell`, `finished`, `observe()` 0..14 sayısal doğruluk, `applyAction()` negatif/kısmi/`NaN`, `Invariant #2b` (gerçek `CarSim`), `10.000` genom gerçek `CarSim` kurulumu, 4 Worker birleşik snapshot / `setFocus` / `pause`–`resume` / hata yayılımı, `apps/lab/tests/bench.test.ts`, `@vitest/coverage-v8` (%80 eşik).

**Kabul testleri**
| Test | Komut | Sonuç |
| --- | --- | --- |
| 1. Determinizm | `pnpm lab run-random --cars 100 --seed 7` | geçti (`distancesDigest = c6e93655c3c7f3fa118a71375c7b8dcb1653e39860ef34a3bb42e5576e6863ac`; `best=1106.65m`, `physics_error=0`) |
| 2. Bölünme bağımsızlığı | `run-random --cars 100 --seed 7 --workers 1` vs `4` | geçti (birebir aynı `distancesDigest`; `pool.test.ts` 1 vs 4 geçti) |
| 3. Çapraz ortam (Gate 3) | `pnpm test:v8-cos-repro && pnpm test:detmath-parity && pnpm test:cross-env` | geçti (Node `v22.23.5` / V8 `12.4.254.21-node.57` vs `Chrome/158.0.8127.36` / V8 `15.8.62.31`: `detmath` 1.000.000 girdide 0 bit farkı; Worker parity 5/5 bit-bire-bir eşit, araç 3: 2210 adım, `516.6841471159231m`) |
| 4. Performans (Gate 4) | `pnpm lab bench --cars 100 --steps 600` (`workers=3`, `warmupSteps=60`) | geçti (`workerMaxMeanStepMs = 6.748 ms`, `amortizedStepMs = 6.851 ms`, `meanParallelStepMs = 7.979 ms < 8.0 ms`, `p95ParallelStepMs = 21.346 ms`, `meanAliveCars = 66.72`, `allAliveSteps = 157`, `allAliveWorkerMaxMeanMs = 12.982 ms`, `heapKBPerCar = 104.89 KB` Worker canlı fark) |
| 5. Fizik invaryantları #1, #2, #7 | `invariants.test.ts` + `car-sim.test.ts` | geçti (4/4 invaryant `#2b CarSim` dahil; 10/10 `car-sim`: `fell`, `finished`, `observe 0..14`, `applyAction`, `rayCast` `< 1e-4 m`, parça sınırı `<= 3` fixture) |
| 6. Onarım (10.000 genom + `fast-check`) | `packages/evo/tests/genome.test.ts` | geçti (5/5 test: 10.000 rastgele genom gerçek `createCarSim` + 1 adım doğrulaması + 500 `fast-check` idempotent) |
| 7. Altın tohum regresyonu | `tests/golden/golden.test.ts` | geçti (4/4 test: `prng-v1.json` dokunulmadan geçti, `phase1-v1.json` tohum 0/1/2 geçti) |

**Ölçümler**
- Satır kapsamı (`pnpm test:coverage`, `@vitest/coverage-v8`): toplam **%93.41** (`sim-core`: **%93.32**, `evo`: **%93.70**, `funcs: %100`, hedef ≥ %80).
- `workers=4, warmupSteps=60` karşılaştırması: `totalWallMs=3957.66`, `amortizedStepMs=6.596 ms`, `workerMaxMeanStepMs=6.499 ms` (gerçek duvar saati 3 Worker'dan hızlı), `meanParallelStepMs=8.674 ms` (senkronize olmayan `max_w` üst sınırı), `allAliveWorkerMaxMeanMs=13.344 ms`, `heapKBPerCar=100.36 KB`.
- Tam doğrulama zinciri: `pnpm typecheck` (0 hata), `pnpm lint` (0 hata), `pnpm test:coverage` (13 dosya / 53 test geçti, 0 hata), `pnpm build` (7/7 paket).

**Spesifikasyondan sapmalar**
- `ADR-011`: FDLIBM 5.3 `detmath.ts` + `planck@1.5.1` yaması + ESLint `Math.*` yasağı (global `Math` değiştirilmedi).
- `ADR-012`: `decodeMorph()` ve `GENE_TABLE` `@evodrive/shared`'da (`TrigProvider` zorunlu).
- `ADR-013`: `repairMorph()` 10:1 kütle oranı için çift yönlü yoğunluk/yarıçap onarımı.
- `ADR-014`: `apps/lab` → `@evodrive/runner` importu.
- `ADR-015`: Parçalı dinamik `ChainShape` penceresi (64 segment, ±40 m, hayalet köşeler).
- `ADR-016`: `observe()` kanal 9 için `world.rayCast` yerine `sampleGroundYAt(pos.x)` (Faz 3 köprü/sarkıt/basamakta yeniden değerlendirilecek).

**Bilinen sorunlar / devreden işler**
- `planck@1.5.1` ve `stage-js@1.0.2` `engines.node >= 24.0` beyan ettiği için Node 22.23.5'te `WARN Unsupported engine` uyarısı verir (çalışma zamanını etkilemiyor).
- `bench` `allAliveWorkerMaxMeanMs` (100 araç tamamı canlıyken ~`13.0 ms`) 2.0 GHz 4 vCPU üzerinde Faz 2–3'te evrimle araç ömrü uzadığında tekrar izlenecektir.

**Kullanıcı onayı gereken konular**
- PR #6 merge onayı ve Faz 2'ye geçiş.

---

## Faz 0 — Temel · 2026-12-20

**Durum:** Tamamlandı (Kapı 4/4 geçti; kullanıcı onayı ve bağımsız Carbon kapı incelemesi bekleniyor)

**Tamamlanan görevler**
- [x] Superpowers Faz 0 skill'leri (`test-driven-development`, `systematic-debugging`, `verification-before-completion`) incelendi ve kuruldu; `.agents/skills/` altındaki 9 proje skill'i listelendi ve okundu.
- [x] `duembi/GenCar` public GitHub reposu açıldı; `.gitignore`, `.editorconfig`, MIT `LICENSE` ve `README.md` (Hızlı Başlangıç) eklendi.
- [x] pnpm workspace kuruldu: `packages/{shared,sim-core,evo,ml,runner}`, `apps/{web,lab}` (`apps/env-server` ve `python/` açılmadı).
- [x] `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, ES2022, `moduleResolution: bundler`) ve kök `tsconfig.json` yapılandırıldı.
- [x] ESLint (`@typescript-eslint/strict`, paket sınırları, `sim-core`/`evo`/`ml` için yasaklı global/property kuralları), Prettier ve Vitest kuruldu.
- [x] `config/sim.default.json` ve `packages/shared` (SI birim tipleri, `zod` konfigürasyon ve manifest şemaları, 4 birim testi) tamamlandı.
- [x] `packages/sim-core/src/rng.ts` (`splitmix32`, `xoshiro128**`, `hashSeed`, `deriveStream`, `nextFloat`, `nextInt`, önbellekli Box–Muller `nextGaussian`) ve 7 birim testi (tohum 42 için sabitlenmiş ilk 10 değer + akış bağımsızlığı) tamamlandı.
- [x] `apps/lab` (`commander` ile `pnpm lab hello --seed N` → `runs/hello/<seed>/manifest.json` ve `rngDigest`, 2 birim testi) tamamlandı.
- [x] `tests/golden/` (`prng-v1.json`, `golden.test.ts`) ve `pnpm golden:update` script'i eklendi.
- [x] `.github/workflows/ci.yml` ve `docs/notes/00-setup.md` eklendi.

**Kabul testleri**
| Test | Komut | Sonuç |
| --- | --- | --- |
| 1. Tam doğrulama zinciri | `pnpm install && pnpm typecheck && pnpm lint && pnpm test && pnpm build` | geçti (0 TS hatası, 0 lint hatası, 4 dosya / 14 test geçti, 7 paket derlendi) |
| 2. Deterministik CLI manifest | `pnpm lab hello --seed 7` (2 kez) | geçti (`rngDigest = 1de90dccebb6e62110c138f0cbe8393fc41b7bd503645e30ec2d50c947fdcb6d`, iki koşuda birebir eşit) |
| 3. `Math.random()` lint koruması | `packages/sim-core/src/index.ts` içine geçici `Math.random()` + `pnpm lint` → geri al + `pnpm lint` | geçti (`no-restricted-properties` ile exit 1 verdi; geri alındıktan sonra exit 0) |
| 4. CI ilk push'ta yeşil | GitHub Actions (`duembi/GenCar`, commit `d99a870`) | geçti (22s — https://github.com/duembi/GenCar/actions/runs/50647620205) |

**Ölçümler**
- `pnpm test`: 4 dosya, 14 test, 1.99s.
- GitHub Actions CI (`Typecheck, Lint, Test & Build`): 22s, `conclusion: success`.

**Spesifikasyondan sapmalar**
- Yok. (`pnpm-workspace.yaml` içinde pnpm 12 gereği `allowBuilds: { esbuild: true }` eklendi; ESLint flat config'de paket sınırları `no-restricted-imports` ile yerel olarak zorlandı.)

**Bilinen sorunlar / devreden işler**
- GitHub Actions logunda `actions/checkout@v4`, `actions/setup-node@v4`, `pnpm/action-setup@v4` için Node 20 → Node 24 geçiş uyarısı (annotation) görüldü; iş akışı yeşil geçti, ileride v5/güncel sürümlere yükseltilebilir.

**Kullanıcı onayı gereken konular**
- Bağımsız Faz 0 kapı incelemesi (Gemini Carbon, yeni sohbet — bkz. `plan/MODELS.md`) ve Faz 1'e geçmek için `"kapı geçti, devam"` onayı.

---

<!--
## Faz N — <ad> · <tarih>

**Durum:** Tamamlandı / Devam ediyor / Engellendi

**Tamamlanan görevler**
- [x] …

**Kabul testleri**
| Test | Komut | Sonuç |
| --- | --- | --- |
| … | `pnpm …` | geçti / kaldı (çıktı özeti) |

**Ölçümler** (performans, deney sonuçları; rapor bağlantıları)

**Spesifikasyondan sapmalar** (ne, neden, ADR numarası)

**Bilinen sorunlar / devreden işler**

**Kullanıcı onayı gereken konular**
-->
