# 08 — Görselleştirme ve kullanıcı deneyimi

## 1. İlke

Ekranın ~%95'i simülasyondur. Sayfa açılınca ayar sormadan tam ekran başlar. Meraklı kullanıcı için tek tıkla açılan inceleyici vardır. Hiçbir sayısal ayar arayüzde gösterilmez (deney ayarları `apps/lab` konfigürasyonundadır).

## 2. Görsel dil

- **Arka plan:** derin grafit-lacivert gökyüzü gradyanı, uzakta yumuşak arazi silüeti (paralaks, 2 katman).
- **Pist:** yüksek kontrastlı açık çizgi; eğime göre hafif ton değişimi; alt tarafı koyu dolgu. Mesafe işaretleri: 50, 100, 250, 500, 1000 m … (etiketli dikey çizgiler).
- **Güç ünitesi renk kodları:** benzin kehribar, dizel titanyum gri, LPG zümrüt, EV camgöbeği, hibrit camgöbeği–kehribar ikili. Mor-neon kullanılmaz.
- **Hasar/aero vurguları:** drag sıcak kırmızı, downforce soğuk camgöbeği (yalnız lider araçta).
- Renkler `apps/web/src/theme.ts` içinde token olarak tanımlanır.

## 3. Sahne katmanları (PixiJS v8)

| Katman | İçerik | Not |
| --- | --- | --- |
| `background` | gökyüzü, paralaks silüetler | Statik dokular |
| `track` | pist çizgisi, işaretler, bitiş bayrağı | Pist bir kez `Graphics` olarak üretilir, parçalara bölünüp görünür olanlar çizilir |
| `ghosts` | lider dışı araçlar, opaklık 0.25 | Tek renk, basit geometri |
| `leader` | lider araç tam detay | Çağ görselleri |
| `fx` | rüzgâr akış çizgileri, panel kuvvet vurguları, kıvılcım, itici izleri | Yalnız lider çevresinde |
| `hud` | DOM (React), canvas dışında | |

Elenen araç 0.6 s içinde solarak kaybolur. Görünüm kırpma (viewport culling) zorunludur; ekran dışı araç çizilmez.

## 4. Çağlara göre araç görseli

| Çağ | Şasi | Teker | Ek |
| --- | --- | --- | --- |
| I · İlkel Geometrik | Üçgenlerin keskin poligon silüeti, iç kenar çizgileri görünür | Düz disk + jant çizgisi | — |
| II · Modern Otomotiv | Kabuk dış konturu Catmull–Rom spline ile yumuşatılmış kaporta, kokpit camı (en yüksek köşe çevresinde) | Lastik + jant detayı, çokgen tekerlerde diş | Fren/rejen ışığı (arka köşede, frende kırmızı, rejende camgöbeği) |
| III · Uzay | Katmanlı metalik çizgiler, ince ışık hatları | Işıklı jant halkası | İtici plazma izi (parçacık), düşük yerçekiminde toz bulutu |

Görsel yumuşatma yalnız görseldir; fizik şekli değişmez.

## 5. Kamera

`camera-systems` yaklaşımı:

```
target = leader.pos + lookAhead,   lookAhead = clamp(leader.vel.x · 0.6, 0, 12) m (x yönünde)
cam.pos += (target − cam.pos) · (1 − exp(−rate · dt)),   rate = 4 /s
zoom    = lerp(zoomMax, zoomMin, clamp(|v| / 25, 0, 1)),  aynı üstel yumuşatma, rate = 2 /s
```

Lider değiştiğinde kamera atlamaz, aynı yumuşatmayla geçer. Dikey eksende ölü bölge ±1.5 m (küçük zıplamalarda sarsılmaz).

## 6. HUD

- **Üst şerit (sol üst):** Nesil · Çağ · Canlı araç / N · Lider mesafe (m) · Lider güç ünitesi (renkli nokta) · Rüzgâr (ok + m/s).
- **Mini grafik (sağ üst, 160×60 px):** nesil başına en iyi, ilk 10 ortalaması, popülasyon ortalaması (Genetic Cars 2 fikri). Tıklanınca büyür.
- **Alt köşe ikonları:** Durdur/Devam · Hız (1x → 5x → 20x → "çizme") · İnceleyici · Zaman Makinesi.
- **Klavye:** Boşluk durdur/devam, `1/2/3/4` hız, `I` inceleyici, `T` zaman makinesi, `F` tam ekran.

"Çizme" modunda sahne dondurulur, yalnız HUD ve mini grafik güncellenir; Worker'lar sınırsız hızda koşar.

## 7. İnceleyici (sağdan açılan panel, 360 px)

Sekmeler:

1. **Beyin:** lider aracın NEAT ağı; düğümler katmanlı yerleşim, kenar kalınlığı |ağırlık|, renk işaret; düğümler aktivasyona göre canlı parlar. (Faz 3+)
2. **Sensörler:** son 6.4 s'lik 9 kanallı zaman serisi şeridi. (Faz 5+)
3. **Sağlık:** aks / süspansiyon / güç ünitesi P5 çubukları + tahmini RUL; `?debug=1` ile gerçek D. (Faz 5+)
4. **Evrim:** tür sayısı ve tür büyüklükleri (yığılmış alan grafiği), Spearman ρ (Faz 6+), MAP-Elites ısı haritası (R4; hücreye tıklayınca o araç piste çıkar).
5. **Araç kartı:** genom özeti, güç ünitesi, kütle, teker sayısı; "Koru" / "Ele" oy düğmeleri (yalnız demo).

## 8. Zaman Makinesi

- Her 10 nesilde bir ve her çağ geçişinde en iyi birey "Hall of Fame"e eklenir (genom + tohum + nesil).
- Zaman Makinesi açılınca: seçilen kayıtlar (varsayılan: Nesil 1, 20, 50, 100, son) aynı pistte, aynı tohumla yan yana yarışır. Determinizm sayesinde her kayıt bire bir aynı koşuyu yeniden üretir.
- "NEAT vs PPO" modu (R1 sonrası): NEAT şampiyonu ve PPO politikası aynı gövdeyle yarışır.

## 9. Kalıcılık

- IndexedDB: `runs` (koşu metası), `hallOfFame`, `population` (son nesil, otomatik kayıt her 10 nesilde).
- Sayfa yeniden açılınca kaldığı yerden devam eder; "Sıfırla" yalnız inceleyicinin araç kartı sekmesinin altındadır.
- JSON dışa/içe aktarma (popülasyon ve Hall of Fame).

## 10. Performans ve erişilebilirlik

- Hedef: 100 araç, 1x, 60 FPS (Faz 7 ölçümü). Ölçüm `apps/web` içindeki FPS sayacıyla (`?debug=1`).
- `prefers-reduced-motion` açıksa paralaks ve parçacıklar kapanır.
- Tüm ikonların `aria-label`'ı ve klavye karşılığı vardır.
