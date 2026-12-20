# 00 — Vizyon ve kapsam

## Tek cümlelik tanım

EvoDrive AI, beden ve beynin birlikte evrimleştiği, kendi arızalarını tahmin edip ona göre sürüş yapan 2D araç ajanları için tarayıcıda çalışan, ölçülebilir bir yapay zekâ deney platformudur.

## Kullanıcının göreceği deneyim

- Sayfa açılınca ayar paneli olmadan tam ekran simülasyon başlar.
- Sabit bir pist üzerinde 100 araç aynı anda yarışır. Lider araç parlak, diğerleri yarı saydam hayaletlerdir.
- Devrilen, takılan, enerjisi biten ya da mekanik arıza yapan araç solarak kaybolur. Son araç elenince yeni nesil başlar.
- Nesiller ilerledikçe gövdeler ilkel geometrik biçimlerden (Çağ I) modern araçlara (Çağ II) ve fütüristik tasarımlara (Çağ III) dönüşür.
- Köşedeki 4 ikon: Durdur/Devam, Hız (1x / 5x / 20x / "çizme"), İnceleyici, Zaman Makinesi.
- İnceleyici açılınca: lider aracın canlı ateşlenen beyni, sensör zaman serisi, arıza riski çubukları, nesil grafiği.

## Dört AI problemi (projenin özü)

| # | Problem | Neden zor | Başarı ölçütü |
| --- | --- | --- | --- |
| P1 | Beden + beyin eşevrimi | Yeni gövde eski beyinle doğar ve erken ölür; popülasyon ilk bulunan tasarıma kilitlenir | E1, E2 (`docs/10-experiments.md`) |
| P2 | Sansürlü veriyle kestirimci bakım | Sağlık gizli, araçlar arası dayanım farklı, sensörler gürültülü, çoğu araç arızadan önce elenir | C-index ≥ 0,7 |
| P3 | Kapalı döngü karar verme | Tahmin modeli değiştikçe kontrolcünün girdisinin anlamı kayar | E3 ablasyonu |
| P4 | GNN destekli evrim | Fitness beyne de bağlı; morfoloji tek başına kısmi bilgi | Spearman ρ ≥ 0,3, E4 |

Ek olarak altı araştırma kolu (R1–R6) Faz 8 ve sonrasında eklenir (`docs/09-research-tracks.md`).

## Kapsam

- 2D yandan görünüş, tek şerit pist, araçlar arası çarpışma yok.
- 5 güç ünitesi ön ayarı: EV, dizel, benzin, LPG, hibrit (tek parametrik modelin ayarları).
- 3 çağ: İlkel Geometrik, Modern Otomotiv, Uzay/Fütüristik (Ay ve Mars yerçekimi).
- Tarayıcı demosu + Node headless deney hattı + Python analiz ve eğitim hattı.

## Kapsam dışı

- 3D fizik, çok şeritli pist, araçlar arası etkileşim.
- Gerçek araç aerodinamiği veya gerçek motor verisi iddiası. Fizik modelleri "oyuncak ama tutarlı" olarak etiketlenir.
- Çok oyunculu, hesap/oturum, sunucu tarafı kalıcılık.
- Mobil öncelikli tasarım (masaüstü tarayıcı hedeflenir; mobilde çalışması bonus).

## Başarı tanımı

Proje şu durumda "bitti" sayılır:

1. Canlı bir URL'de, ayarsız açılan, 100 araçla akıcı çalışan demo.
2. E1–E5 deneylerinin 10 tohumla raporlanmış sonuçları (`reports/` altında grafik + kısa yorum).
3. R1–R6 kollarının her biri için bir rapor: soru, yöntem, sonuç, sınırlamalar.
4. Herkesin tek komutla tekrar üretebildiği deney konfigürasyonları.

## Tasarım ilkeleri

1. Çekirdek saf ve deterministik.
2. Bir araç, bir dünya.
3. Render bir gözlemcidir.
4. Her AI bileşeni bir deneyle girer.
5. Önce çalışan demo, sonra katmanlar.
