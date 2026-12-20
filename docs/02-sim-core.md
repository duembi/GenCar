# 02 — `sim-core`: simülasyon çekirdeği

`sim-core` saf bir TypeScript kütüphanesidir: DOM, saat ve `Math.random` kullanmaz. Tarayıcıda Worker içinde, Node'da `worker_threads` içinde aynı kodla çalışır.

## 1. Rastgelelik ve determinizm

- **PRNG:** `xoshiro128**` (32 bit, hızlı, iyi istatistik). Tohum genişletme için `splitmix32`.
- **Akışlar (streams):** Her rastgelelik kaynağı kendi akışından beslenir; böylece birini değiştirmek diğerlerini kaydırmaz.

| Akış adı | Türetme | Kullanım |
| --- | --- | --- |
| `track` | `hash(runSeed, "track", trackId)` | Pist geometrisi |
| `wind` | `hash(runSeed, "wind", trackId)` | Rüzgâr alanı |
| `init` | `hash(runSeed, "init")` | İlk popülasyon |
| `evo` | `hash(runSeed, "evo", generation)` | Seçilim, crossover, mutasyon |
| `car` | `hash(runSeed, "car", generation, carIndex)` | Üretim varyansı, sensör gürültüsü |

- **Kritik:** Araç başına akış `(generation, carIndex)` ile türetilir, Worker kimliğiyle değil. Böylece araçların Worker'lara nasıl dağıtıldığı sonucu değiştirmez.
- Yasak kalıplar: kayan noktalı anahtarlı `Map` sırasına güvenmek, `Array.sort` ile kararsız karşılaştırıcı, Worker'dan dönen sonuçları varış sırasına göre işlemek (her zaman `carIndex`'e göre sırala).
- Determinizm testi: aynı tohumla iki koşu → nesil 10'daki tüm araçların mesafe dizisinin hash'i aynı. Worker sayısı 1 ve 4 iken de aynı.

## 2. Fizik dünyası parametreleri

| Parametre | Varsayılan | Not |
| --- | --- | --- |
| `dt` | 1/60 s | Sabit |
| `velocityIterations` | 8 | |
| `positionIterations` | 3 | |
| `gravity` | (0, -9.81) m/s² | Çağ III: Ay -1.62, Mars -3.71 |
| `allowSleep` | false | Basitlik ve determinizm |
| Pist sürtünmesi | 0.9 | Çağlara göre değişmez |
| Pist esnekliği (restitution) | 0 | |
| Maksimum araç hızı (bekçi) | 80 m/s | Aşılırsa `physics_error` |

## 3. Pist üretimi

Pist, x ekseninde ilerleyen bir `ChainShape` poliçizgisidir.

- **Başlangıç platformu:** 0–15 m düz. Araçlar x = 5 m, y = zemin + 2 m'de doğar.
- **Segmentler:** Her segment uzunluğu `L = 1.5 m`. Segment açısı bir sınırlı rastgele yürüyüşle üretilir:
  - `θ_k = clamp(0.7·θ_{k-1} + N(0, σ(d)), -θ_max(d), +θ_max(d))`
- **Zorluk eğrisi** (rednuht/Genetic Cars 2 fikri: mesafe arttıkça zorlaşan arazi):
  - `d(x) = min(1, (x - 15) / 1500)`
  - `σ(d) = 0.05 + 0.25·d` rad
  - `θ_max(d) = 0.15 + 0.85·d` rad
- **Özel parçalar** (Faz 3'ten itibaren, olasılık `0.02·d` / segment): basamak (0.3–0.8 m dikey sıçrama, 3 segment), çukur (5–10 m, derinlik 1–3 m), rampa.
- **Toplam uzunluk:** 3000 m. Sonda bitiş bayrağı; bitiren araç durur.
- **Pist kimlikleri:** `trackId = 0` vitrin pisti (sabit tohum). `trackId = 1..3` gizli genelleme pistleri (E5). Değişken zemin modu: her nesil yeni `trackId`.
- Pist, her araç dünyasına kopyalanır (aynı köşe dizisi, yeni `ChainShape`). Köşe dizisi bir kez üretilip paylaşılır.

## 4. Aracın kurulumu (genom → fizik)

Genom tanımı `docs/03-genome.md` dosyasındadır. Kurulum kuralları:

- **Şasi:** Tek `dynamic` gövde. 8 polar vektör `v_i = (r_i cos α_i, r_i sin α_i)`; açılar sıralanır. Her ardışık çift (`v_i`, `v_{i+1}`, merkez) bir üçgen `PolygonShape` fixture'ıdır. Yoğunluk: `chassisDensity` geni.
- **Sembolik primitifler** (Faz 3+): bir köşeye bağlanan ek konveks fixture'lar (`docs/03-genome.md` §4).
- **Tekerler:** Her aktif teker ayrı `dynamic` gövdedir. Şekil: daire (varsayılan) veya 5–8 kenarlı düzgün çokgen (`wheelSides` geni; 0 = daire).
- **Bağlantı:** `WheelJoint`, çapa (anchor) teker gövdesinin merkezi = şasideki köşe noktası. Süspansiyon ekseni yerel `(cos β, sin β)` (β = aks açısı geni).
  - Yay frekansı `f = 4.0 · stiffnessMul` Hz (stiffnessMul ∈ [0.5, 2]), sönüm oranı `ζ = 0.7 · dampingMul` (dampingMul ∈ [0.3, 1.4]).
- **Kendiyle çarpışma yok:** Aynı aracın tüm fixture'ları `groupIndex = -1`. (Dünyada başka araç olmadığı için araçlar arası filtreye gerek yok.)
- **Motor:** `enableMotor = true`. Kontrol moduna göre:
  - `auto` (Faz 1–2): `maxMotorTorque = m_total · g · sin(θ_climb) / r` (BoxCar2D formülü), `θ_climb = 0.6 rad`; `motorSpeed = -ω_target`, `ω_target = 20 rad/s`. Tüm tekerler sürer.
  - `brain` (Faz 3+): her teker için tork = `throttle · τ_max` (`τ_max` yukarıdaki formül veya Faz 4+ güç ünitesi eğrisi), fren eylemi negatif throttle olarak uygulanır.

## 5. Kontrol arayüzü

Bir aracı kim sürerse sürsün aynı arayüzü kullanır:

```ts
interface Controller {
  // obs: normalleştirilmiş gözlem vektörü; act: [-1, 1] aralığında eylem vektörü
  act(obs: Float32Array, out: Float32Array): void;
}
```

Uygulamalar: `AutoController` (sabit tam gaz), `NeatController`, `OnnxPolicyController` (R1/R3/R6), `GnnController` (R3). Kontrol frekansı 20 Hz (her 3 fizik adımında bir); arada son eylem tutulur.

### Eylem vektörü (5 slot, maskeli)

| İndeks | Anlam | Açılma |
| --- | --- | --- |
| 0 | Gaz/fren (-1 fren, +1 tam gaz) | Faz 3 |
| 1 | Ön-arka tork dağılımı | Faz 3 |
| 2 | Havada gövde denge torku | Faz 3 |
| 3 | Hibrit EMS oranı | Faz 4 (hibrit) |
| 4 | İtici ateşleme | Çağ III |

Kapalı slotların çıktısı yok sayılır.

## 6. Gözlem vektörü

Tüm değerler yaklaşık [-1, 1] aralığına normalleştirilir; normalleştirme sabitleri konfigürasyondadır.

| Kanal | Boyut | Normalleştirme |
| --- | --- | --- |
| Gövde hızı (x, y) | 2 | / 30 m/s |
| Gövde açısı (sin, cos) | 2 | — |
| Açısal hız | 1 | / 10 rad/s |
| Teker teması (4 slot, maskeli) | 4 | 0/1 |
| Zemine yükseklik (aşağı ışın) | 1 | / 5 m, kırpılır |
| İleri eğim profili: 2, 4, 6, 8, 10 m önde pist açısı | 5 | / (π/2) |
| Kalan enerji oranı (Faz 4+) | 1 | [0, 1] |
| Bağıl rüzgâr (x, y) (Faz 4+) | 2 | / 20 m/s |
| 5 s içinde arıza olasılığı (Faz 5+, deneye göre) | 1 | [0, 1] |
| Bias | 1 | 1 |
| **Toplam** | **20** | |

Faz başında açılmamış kanallar 0 verilir ama vektör boyutu sabit kalır (NEAT giriş sayısı değişmesin diye).

## 7. Elenme kuralları

Bir araç aşağıdakilerden biri olunca elenir; sebep kaydedilir (`docs/11-data-formats.md`, `EliminationCause`).

| Sebep | Kural | Varsayılan |
| --- | --- | --- |
| `flipped` | Gövde üst vektörü · dünya yukarı < -0.5, kesintisiz | 2 s |
| `stuck` | Son penceredeki maksimum ilerleme < eşik | 4 s içinde < 0.3 m |
| `energy` (Faz 4+) | Enerji = 0 ve hız < 0.1 m/s | 1 s |
| `mechanical` (Faz 5+) | Kritik arıza olayı (aks kırılması, motor koruma) ve ardından `stuck` | — |
| `fell` | y < -50 m | — |
| `timeout` | Nesil süre sınırı | 90 s |
| `finished` | Pist sonuna ulaştı (elenme değil, bitiş) | — |
| `physics_error` | NaN veya hız bekçisi | — |

Elenen aracın dünyası hemen serbest bırakılır (bellek ve CPU).

## 8. Snapshot

Her karede yalnız görünür veya istenen araçlar için: gövde konumu (x, y), açı, teker konumları ve açıları, durum bayrakları. Düzen `docs/11-data-formats.md` §3'tedir.

## 9. Performans bütçesi

- Referans: 4 çekirdekli dizüstü, Chrome. 100 araç, 1x hız.
- Hedef: tüm Worker'larda bir fizik adımının duvar saati toplamı (paralel) < 8 ms.
- Sıcak yolda bellek ayırma yok. Gözlem ve eylem tamponları araç başına bir kez ayrılır.
- Ölçüm aracı: `apps/lab bench` komutu (Faz 1).

## 10. Genel API taslağı

```ts
createTrack(cfg: TrackConfig, rng: Rng): Track
createCarSim(track: Track, genome: Genome, cfg: SimConfig, carRng: Rng): CarSim

interface CarSim {
  step(): void                         // bir fizik adımı (dt)
  observe(out: Float32Array): void
  applyAction(act: Float32Array): void
  readonly status: CarStatus           // alive | eliminated(cause) | finished
  readonly stats: CarStats             // mesafe, süre, enerji, hasar özetleri
  writeSnapshot(buf: Float32Array, offset: number): number
  dispose(): void
}
```
