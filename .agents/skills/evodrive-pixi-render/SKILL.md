---
name: evodrive-pixi-render
description: Project rules for the EvoDrive PixiJS v8 view — consuming Worker snapshot buffers, keeping React out of the render loop, pooling and culling 100+ cars, leader-only effects, era visuals, smooth camera and FPS measurement. Use for apps/web rendering, camera, HUD or inspector work; use the official pixijs skill for PixiJS API details.
---

# EvoDrive görselleştirme kuralları

Spesifikasyon: `docs/08-viz-ux.md`, snapshot düzeni `docs/11-data-formats.md` §3. PixiJS API ayrıntıları için resmi `pixijs` skill'ini yükle; bu skill yalnız projeye özgü kararları içerir.

## Mimari

- PixiJS uygulaması React'ten bağımsız bir sınıfta (`SceneController`) yaşar. React yalnız HUD/inceleyici çizer ve `SceneController`'dan düşük frekanslı (≤ 10 Hz) istatistik okur. Simülasyon verisi React state'ine girmez.
- Ticker başına: son gelen snapshot'ı oku → görünür araçların görsellerini güncelle → kamera → efektler. Snapshot gelmediyse son durumu tekrar çiz (Worker ile senkron bekleme yok).
- Snapshot ve render hızı ayrıdır: 20x modunda her karede tek snapshot (en yenisi) çizilir.

## Araç görselleri

- Geometri nesil başında `genomes` mesajıyla gelir; her araç için bir kez `Graphics`/`GraphicsContext` oluşturulur ve havuzda tutulur. Her karede yeniden çizme yok; yalnız `position`/`rotation` güncellenir.
- Ghost'lar tek renk, alpha 0.25, basit geometri. Lider tam detay + efektler.
- Lider değiştiğinde detay seviyesi değişen iki araç için görsel yeniden kurulur (sadece onlar).
- Elenen araç: 0.6 s alpha düşüşü, sonra havuza iade.
- Görünüm kırpma: kamera dikdörtgeni + 5 m pay dışındaki araçlar `visible = false`.

## Pist

- Pist köşe dizisi bir kez gelir; 100 m'lik parçalara bölünmüş `Graphics` nesneleri; yalnız görünür parçalar `visible`.
- Mesafe işaretleri ve etiketleri aynı parçalara bağlı.

## Kamera

`docs/08-viz-ux.md` §5 formülleri; `rate · dt` için ticker'ın `deltaMS / 1000` değeri kullanılır (render dt; fizik dt değil). Dikey ölü bölge ±1.5 m. Metre → piksel ölçeği tek bir sabitte.

## Efektler (yalnız lider)

- Rüzgâr akış çizgileri: sabit sayıda (≤ 200) parçacık havuzu, rüzgâr alanını örnekleyerek hareket eder.
- Panel kuvvet vurgusu: `leaderDetail` mesajındaki panel kuvvetleri; drag kırmızı, downforce camgöbeği, uzunluk ∝ log(1 + |F|).
- İtici izi: parçacık havuzu; `prefers-reduced-motion` açıksa kapalı.

## Ölçüm

- `?debug=1`: FPS, kare süresi p95, çizilen araç sayısı, snapshot gecikmesi.
- Faz 7 kapısı için Chrome Performance kaydı alınır; sonuç `PROGRESS.md`'ye.
