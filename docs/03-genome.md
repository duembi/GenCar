# 03 — Genom

## 1. Genel yapı

Bir birey iki parçadan oluşur:

```
Individual = { morph: MorphGenome, brain: BrainGenome | null, meta: GenomeMeta }
```

- **`MorphGenome`**: sabit uzunluklu, **[0, 1] aralığında normalleştirilmiş** bir `Float32Array` + aynı uzunlukta bir gen tanım tablosu. Her gen, tablodaki aralığa eşlenerek fiziksel değere dönüşür. Böylece crossover ve mutasyon tek tip çalışır.
- **`BrainGenome`**: NEAT genomu (düğümler + inovasyon numaralı bağlantılar). Faz 2'de `null` (auto kontrol).
- **`GenomeMeta`**: `id`, `parentIds`, `birthGeneration`, `morphAge` (yenilik koruması), `speciesId`, `schemaVersion`.

Şema baştan **tüm gen ailelerini** içerir (uyuyan genler). Bir çağ ya da faz henüz açılmadıysa o genler evrilir ama **ifade edilmez** (fiziksel araca yansımaz). Böylece crossover hizası ve eski kayıtlar bozulmaz.

## 2. Morfoloji gen tablosu

Kodlama: `g ∈ [0,1]`. Sürekli genler `lo + g·(hi - lo)`. Ayrık genler `floor(g · n)` (n = seçenek sayısı, üst sınır n-1'e kırpılır). Bayrak genleri `g > 0.5`.

### 2.1 Şasi (polar gövde — BoxCar2D kodlaması)

| Gen | Adet | Aralık | Not |
| --- | --- | --- | --- |
| `vAngleJitter[i]` | 8 | açı `α_i = 2π (i + 0.9·(g - 0.5)) / 8` | Sıra korunur, üçgenler örtüşmez |
| `vRadius[i]` | 8 | 0.2 – 3.0 m | |
| `chassisDensity` | 1 | 30 – 300 kg/m² | |

### 2.2 Tekerler (4 slot)

| Gen | Aralık | Not |
| --- | --- | --- |
| `wActive` | bayrak | En az bir teker aktif olmalı (onarım: slot 0 açılır) |
| `wVertex` | 0 – 7 | Tekerin takıldığı şasi köşesi; aynı köşeye birden çok teker olabilir |
| `wRadius` | 0.2 – 1.5 m | |
| `wAxleAngle` | 0 – 2π | Süspansiyon ekseni |
| `wDensity` | 40 – 150 kg/m² | |
| `wSides` | {0, 5, 6, 7, 8} | 0 = daire. Çokgen tekerler Çağ II'de açılır |
| `wStiffnessMul` | 0.5 – 2.0 | Yay frekansı çarpanı |
| `wDampingMul` | 0.3 – 1.4 | Sönüm çarpanı |
| `wFriction` | 0.6 – 1.2 | |

### 2.3 Sembolik primitifler (4 slot, Faz 3)

| Gen | Aralık |
| --- | --- |
| `pActive` | bayrak |
| `pType` | {kama, kanatçık, kapsül, altıgen, hilal, yay} |
| `pVertex` | 0 – 7 |
| `pAngle` | 0 – 2π (köşeye göre yönelim) |
| `pScale` | 0.2 – 1.5 m |
| `pDensity` | 30 – 300 kg/m² |

Hilal ve yay içbükeydir; 2–3 konveks parçadan oluşan sabit şablonlarla kurulur. Tüm parçalar Box2D'nin 8 köşe sınırına uyar.

### 2.4 Aero kanatçık (1 slot, Faz 4)

`aActive` bayrak, `aVertex` 0–7, `aAngle` -0.6 – +0.6 rad (hücum açısı), `aChord` 0.2 – 1.2 m.

### 2.5 Güç ünitesi (Faz 4)

| Gen | Aralık | Not |
| --- | --- | --- |
| `ptPreset` | {benzin, dizel, LPG, EV, hibrit} | Mutasyon olasılığı düşük (0.02); değişim büyük bir sıçramadır |
| `ptTankScale` | 0.6 – 1.4 | Enerji kapasitesi ve depo/batarya kütlesini birlikte ölçekler |
| `ptGearRatio` | 0.6 – 1.6 | Tork ↔ hız takası |

### 2.6 İticiler (2 slot, Çağ III)

`tActive` bayrak, `tVertex` 0–7, `tAngle` 0–2π, `tMaxThrust` 200 – 2000 N.

## 3. Geçerlilik ve onarım

Doğumda kontrol edilir; geçersiz genom atılmaz, onarılır (`repair()`):

1. Hiç aktif teker yoksa slot 0 aktif yapılır.
2. Toplam kütle / en hafif parça kütlesi > 10 ise en ağır parçanın yoğunluk geni aşağı çekilir.
3. Şasi alanı < 0.5 m² ise yarıçap genleri orantılı büyütülür.
4. Tüm değerler [0, 1]'e kırpılır.

Onarım deterministiktir ve test edilir (aynı girdi → aynı çıktı; onarılmış genom tekrar onarılınca değişmez).

## 4. Çağ ve faz kilitleri

| Gen ailesi | İfade edildiği an |
| --- | --- |
| Şasi, tekerler (daire) | Faz 1 |
| Sembolik primitifler | Faz 3, Çağ I |
| Çokgen tekerler | Çağ II |
| Aero kanatçık | Faz 4, Çağ II |
| Güç ünitesi: benzin, dizel, LPG | Faz 4, Çağ I |
| Güç ünitesi: EV, hibrit | Faz 4, Çağ II |
| İticiler, Ay/Mars yerçekimi | Çağ III |

Çağ geçişi (tarayıcı demosu):

- **Çağ II:** vitrin pistinde en iyi mesafe ≥ 1000 m üç nesil üst üste **veya** nesil ≥ 150.
- **Çağ III:** en iyi mesafe ≥ 2500 m üç nesil üst üste **veya** nesil ≥ 400.

Deney koşularında (`apps/lab`) çağ konfigürasyonla sabitlenir; otomatik geçiş kapalıdır. Böylece deneyler karşılaştırılabilir kalır. Kilitli güç ünitesi ön ayarına düşen bir birey, açık en yakın ön ayara eşlenir (benzin).

## 5. Operatörler

- **Rastgele üretim:** her gen `U(0, 1)`; ardından `repair()`.
- **Crossover:** iki noktalı (baseline, BoxCar2D) veya uniform; gen aileleri bloklar halinde değil, düz vektör üzerinde.
- **Mutasyon (morfoloji):** gen başına olasılık `p_m`; seçilen gen için:
  - olasılık 0.8: `g ← clamp(g + N(0, σ_m))`
  - olasılık 0.2: `g ← U(0, 1)` (BoxCar2D tarzı yeniden çekme)
  - Varsayılan `p_m = 0.05`, `σ_m = 0.15`. Ayrık genlerde (ör. `ptPreset`) ayrı olasılık kullanılır.
- **Beyin operatörleri:** `docs/04-evolution.md` §3.

## 6. Morfoloji mesafesi

Türleşme ve MAP-Elites için:

```
d_morph(a, b) = Σ_j w_j · |ĝ_a,j − ĝ_b,j| · mask_j  /  Σ_j w_j · mask_j
```

- `ĝ`: ifade edilen genler (kilitli genler `mask = 0`).
- Bayrak genleri farklıysa o slotun tüm genleri farklı sayılır (mesafe 1).
- Ağırlıklar: şasi 1.0, teker 1.5, primitif 1.0, güç ünitesi ön ayarı 3.0, diğer 0.5.

## 7. Morfoloji yaşı

`morphAge`, bireyin morfolojisi ebeveyninden önemli ölçüde farklıysa (`d_morph > 0.15`) 0'a sıfırlanır, değilse ebeveynin yaşı + 1 olur. Yenilik koruması bu sayıyı kullanır (`docs/04-evolution.md` §5).
