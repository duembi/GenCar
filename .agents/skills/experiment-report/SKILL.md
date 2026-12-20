---
name: experiment-report
description: Runs and reports EvoDrive experiments (E1–E5, R1–R6) honestly — multi-seed runs with apps/lab, equal budgets, median+IQR curves, Mann–Whitney U and bootstrap confidence intervals, reproducible CSV+PNG outputs and a fixed report template. Use when running an experiment, writing reports/<ID>/README.md, comparing arms or checking a phase gate that depends on results.
---

# Deney ve rapor

Spesifikasyon: `docs/10-experiments.md`.

## Koşturma

1. Konfigürasyon: `config/experiments/<ID>.json`. Kollar arasında yalnız incelenen değişken farklı; bütçe (toplam simülasyon adımı) aynı.
2. `pnpm lab run --exp <ID> --seeds 0-9`. Önce `--seeds 0-2` ile kısa deneme; çalışıyorsa 10 tohum.
3. Her koşu `runs/<ID>/<seed>/manifest.json` yazar (git hash, konfigürasyon, model hash'leri). Kirli çalışma ağacında (commit edilmemiş değişiklik) deney koşma; manifest'e `dirty: true` düşer ve rapor geçersiz sayılır.

## Analiz

- Python: `evodrive.analysis` (pandas). Nesil × tohum tablosu → her nesil için ortanca, Q1, Q3.
- Son nesil karşılaştırma: `scipy.stats.mannwhitneyu(a, b, alternative="two-sided")`; ortanca farkı için 10 000 örnekli bootstrap %95 GA (tohum düzeyinde yeniden örnekleme).
- Etki büyüklüğü: Cliff's delta (Mann–Whitney ile tutarlı, parametrik değil).
- Birden çok karşılaştırma varsa (≥3 kol) Holm düzeltmesi.

## Grafikler

- Nesil (veya simülasyon adımı) × metrik; ortanca çizgi + IQR bandı; her kol tek renk, lejant doğrudan çizgi ucunda.
- Eksen birimleri etikette (m, kJ, adım). Başlık bulguyu söyler ("NEAT 300. nesilde GA'dan %X ileride"), konuyu değil.
- Her PNG'nin yanında kaynak CSV.

## Rapor şablonu (`reports/<ID>/README.md`)

```
# <ID> — <soru>
Tarih · commit · tohumlar · bütçe

## Kurulum
Kollar, değişen tek parametre, sabit tutulanlar, konfigürasyon dosyası.

## Sonuçlar
Grafik(ler). Tablo: kol · ortanca · IQR · p (Holm) · Cliff's δ · %95 GA.

## Gözlemler
(Kullanıcı doldurur. Ajan buraya yorum yazmaz; yalnız ölçülmüş olguları "Sonuçlar"da verir.)

## Sınırlamalar
Bilinen sapmalar, kalibrasyon varsayımları, ölçülemeyenler.

## Tekrar üretim
pnpm lab run --exp <ID> --seeds 0-9 && pnpm lab report --exp <ID>
```

## Dürüstlük

- Hesaplanamayan metrik = "hesaplanamadı", sebebiyle. Sabit değer, tahmin, elle düzeltme yok.
- Tohum seçmek (iyi çıkanları göstermek) yasak; tüm tohumlar rapora girer.
- Olumsuz sonuç (fark yok) geçerli bir sonuçtur ve aynı özenle raporlanır.
