# Faz 3 — NEAT kontrolü ve sembolik primitifler

**Önerilen model:** Gemini Neon (High) · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Beden + beyin eşevrimi: NEAT beyni, türleşme, morfolojik yenilik koruması, sembolik primitifler, pistte özel parçalar; E1 ve E2'yi 10 tohumla koşup raporlamak.

**Okunacaklar:** `docs/04-evolution.md` §3–5; `docs/03-genome.md` §2.3, §4, §6, §7; `docs/02-sim-core.md` §3 (özel parçalar), §5; `docs/10-experiments.md`; `docs/12-testing.md` §4 (NEAT).

## Görevler

### NEAT
- [ ] Genom: düğüm/bağlantı genleri, global inovasyon tablosu (nesil bazlı).
- [ ] Mutasyonlar (`docs/04-evolution.md` §3.2), döngü oluşturmayan bağlantı ekleme.
- [ ] Crossover (hizalı), kapalı gen kuralı.
- [ ] İleri geçiş: topolojik sıra önbelleği, `Float32Array` ağırlıklar, bellek ayırmasız `activate(obs, out)`.
- [ ] XOR testi (100 nesilde çözüm, 10 tohumdan en az 8'inde).
- [ ] `NeatController` (20 Hz, eylem slotları 0–2 açık).

### Beden + beyin
- [ ] `Individual = { morph, brain, meta }`; `morphAge` güncellemesi.
- [ ] Uyumluluk mesafesi δ (c4·d_morph dahil), uyarlamalı eşik, tür kotası, durgunluk.
- [ ] Morfolojik yenilik koruması (yaş grubu turnuvası, kota %10–25).
- [ ] Sembolik primitifler: 6 tip, konveks şablonlar, köşeye bağlı fixture'lar.
- [ ] Pist özel parçaları (basamak, çukur, rampa) açılır; altın tohum testleri bu değişiklik nedeniyle güncellenecekse kullanıcı onayı al.
- [ ] Tork modu `brain`: `throttle · τ_max`, ön/arka dağılım, havada denge torku.

### Deneyler
- [ ] `E1` üçüncü kol `neat-morph`; 10 tohum, 300 nesil, üç kol.
- [ ] `E2` (koruma açık/kapalı), 10 tohum.
- [ ] `E5` hazırlığı: gizli pistler `trackId 1..3`; Faz 3 şampiyonlarının gizli pist mesafeleri.
- [ ] Raporlar `reports/E1`, `reports/E2`, `reports/E5` (ilk sürüm).
- [ ] `docs/notes/03-neat.md`: NEAT'in burada nasıl çalıştığının kısa açıklaması.

### Web
- [ ] Demo NEAT moduna geçer; tür rengi ince bir kontur olarak ghost'lara yansır.

## Kabul testleri

1. XOR testi.
2. Crossover ve mutasyon sonrası her ağ döngüsüz ve geçerli (özellik tabanlı test, 10 000 örnek).
3. E1 ve E2 10 tohumla tamamlandı, raporlar `docs/10-experiments.md` §1 biçiminde. Kapı koşulu §4.
4. 300 nesil boyunca tür sayısı 4'ün altına kalıcı olarak düşmüyor (hedef 8–12; sapma raporlanır).
5. Tüm kontroller ve güncellenen altın tohum testleri temiz.

## Kapsam dışı

Güç ünitesi, aero, aşınma, inceleyici.
