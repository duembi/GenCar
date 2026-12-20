# Faz 1 — Fizik çekirdeği

**Önerilen model:** Orchestrator (Neon) · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Bir genomdan araç kurup kendi Planck dünyasında, zorlaşan pistte deterministik biçimde koşturmak; Worker havuzu ve snapshot hattını kurmak; performansı ölçmek.

**Okunacaklar:** `docs/02-sim-core.md` (tamamı), `docs/03-genome.md` §2.1–2.2, §3, §5 (yalnız rastgele üretim), `docs/11-data-formats.md` §3–4, `docs/12-testing.md` §2–3.

## Görevler

### Pist
- [x] `createTrack()`: başlangıç platformu, segment yürüyüşü, zorluk eğrisi `d(x)`, 3000 m, bitiş (`docs/02-sim-core.md` §3). Özel parçalar bu fazda **kapalı** (Faz 3'te açılır).
- [x] Pist köşe dizisi bir kez üretilir, `Float32Array` olarak paylaşılır; her dünyaya parçalı `ChainShape` (64 segment + hayalet köşeler) kurulur.
- [x] İleri eğim sorgusu: verilen x için 2/4/6/8/10 m önündeki segment açısı (ikili arama).

### Genom (yalnız şasi + teker)
- [x] `packages/shared/src/genome.ts` ve `packages/evo/src/genome/`: gen tablosu (92 sabit gen: şasi 17 + 4 teker slotu × 9; diğer aileler uyuyan gen), eşleme fonksiyonları, `randomGenome(rng)`, `repairMorph()` (`ADR-012`, `ADR-013`).
- [x] `schemaVersion = 1` ve JSON serileştirme (`docs/11-data-formats.md` §1, `f32-base64`).

### Araç ve dünya
- [x] `createCarSim()`: polar şasi üçgen fixture'ları, tekerler, `WheelJoint` (yay, sönüm, aks ekseni), `groupIndex = -1`, `AutoController` torku (`docs/02-sim-core.md` §4).
- [x] Gözlem vektörü (20 kanal; bu fazda kullanılmayanlar 0) ve `observe()`.
- [x] Elenme kuralları: `flipped`, `stuck`, `fell`, `timeout`, `finished`, `physics_error`.
- [x] `writeSnapshot()` (24 float / araç).
- [x] `CarStats`: mesafe, süre, elenme sebebi.

### Runner ve Worker'lar
- [x] `packages/runner`: Worker havuzu (k = min(hardwareConcurrency − 1, 8)), araçların `carIndex` ile dağıtımı, `generationDone` bariyeri, sonuçların `carIndex` sırasına dizilmesi.
- [x] Hız modları: `stepsPerFrame` (1, 5, 20) ve `unlimited`.
- [x] Node tarafı: aynı Worker kodu `worker_threads` ile (`apps/lab` içinden, `ADR-014`), ortak soyutlama `WorkerLike`.

### Ölçüm
- [x] `pnpm lab bench --cars 100 --steps 600`: adım başına paralel duvar saati (ortalama, p95, ısınma süresi), araç başına bellek.
- [x] `pnpm lab run-random --cars 100 --seed N`: tek nesil rastgele araç, `generations.jsonl` ilk satırı.

## Kabul testleri

1. **Determinizm:** aynı tohumla `run-random` iki kez → mesafe dizisi hash'i aynı.
2. **Bölünme bağımsızlığı:** Worker sayısı 1 ve 4 → aynı hash.
3. **Çapraz ortam:** aynı 5 genom, tarayıcı Worker'ı (Playwright ile boş bir test sayfası) ve Node'da aynı mesafeler.
4. **Performans:** referans makinede `bench` ortalama paralel adım < 8 ms (100 araç). Tutmazsa: profil çıktısı + darboğaz analizi raporla, kapı açık kalır.
5. **Fizik invaryantları** 1, 2, 7 (`docs/12-testing.md` §3).
6. **Onarım:** 10 000 rastgele genomun hepsi `repair()` sonrası kurulabiliyor (NaN yok, en az bir teker).
7. Altın tohum testi oluşturuldu (3 senaryo, 1 nesil, rastgele araçlar).

## Kapsam dışı

Seçilim/evrim, render, güç ünitesi, aero, aşınma, primitifler.

## İpuçları

- Planck'ta `World.step(dt, velIter, posIter)` her araç için ayrı çağrılır; dünya başına ek yük küçüktür ama 100 dünya için `allowSleep: false` ve gereksiz kontak dinleyicisi eklememek önemli.
- Gözlem için ışın atma (`rayCast`) adım başına en fazla 1 kez; eğim sorgusu ışın değil pist dizisi üzerinden yapılır.
