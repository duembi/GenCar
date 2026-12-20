# Faz 6 — GCN surrogate

**Önerilen model:** Gemini Neon (High) · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Morfoloji grafı, GCN sıralama modeli, ön eleme, Spearman kapısı, E4.

**Okunacaklar:** `docs/07-gcn-surrogate.md` (tamamı), `docs/04-evolution.md` §1 (adım 7), `docs/12-testing.md` §4 (GCN).

## Görevler

- [ ] `shared`: düğüm özellik vektörü tanımı (sabit boyut), düğüm türleri.
- [ ] `evo`/`ml`: genom → graf dönüştürücü (TS) ve aynısının Python karşılığı; iki tarafın aynı grafı ürettiğini doğrulayan test (JSON üzerinden).
- [ ] Python: PyG ile 2 katman GCN, ortalama ⊕ maks okuma, RankNet kaybı, son 30 nesil kayan pencere, eğitim script'i.
- [ ] ONNX dışa aktarım (sabit maksimum düğüm sayısı + maske ile dolgu) ve TS çıkarımı.
- [ ] Ön eleme: 4N aday → 0.8N en iyi + 0.2N rastgele.
- [ ] Spearman ρ hesaplama, loglama, < 0.3'te otomatik kapanma.
- [ ] `apps/lab` içinde her 10 nesilde Python eğitimini tetikleme (alt süreç) — veya iki aşamalı akış: önce veri, sonra eğitim, sonra E4. Hangisinin seçildiği ADR olarak yazılır.
- [ ] E4: surrogate açık/kapalı, 30 000 simülasyon bütçesi, 10 tohum; `reports/E4`.
- [ ] İnceleyici Evrim sekmesi: tür alan grafiği + ρ eğrisi.
- [ ] `docs/notes/06-gcn.md`.

## Kabul testleri

1. Permütasyon değişmezliği ve tek grafa aşırı öğrenme testleri.
2. TS ve Python graf dönüştürücüleri aynı çıktıyı verir.
3. Tutulan nesillerde ortalama Spearman ρ ≥ 0.3.
4. E4 tamamlandı ve raporlandı.
5. Tüm kontroller temiz.

## Kapsam dışı

GNN kontrolcü (R3).
