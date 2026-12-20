# Faz 5 — Aşınma ve kestirimci bakım

**Önerilen model:** Gemini Carbon · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Gizli hasar modeli, gürültülü sensörler, sansürlü veri seti, hazard modeli (Python), ONNX çıkarımı, E3 ablasyonu.

**Okunacaklar:** `docs/06-wear-pdm.md` (tamamı), `docs/11-data-formats.md` §2 (failures, windows), `docs/12-testing.md` §4 (hazard).

## Görevler

### Simülasyon (TS)
- [ ] Bileşen gerilmeleri ve Miner birikimi; üretim varyansı (`car` akışı).
- [ ] Arıza sonuçları (aks kopması, süspansiyon çökmesi, güç ünitesi koruma modu); `mechanical` sebebi.
- [ ] 9 sensör kanalı (10 Hz), titreşim modeli, gürültü; birikimli özellikler.
- [ ] Pencere üretimi ve etiketleme (sansür dahil); `windows.bin` + `windows.meta.jsonl`; `failures.jsonl`.
- [ ] **Kalibrasyon:** `pnpm lab calibrate-wear` — araçların %25–40'ı arıza yaşayana kadar `k̄_c` ayarı; `reports/calibration-wear.md`.

### Python
- [ ] `python/` kurulumu: `uv`, `pyproject.toml`, `ruff`, `pytest`; paket `evodrive`.
- [ ] `evodrive.data`: Node çıktılarını `windows.npz`'ye çevirme, tohuma göre bölme.
- [ ] Baseline'lar: Kaplan–Meier, Cox PH (`lifelines`).
- [ ] 1D-CNN hazard modeli, ayrık zamanlı NLL, eğitim döngüsü, erken durdurma.
- [ ] Metrikler: C-index, IBS, RUL MAE, kalibrasyon grafiği.
- [ ] ONNX dışa aktarım + PyTorch/ONNX eşitlik testi; `models/hazard_v1.onnx` + meta.
- [ ] `docs/notes/05-hazard.md`: sansür ve ayrık zamanlı hazard'ın kısa açıklaması.

### Kapalı döngü
- [ ] `ml` paketinde ONNX Runtime (Node + Web) ile çıkarım; araç başına 1 Hz'de P5 hesaplama (pencere hazır olduğunda), gözlem kanalı 18.
- [ ] Model sürümü dondurma; `oracle` kolu için `max D`.
- [ ] E3 iş akışı: Aşama A (200 nesil veri, %20 rastgele beyin) → eğitim → Aşama B (3 kol × 10 tohum × 300 nesil).
- [ ] `reports/E3`, `reports/pdm-model.md` (metrik tablosu: KM, Cox, CNN).

### Web
- [ ] İnceleyici iskeleti (sağ panel) + Sensörler ve Sağlık sekmeleri; `?debug=1` ile gerçek D.

## Kabul testleri

1. Aşınma invaryantları (`docs/12-testing.md` §3.6).
2. Hazard kaybı birim testi (elle hesaplanmış örnek) ve sentetik veri testi.
3. Test kümesinde CNN C-index ≥ 0.7 ve Cox PH'den yüksek.
4. ONNX ve PyTorch çıktıları 1e-4 toleransla eşit; Node ve tarayıcı çıkarımı aynı.
5. E3 tamamlandı ve raporlandı (sonuç ne olursa olsun, `docs/10-experiments.md` §4 notu).
6. Tüm kontroller (TS + Python) temiz.

## Kapsam dışı

GCN, RL, tarayıcı içi eğitim.
