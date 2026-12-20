---
name: survival-hazard-pdm
description: Builds the EvoDrive predictive-maintenance pipeline as a survival problem — censored window labels, leakage-safe splits, Kaplan–Meier and Cox baselines, a discrete-time hazard 1D-CNN in PyTorch, C-index/IBS/calibration metrics and a frozen model for the closed loop. Use for Faz 5 work, the hazard model, RUL estimates, failure prediction or the E3 ablation.
---

# Sansürlü veriyle kestirimci bakım

Spesifikasyon: `docs/06-wear-pdm.md`. Bu bir sınıflandırma problemi değil, **hayatta kalma analizi** problemidir.

## Etiketler

Pencerenin bitiş anı `t` için:
- Araç sonra arızalandıysa → `duration = t_fail − t`, `event = 1`.
- Araç başka nedenle elendi / süre doldu → `duration = t_end − t`, `event = 0` (sağdan sansürlü).
- Sansürlü örnekleri **atma**; atmak modeli kırılgan araçlara doğru yanlı yapar.
- Aynı araçtan birçok pencere gelir; bunlar bağımsız değildir.

## Bölme (sızıntı önleme)

Eğitim/doğrulama/test **koşu tohumuna göre** ayrılır (gerekirse tohum + nesil grubuna göre). Pencere bazında rastgele bölme yasak: aynı aracın ardışık pencereleri iki kümeye düşer ve metrikler şişer. Normalleştirme istatistikleri yalnız eğitim kümesinden.

## Ayrık zamanlı hazard kaybı

Kutular `[0,1),[1,2),[2,5),[5,10),[10,∞)`. Model her kutu için `h_k = σ(z_k)`.

```
olay j kutusunda:   L = −log h_j − Σ_{k<j} log(1 − h_k)
sansür j kutusunda: L = −Σ_{k<j} log(1 − h_k)
```

Sayısal kararlılık: `log h = logsigmoid(z)`, `log(1−h) = logsigmoid(−z)`. Birim testi: 3 örnekli elle hesaplanmış kayıp.

## Sıra (baseline'lar önce)

1. Kaplan–Meier (özelliksiz) — alt sınır.
2. Cox PH, el yapımı özellikler (`lifelines` veya `scikit-survival`).
3. 1D-CNN hazard.

CNN, Cox'u geçmiyorsa önce veri/etiket hattını şüphelen (sansür doğru mu, sızıntı var mı, pencere hasarı gerçekten taşıyor mu).

## Metrikler

- **C-index** (Harrell): risk skoru = `P5 = 1 − Π_{k: kutu ≤ 5 s}(1 − h_k)`. Büyük risk → erken arıza beklenir. `lifelines.utils.concordance_index(durations, -risk, events)` (işaret!) veya `sksurv.metrics.concordance_index_censored(events.astype(bool), durations, risk)`.
- **IBS** (entegre Brier), sansür ağırlıklı (IPCW) — `sksurv.metrics.integrated_brier_score`.
- **RUL MAE** yalnız `event = 1` örneklerinde.
- **Kalibrasyon:** P5 ondalıkları vs gözlenen 5 s içinde arıza oranı (sansürlü örnekler 5 s dolmadan bittiyse dışarıda bırakılır).

## Akıl sağlığı testleri

- Sentetik veri: hazard'ı bilinen üstel dağılımdan üret, sansür ekle; model eğrisi gerçeğe yaklaşmalı.
- Overfit-one-batch: 64 örnekte kayıp ~0'a iner.
- `vibration` kanalı karıştırılınca (permütasyon) C-index belirgin düşmeli; düşmüyorsa model hasar sinyalini kullanmıyor.

## Kapalı döngü

- Model evrim sırasında **dondurulur** (`hazard_vN.onnx`, sha256 manifest'te).
- NEAT'e yalnız `P5 ∈ [0,1]` verilir; ham hazard vektörü değil.
- E3'te `oracle = clamp(max_c D_c, 0, 1)`; `none = 0`. Üç kol aynı tohumlar, aynı bütçe.
