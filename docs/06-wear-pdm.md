# 06 — Aşınma ve kestirimci bakım (PdM)

Amaç: modelin **göremediği** bir sağlık durumunu **gürültülü** sensörlerden, **sansürlü** veriyle tahmin etmek ve bu tahminin kontrolcüye faydasını ölçmek.

## 1. Bileşenler ve gizli hasar

Her araçta üç bileşen ailesi vardır: aks (her teker için), süspansiyon (her teker için), güç ünitesi (motor/batarya, tek).

Her adımda bileşen gerilmesi `σ_c(t)` hesaplanır ve Miner kuralıyla hasar birikir:

```
σ_c(t) ≥ σ_e,c  ise   D_c ← D_c + k_c · (σ_c / σ_crit,c)^m_c · dt
```

| Bileşen | Gerilme `σ` | m | σ_e (dayanım sınırı) |
| --- | --- | --- | --- |
| Aks | (|joint tepki kuvveti| + |τ| / r) / (m_araç · g) | 4 | 0.8 |
| Süspansiyon | |süspansiyon bağıl hızı| / 2 m/s + sınır aşımı darbesi | 3 | 0.5 |
| Güç ünitesi | max(0, T − T_amb) / (T_crit − T_amb) · titreşim çarpanı | 2 | 0.6 |

**Üretim varyansı (gizlilik buradan gelir):** her aracın her bileşeni için `car` akışından:

- `k_c ~ LogNormal(log k̄_c, 0.35)`
- `σ_crit,c ~ LogNormal(log σ̄_crit,c, 0.15)`

Böylece aynı sürüşü yapan iki araç farklı zamanlarda arızalanır; hasar sinyallerden doğrudan hesaplanamaz.

**Kalibrasyon hedefi (Faz 5):** varsayılan konfigürasyonda araçların %25–40'ı başka bir nedenle elenmeden önce en az bir arıza yaşamalı. `k̄_c` değerleri buna göre ayarlanır.

## 2. Arıza sonuçları (D ≥ 1)

| Bileşen | Sonuç |
| --- | --- |
| Aks | `WheelJoint` yok edilir; teker kopar |
| Süspansiyon | Yay frekansı %10'a, sönüm 0'a düşer (çöker) |
| Güç ünitesi | Koruma modu: tork kalıcı olarak %20'ye sınırlanır |

Arıza olayı `failures.jsonl`'a yazılır. Araç ilerleyemezse `stuck` ile elenir; elenme sebebi `mechanical` olarak işaretlenir.

## 3. Gözlemlenen sensörler

Model ve kontrolcü `D`'yi görmez. 10 Hz'de örneklenen 9 kanal:

| Kanal | Tanım | Hasarla ilişkisi |
| --- | --- | --- |
| `speed` | Gövde hızı | — |
| `slope` | Altındaki pist açısı | — |
| `angVel` | Gövde açısal hızı | — |
| `impact` | Dikey ivme tepe değeri (son 0.1 s) | — |
| `suspComp` | Ortalama süspansiyon sıkışması | — |
| `torque` | Toplam teker torku | — |
| `temp` | Güç ünitesi sıcaklığı + N(0, 1.5 °C) | Güç ünitesi hasarını sürer |
| `windLoad` | Aero kuvvet büyüklüğü | — |
| `vibration` | Titreşim genliği: `base(v, zemin) · (1 + 2·D_susp² + 1.5·D_axle²) · (1 + N(0, 0.1))` | Hasarın dolaylı imzası |

Ek olarak birikimli özellikler (pencere dışı): yaş (s), toplam darbe, `T > T_crit` geçirilen süre, katedilen mesafe.

## 4. Veri seti

- **Pencere:** 10 Hz × 64 örnek = 6.4 s. Araç başına 1 s adımla (stride 10) kayan pencere; ilk pencere 6.4 s'de.
- **Etiket:** pencerenin bittiği an `t` için `(süre, olay)`:
  - Araç sonradan arızalandıysa: `süre = t_arıza − t`, `olay = 1`.
  - Araç başka nedenle elendiyse veya süre dolduysa: `süre = t_son − t`, `olay = 0` (sağdan sansürlü).
- **Bölme:** eğitim/doğrulama/test, **koşu tohumuna göre** ayrılır (aynı araçtan pencereler iki kümeye düşmesin).
- **Format:** `windows.npz` (`X: [n, 64, 9]`, `cum: [n, 4]`, `duration: [n]`, `event: [n]`, `component: [n]`, `run_seed: [n]`).

## 5. Model: ayrık zamanlı hazard

- **Zaman kutuları:** [0,1), [1,2), [2,5), [5,10), [10, ∞) s → 4 hazard çıktısı + kuyruk.
- **Mimari:** 1D-CNN — Conv1d(9→32, k=5, dilation 1) → Conv1d(32→32, k=5, d=2) → Conv1d(32→32, k=5, d=4), her biri ReLU + LayerNorm → global ortalama + maks havuzlama → birikimli özelliklerle birleştir → MLP(64) → 4 sigmoid hazard. Bileşen başına ayrı başlık (aks, süspansiyon, güç ünitesi) + "herhangi" başlığı.
- **Kayıp (ayrık zamanlı hayatta kalma NLL):**
  - Olay `j` kutusunda: `−log h_j − Σ_{k<j} log(1 − h_k)`
  - Sansür `j` kutusunda: `−Σ_{k<j} log(1 − h_k)`
- **Türetilen çıktılar:** `S(t) = Π (1 − h_k)`; `P5 = 1 − S(5 s)`; RUL = 30 s'ye kadar kısıtlı ortalama yaşam (restricted mean).
- **Eğitim:** PyTorch, Adam lr 1e-3, batch 512, en fazla 50 epoch, doğrulama kaybıyla erken durdurma. ONNX'e dışa aktarılır (`models/hazard_v{N}.onnx`).

## 6. Baseline'lar ve metrikler

| Model | Amaç |
| --- | --- |
| Kaplan–Meier (özelliksiz) | Alt sınır |
| Cox PH, el yapımı özellikler (pencere ortalaması, std, tepe) | Klasik baseline (`lifelines`) |
| 1D-CNN hazard | Asıl model |

Metrikler: Harrell C-index (risk = P5), entegre Brier skoru (IBS), sansürsüz örneklerde RUL MAE, kalibrasyon grafiği (tahmin edilen P5 ondalıkları vs gözlenen oran). **Faz 5 kapısı: test kümesinde C-index ≥ 0.7 ve Cox PH'den yüksek.**

## 7. Kapalı döngü ve dondurma

Durağan olmayan girdi sorununu çözmek için:

1. **Aşama A (veri):** 200 nesil NEAT evrimi, gözlemde PdM kanalı 0; tüm pencereler loglanır. Çeşitlilik için popülasyonun %20'si rastgele beyinlerle koşar.
2. **Eğitim:** Python'da hazard modeli eğitilir → `hazard_v1.onnx`.
3. **Aşama B (E3):** model **dondurulur**; evrim boyunca değişmez. Gözlem kanalı 18'e `P5` (herhangi başlığı) yazılır.
4. Opsiyonel yinelemeli varyant: her 50 nesilde yeniden eğit, aradaki 50 nesil boyunca dondur. Model sürümü loglara yazılır.

Tarayıcı demosu, eğitilmiş ONNX modeliyle gelir; tarayıcı içi eğitim kapsam dışıdır (ADR-005).

## 8. E3 kolları

| Kol | Gözlem kanalı 18 |
| --- | --- |
| `none` | 0 |
| `predicted` | Hazard modelinin P5'i |
| `oracle` | `max_c D_c` (gerçek hasar, [0, 1]'e kırpılmış) |

Hipotez: `predicted` kolu `none`'ı anlamlı biçimde geçer ve `oracle`'a yaklaşır. Ölçüt: 300. nesilde en iyi mesafe ve `mechanical` elenme oranı, 10 tohum.

## 9. İnceleyici görünümü

Lider araç için: üç bileşenin P5 çubukları, tahmini RUL, son 6.4 s'lik 9 kanallı sensör şeridi. Geliştirici modunda (URL parametresi `?debug=1`) gerçek `D` değerleri yan yana gösterilir.
