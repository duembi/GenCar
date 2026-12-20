# Faz 8+ — Araştırma kolları R1–R6

**Önerilen model:** Gemini Neon (High); R6 ve R2 için Gemini Carbon · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Ortak RL altyapısını kurup altı araştırma kolunu sırayla yürütmek. Her kol ayrı bir alt fazdır (8.1 … 8.7) ve kendi kapısıyla biter.

**Okunacaklar:** `docs/09-research-tracks.md` (tamamı), `docs/10-experiments.md` §1, `docs/12-testing.md` §4 (PPO).

## 8.1 — Ortak altyapı

- [ ] `apps/env-server`: stdio + MessagePack protokolü, `worker_threads` ile vektörize ortamlar, otomatik reset, `cost` kanalı.
- [ ] `python/evodrive/env.py`: `EvoDriveVecEnv` (Gymnasium vektör ortamı).
- [ ] Verim ölçümü (64 ortam, 8 çekirdek) → `reports/env-throughput.md`.
- [ ] `python/evodrive/rl/ppo.py` (CleanRL tarzı), loglama (TensorBoard veya CSV).
- [ ] PPO akıl sağlığı: `Pendulum-v1` ve düz pist testi.
- [ ] Politika ONNX dışa aktarımı (normalleştirme dahil) + `OnnxPolicyController` (TS).

**Kapı:** düz pist akıl sağlığı testi geçer; env-server ↔ Python bir bölüm boyunca `apps/lab` ile aynı mesafeyi üretir (aynı politika, aynı tohum).

## 8.2 — R4 · MAP-Elites
- [ ] Arşiv, tanımlayıcılar, toplu değerlendirme, QD metrikleri, gizli pist uyum testi.
- [ ] İnceleyicide ısı haritası + hücreden araç başlatma.
- [ ] `reports/R4`.

## 8.3 — R1 · NEAT vs PPO
- [ ] 5 morfoloji seçimi (Faz 3 koşusundan, gerekçesiyle).
- [ ] Yalnız beyin NEAT kolu, PPO kolu, eşit bütçe, 5 tohum.
- [ ] Zaman Makinesi "NEAT vs PPO" modu.
- [ ] `reports/R1`.

## 8.4 — R6 · Güvenli RL + kestirimci bakım
- [ ] Kısıtsız, sabit cezalı (3 β), PPO-Lag (3 d) kolları.
- [ ] Pareto grafiği.
- [ ] `reports/R6`.

## 8.5 — R3 · GNN kontrolcü
- [ ] Teker başına gözlem/eylem düzeni (env-server'da ayrı mod).
- [ ] GNN politika (PyG), maskeli MLP karşılaştırma, uzman üst sınırı.
- [ ] 50 eğitim / 20 test morfolojisi; ONNX (16 düğüm dolgulu); `GnnController`.
- [ ] `reports/R3`.

## 8.6 — R2 · Evrim + yaşam boyu öğrenme
- [ ] Darwin / Baldwin / Lamarck kolları, başlangıç ölçeği (`docs/09-research-tracks.md` R2).
- [ ] Hesap bütçesi önce kullanıcıyla netleştirilir (makine/bulut).
- [ ] `reports/R2`.

## 8.7 — R5 · Açık uçlu pist evrimi
- [ ] Pist parametre uzayı, minimal kriter, yenilik, aktarım.
- [ ] 5 zor pist tanımı ve doğrudan optimizasyon karşılaştırması.
- [ ] `reports/R5`.

## Her alt faz için kabul

1. Konfigürasyon `config/experiments/R{n}.json`, tek komutla tekrar üretilebilir.
2. Rapor: soru, yöntem, sonuç tablosu, grafikler, sınırlamalar, kullanıcının dolduracağı "Gözlemler" bölümü.
3. Tüm kontroller temiz; yeni kodun testleri var.
4. `docs/notes/` altında yöntemin kısa açıklaması.
