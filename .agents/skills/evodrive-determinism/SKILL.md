---
name: evodrive-determinism
description: Keeps the EvoDrive simulation bit-for-bit reproducible and debugs non-determinism — seeded PRNG streams, result ordering, Worker partitioning, golden seed tests and state-hash bisection. Use when writing code in sim-core, evo or ml, when a golden test or a Worker-1-vs-Worker-4 test fails, or when two runs with the same seed differ.
---

# Determinizm

Kural: aynı `(genom, tohum, pist, konfigürasyon)` → aynı sonuç, Worker sayısından ve hız modundan bağımsız. Spesifikasyon: `docs/02-sim-core.md` §1.

## Yazarken kontrol listesi

- [ ] Rastgelelik yalnız `rng.ts` akışlarından. Yeni bir rastgelelik kaynağı = yeni adlı akış (`hash(runSeed, "<ad>", …)`); mevcut akıştan "bir sayı daha" çekme (diğer tüketicileri kaydırır).
- [ ] Araç başına akış `(generation, carIndex)` ile türetilir; Worker kimliği, zaman, sıra numarası asla tohuma girmez.
- [ ] Worker'dan gelen sonuçlar `carIndex`'e göre sıralanır; varış sırası kullanılmaz.
- [ ] `Array.prototype.sort` karşılaştırıcısı toplam sıralama verir (eşitlikte `carIndex` veya `id` ile kır).
- [ ] `Map`/`Set` üzerinde iterasyon yalnız ekleme sırası deterministikse; kayan noktalı anahtar yok.
- [ ] `Math.random`, `Date.now`, `performance.now` yok (lint zaten engeller; `eslint-disable` ekleme).
- [ ] Kayan noktalı toplamları paralelde birleştirme; araç başına sonuçları tek thread'de, sabit sırada topla.
- [ ] Konfigürasyon varsayılanları koda gömülü değil; manifest'e tam konfigürasyon yazılıyor.

## Hata ayıklama: iki koşu farklıysa

1. **Ölçeği daralt:** tek araç, tek Worker. Fark sürüyorsa sorun `sim-core`'da; kaybolursa dağıtım/sıralama.
2. **Durum hash'i:** her N adımda (önce 60, sonra 1) gövde konum/açı/hızlarının `Float64` baytlarından FNV-1a hash'i logla. İki koşunun ilk ayrıştığı adımı ikili aramayla bul.
3. **O adımda neler oluyor:** kontrol adımı mı (3'ün katı), aero güncellemesi mi, kütle güncellemesi mi (30'un katı), elenme mi? İlgili kodda rastgelelik veya sıra bağımlılığı ara.
4. **Worker 1 = Worker 4 değilse:** araç başına akış türetmesini ve sonuç birleştirmeyi kontrol et; paylaşılan değişebilir durum (ör. global inovasyon tablosu) Worker'larda değil yalnız runner'da güncellenmeli.
5. **Node ≠ tarayıcı ise:** aynı paket sürümü mü, aynı derleme hedefi mi? Transandantal fonksiyonları (`Math.sin`, `Math.exp`) kontrol et; gerekirse ADR-002'deki yedek planı kullanıcıyla konuş.

## Altın tohum testleri

- `tests/golden/<senaryo>.json`: `{ config, seed, generations, digest }`. `digest` = nesil başına mesafe dizisinin SHA-256'sı.
- Test başarısızsa önce hatayı ara. Davranış bilinçli değiştiyse kullanıcıya şunu göster: ne değişti, neden, eski ve yeni ilk 5 mesafe. Onaydan sonra `pnpm golden:update`.
