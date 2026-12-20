# Faz 4 — Enerji ve aerodinamik

**Önerilen model:** Gemini Neon (High) · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Parametrik güç ünitesi (5 ön ayar), enerji bütçesi, yakıtla değişen kütle, termal model, Newtoncu panel aero, rüzgâr; kalibrasyon.

**Okunacaklar:** `docs/05-powertrain-aero.md` (tamamı), `docs/03-genome.md` §2.4–2.5, `docs/04-evolution.md` §4 (enerji verimliliği), `docs/12-testing.md` §3 (3–5).

## Görevler

- [ ] `Powertrain` sınıfı: eğriler, dişli oranı, gaz/fren, rejen, P_idle, yakıt kütlesi güncellemesi (30 adımda bir `MassData`), termal model ve tork düşürme, turbo gecikmesi.
- [ ] `config/powertrain.default.json`: 5 ön ayar (`docs/05-powertrain-aero.md` §1.5).
- [ ] Depo/batarya kütlelerinin şasiye yerleşimi: batarya tabanda (en alçak üçgenler), LPG tankı arka yarıda — ek kütle fixture'ı olarak.
- [ ] Hibrit: EMS eylemi (slot 3), iki kaynak arası paylaşım.
- [ ] Güç ünitesi genleri ifade edilir; Çağ I'de yalnız benzin/dizel/LPG (EV/hibrit genleri benzine eşlenir).
- [ ] `energy` elenme kuralı; gözlem kanalları (enerji oranı, bağıl rüzgâr).
- [ ] Aero: panel çıkarımı (şasi kabuğu + primitif dış kenarları + kanatçık), §2.1 kuvveti, §2.2 örtülüm, 20 Hz.
- [ ] Kanatçık geni ifadesi (Çağ II kilidi deneylerde konfigürasyonla açılabilir).
- [ ] Rüzgâr alanı (`wind` akışı, değer gürültüsü).
- [ ] Fitness ikinci kademesi: enerji verimliliği.
- [ ] **Kalibrasyon:** `pnpm lab calibrate-energy` — auto kontrolcülü rastgele 100 araç, ortanca enerji bitiş mesafesi 1500–2500 m olacak şekilde ortak katsayı; sonuç `reports/calibration-energy.md`.
- [ ] Görsel: lider için panel kuvveti vurgusu (drag kırmızı, downforce camgöbeği), rüzgâr akış çizgileri (basit parçacıklar), güç ünitesi renk kodları.

## Kabul testleri

1. Fizik invaryantları 3, 4, 5 (`docs/12-testing.md` §3).
2. Ön ayar karşılaştırması raporu: aynı gövdeyle düz pistte 0–20 m/s hızlanma süresi ve 10° yokuşta tırmanma hızı, 5 ön ayar için tablo. Beklenen yön: EV en hızlı kalkış, dizel yokuşta benzinden güçlü. Beklenen yön tutmazsa parametreler gizlice ayarlanmaz; nedeni açıklanır ve kullanıcıya sorulur.
3. Kalibrasyon raporu mevcut ve hedef aralıkta.
4. NEAT ile 100 nesillik koşuda ortalama enerji verimliliği artıyor (3 tohum, grafik).
5. Altın tohum testleri (yeni senaryo: güç ünitesi açık) ve tüm kontroller temiz.

## Kapsam dışı

Aşınma ve arıza, inceleyici.
