---
name: neat-implementation
description: Implements and debugs NEAT (NeuroEvolution of Augmenting Topologies) for EvoDrive in TypeScript — innovation tracking, structural mutations without cycles, aligned crossover, compatibility distance with a morphology term, adaptive speciation, fitness sharing, stagnation and the XOR sanity test. Use when writing packages/evo NEAT code or when species collapse, networks become cyclic or evolution stalls.
---

# NEAT uygulaması

Spesifikasyon: `docs/04-evolution.md` §3–5. Referans: Stanley ve Miikkulainen (2002).

## Veri yapısı

- `NodeGene { id, kind: 'input'|'output'|'hidden', act }`, `ConnGene { innov, from, to, w, enabled }`.
- Girdi id'leri 0..19, çıktı 20..24 sabit; gizli düğüm id'leri global sayaçtan.
- **İnovasyon tablosu:** `Map<"from->to", innov>` ve "bağlantı böl" için `Map<innov, {nodeId, inInnov, outInnov}>`. Tablo **nesil başına** sıfırlanır (aynı nesilde aynı mutasyon aynı numarayı alır), global sayaç sıfırlanmaz. Tablo yalnız runner'da (tek thread) güncellenir.

## Mutasyon tuzakları

- **Bağlantı ekle:** hedef girdi düğümü olamaz; kaynak çıktı düğümü olamaz (feed-forward); eklemeden önce `to`'dan `from`'a yol var mı diye DFS ile döngü kontrolü; zaten varsa (kapalıysa) aç.
- **Düğüm ekle:** yalnız açık bir bağlantı bölünür; eski kapatılır; `in→new` ağırlık 1, `new→out` eski ağırlık.
- Her yapısal değişiklikten sonra topolojik sıra önbelleğini geçersiz kıl.

## Crossover

Genleri `innov`'a göre birleştir. Eşleşenler: rastgele ebeveyn (rng `evo` akışından). Ayrık/fazla: daha iyi ebeveynden (eşit fitness → ikisinden, ama EvoDrive'da daha iyi olanı kullan: daha basit). Sonuçta döngü kontrolü yap (iki ebeveynden gelen kenarlar birleşince döngü oluşabilir); döngü oluşturan kenarı kapat.

## Uyumluluk ve türleşme

- `δ = c1·E/N + c2·D/N + c3·W̄ + c4·d_morph + c5·[preset farklı]`; `N` = büyük genomun gen sayısı, **N < 20 ise N = 1** (orijinal makale).
- Temsilci: her türün önceki nesil üyesinden rastgele biri.
- Uyarlamalı eşik: tür sayısı hedefin altındaysa δ_t −0.3, üstündeyse +0.3; alt sınır 0.5.
- Kota: tür ortalama rank'ı ile orantılı; yuvarlama artıkları en iyi türlere sırayla dağıtılır (toplam tam N).

## İleri geçiş (sıcak yol)

- Ağı "derlenmiş" forma çevir: topolojik sıralı düğüm listesi + her düğüm için gelen kenar dilimleri (`Int32Array` indeksler, `Float32Array` ağırlıklar).
- `activate(obs, out)` bellek ayırmaz; düğüm değerleri araç başına önceden ayrılmış tamponda.

## Sorun giderme

| Belirti | Olası neden |
| --- | --- |
| Tek tür kalıyor | δ_t çok yüksek, c4 çok düşük ya da eşik ayarı çalışmıyor |
| Yüzlerce tür | δ_t çok düşük; N normalizasyonu eksik |
| Fitness erken platoda | Yenilik koruması kapalı; mutasyon gücü düşük; durgunluk silmesi en iyi türleri de siliyor |
| Ağlar şişiyor, fayda yok | Bağlantı/düğüm ekleme olasılıkları yüksek; karmaşıklığı logla |
| Worker 1 ≠ Worker 4 | İnovasyon tablosu Worker'da güncelleniyor |

## Doğrulama

XOR: 3 girdi (2 + bias), 1 çıktı, popülasyon 150, fitness `(4 − Σ hata)²`; 100 nesilde 10 tohumun en az 8'inde çözüm (tüm çıktılar doğru tarafta 0.5'in).
