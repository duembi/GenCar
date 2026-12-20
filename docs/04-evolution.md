# 04 — Evrim

## 1. Nesil döngüsü

```
1. Popülasyonu (N birey) Worker'lara dağıt.            [runner]
2. Her araç kendi dünyasında elenene / bitirene / süre dolana kadar koşar.
3. Sonuçlar carIndex sırasına göre toplanır.           [determinizm]
4. Fitness hesaplanır (§4).
5. (Faz 5+) Arıza kayıtları hazard eğitim kuyruğuna gider.
6. Seçilim + üreme ile N yeni birey üretilir (§2 veya §3).
7. (Faz 6+) Surrogate ön eleme: 4N aday → N birey (docs/07).
8. Loglar yazılır (docs/11), HUD güncellenir.
9. Çağ geçiş koşulu kontrol edilir (yalnız demo modunda).
```

Varsayılan `N = 100`. Faz 1 ölçümüne göre 200'e çıkarılabilir.

## 2. Baseline GA (Faz 2) — yalnız morfoloji

BoxCar2D ve Genetic Cars 2'den alınan sade kurulum. Beyin yoktur (`AutoController`). Aynı zamanda E1'in baseline'ıdır.

| Parametre | Varsayılan |
| --- | --- |
| Seçilim | Turnuva, boyut 2 |
| Crossover | İki noktalı, olasılık 0.9 |
| Mutasyon | `p_m = 0.05`, `σ_m = 0.15`, %20 yeniden çekme (`docs/03-genome.md` §5) |
| Elitizm | En iyi 1 birey değişmeden kopyalanır (elit klon) |
| Kullanıcı oyu (yalnız demo) | "Koru" → bireyin bu nesil turnuvaları kazanır; "Ele" → havuzdan çıkar |

## 3. NEAT (Faz 3+) — beden + beyin

Stanley ve Miikkulainen (2002) NEAT, morfoloji genomuyla birlikte.

### 3.1 Ağ

- Girdi: 20 (gözlem vektörü, `docs/02-sim-core.md` §6). Çıktı: 5 (eylem slotları).
- Başlangıç: girdi→çıktı tam bağlı, ağırlıklar `N(0, 1)`; gizli düğüm yok.
- Aktivasyon: gizli düğümler `tanh`, çıktılar `tanh`.
- İleri geçiş: topolojik sıralı, döngüsüz (feed-forward NEAT). Sıralama genom değişince bir kez hesaplanır ve önbelleğe alınır.
- Ağırlıklar `Float32Array` içinde düz tutulur; adım başına bellek ayırma yok.

### 3.2 Mutasyon olasılıkları

| Operatör | Olasılık |
| --- | --- |
| Ağırlık mutasyonu (birey başına) | 0.8 |
| — her ağırlık için pertürbasyon `N(0, 0.5)` | 0.9 |
| — her ağırlık için yeniden çekme `N(0, 1)` | 0.1 |
| Bağlantı ekle | 0.05 |
| Düğüm ekle (bağlantıyı böl) | 0.03 |
| Bağlantıyı aç/kapa | 0.01 |
| Morfoloji mutasyonu | `docs/03-genome.md` §5 |

İnovasyon numaraları nesil boyunca global bir tabloda tutulur; aynı nesilde aynı yapısal mutasyon aynı numarayı alır.

### 3.3 Crossover

- Beyin: inovasyon numarasına göre hizalı; eşleşen genler rastgele ebeveynden, ayrık/fazla genler daha iyi ebeveynden. Kapalı gen, ebeveynlerden birinde kapalıysa 0.75 olasılıkla kapalı kalır.
- Morfoloji: uniform crossover, daha iyi ebeveynden gelme olasılığı 0.6.
- Crossover olasılığı 0.75; kalan bireyler yalnız mutasyonla üretilir.

## 4. Fitness

Leksikografik iki aşamalı karşılaştırma (ağırlıklı toplam yok):

1. **Mesafe** `D` (ulaşılan en büyük x, metre). Bitiren araçlarda `D = pist uzunluğu + (90 − süre_s)` (hız bonusu).
2. İki bireyin mesafe farkı `max(D_a, D_b)`'nin %2'sinden azsa **enerji verimliliği** `η = D / max(E_used_kJ, 1)` belirler (Faz 4+). Faz 4 öncesinde süre (kısa olan iyi).

Seçilim ve tür içi sıralama bu karşılaştırıcıyla yapılır. Fitness paylaşımı (§5.2) için skaler gerekirse rank kullanılır.

Opsiyonel çok amaçlı mod (konfigürasyonla): NSGA-II, amaçlar `D` ve `η`.

## 5. Türleşme ve çeşitlilik

### 5.1 Uyumluluk mesafesi

```
δ = c1·E/N + c2·D/N + c3·W̄ + c4·d_morph + c5·[ptPreset farklı]
```

| Sabit | Varsayılan |
| --- | --- |
| c1, c2 | 1.0 |
| c3 | 0.4 |
| c4 | 2.0 |
| c5 | 1.0 |
| Başlangıç eşiği δ_t | 3.0 |
| Hedef tür sayısı | 8 – 12 (eşik her nesil ±0.3 ayarlanır) |

### 5.2 Tür içi seçilim

- Açık fitness paylaşımı: türün yavru kotası, tür üyelerinin ortalama rank'ı ile orantılı.
- Her türün en iyi %20'si ebeveyn olabilir.
- Üyesi ≥ 5 olan türün en iyisi değişmeden kopyalanır.
- 15 nesil iyileşmeyen tür, en iyi 2 tür hariç, yok edilir (durgunluk).

### 5.3 Morfolojik yenilik koruması

Cheney ve ark. (2018) fikri: morfolojisi yeni değişen bireyin beyni henüz uyum sağlamamıştır.

- `morphAge < 3` olan bireyler, seçilimde yalnız `morphAge < 3` olan bireylerle karşılaştırılır (yaş grubu içinde turnuva).
- Bu grubun yavru kotası popülasyonun en fazla %25'i, en az %10'udur.
- E2 deneyinde açık/kapalı karşılaştırılır.

## 6. Ada modeli (opsiyonel, R4 sonrası deney)

- Her Sim Worker bir ada; adalar bağımsız evrilir.
- Her 10 nesilde halka topolojisinde en iyi 2 birey komşu adaya göç eder (oradaki en kötü 2'nin yerine).
- Türleşmeye alternatif bir çeşitlilik mekanizması olarak `docs/10-experiments.md` E2b'de karşılaştırılır.

## 7. MAP-Elites (R4)

- Arşiv: 2D ızgara, 20 × 20 hücre.
- Davranış tanımlayıcıları (varsayılan): ortalama hız [0, 25] m/s × enerji verimliliği [0, η_max]. Alternatif: aktif teker sayısı (1–4) × toplam kütle [20, 2000] kg (log ölçek).
- Her iterasyon: arşivden rastgele elit seç → mutasyon (+ olasılık 0.3 ile arşivden ikinci birey ile crossover) → değerlendir → hücresi boşsa veya daha iyiyse yerleş.
- Toplu değerlendirme: her iterasyonda 100 aday (Worker havuzu boş durmasın).
- Metrikler: QD-score (dolu hücrelerin fitness toplamı), kapsama (dolu hücre oranı), en iyi fitness.

## 8. Rastgele arama baseline'ı

Her nesil N tamamen rastgele genom üretilir; şimdiye kadarki en iyi tutulur. E1'in alt sınırıdır.
