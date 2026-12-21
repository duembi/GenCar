# 01 — Fizik Çekirdeği Nasıl Çalışıyor?

Bu not, Faz 1'de kurulan deterministik 2D araç fiziği çekirdeğini (`sim-core`), 92 genlik genom sistemini (`shared` + `evo`) ve `WorkerLike` paralel çalıştırma katmanını (`runner`) özetler.

## 1. Araç Başına İzole Fizik Dünyası (`ADR-001`)

Tek bir Box2D/Planck dünyasında başlangıçta üst üste doğan 100 araç konduğunda, `filterGroupIndex: -1` kullanılsa bile broadphase katmanı `O(N²)` çift üretir. Bu yüzden **her araç kendi `planck.World` örneğinde** simüle edilir:
- Araç-araç etkileşim maliyeti tamamen **0**'dır.
- Bir araç elendiğinde `dispose()` çağrısıyla tüm dünya referansı hemen serbest bırakılır.
- Aynı araçlar farklı sayıda Worker'a bölünse bile sonuçlar bit düzeyinde değişmez.

## 2. Sabit Deterministik Pist ve İleri Eğim Sorgusu (`packages/sim-core/src/track.ts`)

- **Başlangıç platformu:** `0–15 m` tamamen düz (`y = 0`, `θ = 0`); araçlar `x = 5 m`, `y = zemin + 2 m` noktasında doğar.
- **Zorlaşan arazi:** `1.5 m` segmentli sınırlı AR(1) rastgele yürüyüş (`θ_k = clamp(0.7·θ_{k-1} + N(0, σ(d)), -θ_max(d), +θ_max(d))`). `θ_max ≤ 1.0 rad < π/2` olduğundan `x` kesin olarak artar.
- **Hayalet çarpışma koruması:** Tek tek `Edge` segmentleri yerine `ChainShape(vertices, false)` kullanılır; böylece segment ek yerlerinde tekerler takılmaz.
- **İkili arama:** 2/4/6/8/10 m ilerideki yol eğimleri ışın (`rayCast`) atmadan `xs` dizisinde ikili aramayla `O(log N)` maliyetle okunur.

## 3. 92 Genlik Genom ve İdempotent Onarım (`packages/shared/src/genome.ts`, `packages/evo/src/genome/repair.ts`)

Tüm genler `[0, 1]` aralığında normalleştirilmiş tek bir `Float32Array(92)` içinde saklanır (`ADR-009`, `ADR-012`). Faz 1'de yalnız şasi (17 gen) ve 4 teker slotu (36 gen) ifade edilir; diğer aileler (sembolik primitifler, aero kanatçık, güç ünitesi, iticiler) **uyuyan genler** olarak şimdiden ayrılmıştır.

- **Polar şasi:** 8 köşe `α_i = 2π (i + 0.9·(g - 0.5)) / 8` sırasıyla saat yönü tersinde (CCW) üretilir; her ardışık çift merkezle bir üçgen `Polygon` fixture'ı oluşturur.
- **Onarım (`repairMorph`, `ADR-013`):** Geçersiz genomlar atılmaz, deterministik olarak onarılır: (1) sonlu olmayan değerler `0.5` yapılır ve `[0, 1]`'e kırpılır, (2) aktif teker yoksa slot 0 açılır, (3) şasi alanı `< 0.5 m²` ise yarıçaplar büyütülür, (4) `totalMass / minPartMass ≤ 10` kuralı için ağır parçanın yoğunluğu düşürülür, gerekirse hafif parçanın yoğunluğu/yarıçapı ayarlanır. `repairMorph(repairMorph(g))` bit düzeyinde aynı çıktıyı verir.
- **Serileştirme:** `f32-base64` (little-endian), Node `Buffer` bağımlılığı olmadan hem tarayıcı Worker'da hem Node'da aynı çalışır.

## 4. `WheelJoint` Süspansiyon, Gözlem ve Elenme (`packages/sim-core/src/car-sim.ts`)

- Her aktif teker ayrı dinamik gövdedir ve şasi köşesine `WheelJoint` ile bağlanır (`frequencyHz = 4.0 · stiffnessMul`, 60 Hz'de ≤ 15 Hz güvenli sınır; `dampingRatio = 0.7 · dampingMul`).
- `AutoController` torku BoxCar2D formülünü kullanır: `τ_max = m_total · |g_y| · sin(0.6) / r`, `motorSpeed = -20 rad/s`.
- **20 kanallı gözlem (`observe`):** hız, açı `(detSin, detCos)`, açısal hız, tekerlek yer teması (`getContactList` yürüyüşü), `sampleGroundYAt(x)` ile doğrudan yer yüksekliği (tek aşağı `rayCast` ile `< 1e-4 m` eşdeğer), 5 ileri eğim kanalı, ayrılmış 4 kanal (0) ve bias (1).
- **Elenme sırası:** `physics_error` (NaN veya `> 80 m/s`) → `finished` (`x ≥ finishXM`) → `fell` (`y < -50 m`) → `flipped` (`detCos(θ) < -0.5`, kesintisiz 2 s) → `stuck` (4 s içinde `< 0.3 m` ilerleme, halka tampon) → `timeout` (90 s).

## 5. `WorkerLike` Havuzu ve Determinizm Garantisi (`packages/runner`)

- `sim-worker-core.ts` çalışma ortamından bağımsızdır; aynı kod `node-worker.ts` (`worker_threads`) ve `browser-worker.ts` (Web Worker) tarafından sarılır.
- Araç PRNG akışı yalnızca `(runSeed, generation, carIndex)` ile türetilir (`workerId` asla girmez).
- `WorkerPool` sonuçları varış sırasına bakmadan her zaman `carIndex` sırasına dizer. Bu sayede **Worker 1 = Worker 4** ve **Tarayıcı Web Worker = Node `worker_threads`** eşitliği sağlanır.
- **Küresel snapshot birleştirme:** `WorkerPool`, her `frameSeq` için tüm aktif Worker parçalarını tek bir `Float32Array` tamponunda birleştirir (`carIndex` artan sırada, toplam küresel `aliveCount` ve tüm popülasyonda en fazla **1** `SNAPSHOT_FLAG_LEADER`). `setFocus` yalnız döndürülen kayıtları filtreler; `aliveCount` küresel kalır.

## 6. Çapraz V8 Determinizmi: FDLIBM 5.3 `detmath.ts` ve Planck.js Yaması (`ADR-011`)

- **Kök neden:** Node.js `v22.23.5` (`V8 12.4.254.21-node.57`) ve `Chrome/158.0.8127.36` (`V8 15.8.62.31`) arasında native `Math.cos` 1-ULP farklılaşır (`tests/cross-env/v8-cos-repro.spec.ts`):
  - `x = 2.3888449846182427` (`0x40031c5ac261311a`)
  - Native `Math.cos(x)`: Node `0xbfe75aa131bce02b` ≠ Chrome `0xbfe75aa131bce02a`
  - `detCos(x)`: Node `0xbfe75aa131bce02b` === Chrome `0xbfe75aa131bce02b`
- **Çözüm (global `Math` mutasyonu yok):**
  - `packages/sim-core/src/detmath.ts`: SunSoft FDLIBM 5.3 saf JS portu (`detSin`, `detCos`, `detTan`, `detAtan`, `detAtan2`, `detLog`, `detExp`). Sıfır heap ayırma, küçük açılar için `TypedArray`-sız hızlı yol, büyük açılar için tam Payne–Hanek `rem_pio2`.
  - `patches/planck@1.5.1.patch` (`pnpm patch`): `planck` içindeki 8 yerel trigonometri takma adını (`Rot`, `Matrix`, `Position`, `Sweep`) `setTrigImpl({ sin, cos, atan2 })` ile `detmath`'e yönlendirir. (Not: `planck@1.5.1` ve `stage-js@1.0.2` paketleri `engines.node >= 24.0` beyan ettiği için Node 22'de `WARN Unsupported engine` üretir; çalışma zamanını etkilemez.)
  - `packages/shared/src/genome.ts`: `decodeMorph(morph, trig, opts?)` zorunlu `TrigProvider` parametresi alır (`ADR-012`).
  - `eslint.config.mjs`: `sim-core`, `evo`, `ml` ve `shared/src` içinde native `Math.{sin,cos,tan,atan2,exp,log,pow}` çağrılarını yasaklar.
- **Doğrulama:**
  - `tests/cross-env/detmath-parity.spec.ts`: **1.000.000 girdi × 5 fonksiyon** — tüm SHA-256 özetleri Node ve Chrome arasında birebir eşleşti (**0 bit farkı**).
  - `tests/cross-env/worker-parity.spec.ts`: **5/5 genom bit-bire-bir aynı** (araç 3 dahil: 2210 adım, `516.6841471159231 m`).

## 7. Kapı 4 Performans Optimizasyonları, Profil ve Bellek (`ADR-015`, `ADR-016`)

Geometriyi değiştirmeden iki optimizasyon uygulandı (`packages/sim-core/src/car-sim.ts`):
1. **Parçalı `ChainShape` (`ADR-015`, `TRACK_CHUNK_SEGMENTS = 64`, pencere ±40 m):** Her araç dünyasında 2.132 köşelik tek zincir yerine aktif pencereyi kapsayan 1–3 parça tutulur; ek yerlerinde `setPrevVertex` / `setNextVertex` hayalet köşeleri korunur.
2. **Doğrudan zemin yüksekliği (`ADR-016`, `sampleGroundYAt`):** Monoton `x` pistinde aşağı `world.rayCast` yerine ikili aramalı `track.sampleGroundYAt(pos.x)` kullanılır (`< 1e-4 m` eşdeğerlik birim testiyle doğrulandı; Faz 3'te sarkıt/köprü/basamak açılırsa `world.rayCast`'e dönülecek).

Tek thread bileşen profili (100 araç, tohum 0, 60 adım ısınma, 180 adım penceresi, 100 canlı araç başına normalize):
| Metrik | Optimizasyon Öncesi (`detmath`) | Optimizasyon Öncesi (`native`) | Optimizasyon Sonrası (`detmath`) | Optimizasyon Sonrası (`native`) |
| --- | ---: | ---: | ---: | ---: |
| `create100Ms` | 1079.91 ms | 1143.10 ms | **44.28 ms** (24.4×) | 38.68 ms |
| `observe100PerCtrlMs` | 3.251 ms | 3.209 ms | **0.324 ms** (10.0×) | 0.373 ms |
| `win180WorldPer100Ms` | 18.488 ms | 18.151 ms | **14.379 ms** | 14.102 ms |
| `win180TotalPer100Ms` | 19.870 ms | 19.137 ms | **16.997 ms** | 17.072 ms |
| `raw600Avg1ThreadMs` | 13.886 ms | 13.468 ms | **11.986 ms** | 11.768 ms |

Paralel `pnpm lab bench --cars 100 --steps 600` (4 vCPU, Node `v22.23.5`; inceleme sonrası güncel `bench.ts`):
- **Varsayılan (`workers=3`, `warmupSteps=60`):** `warmupWallMs=1251.63`, `totalWallMs=4110.72`, `amortizedStepMs=6.851 ms`, **`workerMaxMeanStepMs=6.748 ms`** (en yavaş Worker gerçek ortalaması), `meanParallelStepMs=7.979 ms` (bariyer üst sınırı), `p95ParallelStepMs=21.346 ms`, `first60StepsMeanMs=20.479 ms`.
  - **Hayatta kalma seyrelmesi şeffaflığı:** `meanAliveCars=66.72`, `allAliveSteps=157`, **`allAliveWorkerMaxMeanMs=12.982 ms`** (`allAliveParallelMeanMs=16.110 ms`) — yani 100 aracın tamamı canlıyken 2.0 GHz 4 vCPU'da adım maliyeti ~`13.0 ms`'dir (Faz 2/3'te evrimle ömür uzadığında izlenmelidir).
  - **Gerçek Worker içi bellek (`node:v8` GC sonrası canlı fark):** **`heapKBPerCar = 104.89 KB`**.
- **Karşılaştırma (`workers=4`, `warmupSteps=60`):** `totalWallMs=3957.66`, `amortizedStepMs=6.596 ms`, **`workerMaxMeanStepMs=6.499 ms`** (gerçek duvar saati ve en yavaş Worker 3 Worker'dan hızlı; `meanParallelStepMs=8.674 ms` senkronize olmayan `unlimited` moddaki `max_w` şişmesini yansıtır), `allAliveWorkerMaxMeanMs=13.344 ms`, `heapKBPerCar=100.36 KB`.
- **Test kapsamı (`pnpm test:coverage`, `@vitest/coverage-v8`):** `sim-core` satır kapsamı **%93.32**, `evo` satır kapsamı **%93.70**, toplam **%93.41** (`docs/12-testing.md` §6 hedefi ≥ %80).
