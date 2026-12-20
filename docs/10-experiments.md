# 10 — Deneyler ve metrikler

Tüm deneyler `apps/lab` ile, render olmadan çalışır. Her deneyin konfigürasyonu `config/experiments/<ID>.json` dosyasındadır ve tek komutla tekrar üretilir:

```
pnpm lab run --exp E1 --seeds 0-9
pnpm lab report --exp E1
```

## 1. Genel kurallar

- **Tohumlar:** `0..9` (10 tohum). Hızlı ön denemeler `0..2`.
- **İstatistik:** her nesilde tohumlar arası ortanca + çeyrekler arası aralık (IQR) bandı. Son nesil karşılaştırmaları: Mann–Whitney U testi (iki taraflı) ve ortancalar farkı için 10 000 örnekli bootstrap %95 güven aralığı. "Anlamlı" = p < 0.05 **ve** güven aralığı 0'ı içermiyor.
- **Bütçe eşitliği:** karşılaştırılan kollar aynı toplam simülasyon adımı bütçesini kullanır.
- **Çağ:** deneylerde sabittir (varsayılan Çağ I); otomatik çağ geçişi kapalı.
- **Pist:** eğitim vitrin pistinde (`trackId 0`); genelleme ölçümleri gizli pistlerde (`1..3`).
- **Rapor:** `reports/<ID>/README.md` — soru, kurulum, grafikler (PNG + kaynak CSV), sonuç tablosu, yorum için boş "Gözlemler" bölümü (kullanıcı doldurur), sınırlamalar.

## 2. Nesil başına loglanan metrikler

`generations.jsonl` satırı (`docs/11-data-formats.md` §2): en iyi / ilk 10 ortalaması / ortalama / ortanca mesafe, tür sayısı ve büyüklükleri, ortalama `d_morph` çeşitliliği, elenme sebebi dağılımı, ortalama enerji verimliliği, (Faz 5+) arıza oranı, (Faz 6+) Spearman ρ, simülasyon adımı sayacı, duvar saati.

## 3. Deney listesi

| ID | Faz | Soru | Kollar | Bütçe | Birincil ölçüt |
| --- | --- | --- | --- | --- | --- |
| E1 | 2 → 3 | Evrim çalışıyor mu, NEAT beyni katkı sağlıyor mu? | Rastgele arama · BoxCar tarzı yalnız morfoloji GA · NEAT + morfoloji | 300 nesil × 100 | 300. nesilde en iyi mesafe |
| E2 | 3 | Morfolojik yenilik koruması işe yarıyor mu? | NEAT + koruma · NEAT koruma yok | 300 nesil × 100 | En iyi mesafe; ortalama d_morph çeşitliliği |
| E2b | 8 | Ada modeli türleşmeye alternatif mi? | Türleşme · ada modeli (4 ada) · ikisi birlikte | 300 nesil × 100 | En iyi mesafe; çeşitlilik |
| E3 | 5 | Arıza tahmini kontrolcüye fayda sağlıyor mu? | `none` · `predicted` · `oracle` | 300 nesil × 100 (Aşama B) | En iyi mesafe; `mechanical` elenme oranı |
| E4 | 6 | GCN surrogate simülasyon tasarrufu sağlıyor mu? | Surrogate açık · kapalı | 30 000 simülasyon | Mesafe eşiğine (1500 m) ulaşmak için gereken simülasyon sayısı |
| E5 | 3, 7 | Evrilen araçlar ezber mi yapıyor? | Vitrin pisti · gizli pistler | Faz 3 şampiyonları | Gizli/vitrin mesafe oranı |

Faz 2 kapısı E1'in ilk iki kolunu, Faz 3 kapısı üçüncü kolu ve E2'yi gerektirir. R1–R6 deneyleri `docs/09-research-tracks.md` içindedir.

## 4. Kapı eşikleri

| Kapı | Koşul |
| --- | --- |
| Faz 2 | Yalnız morfoloji GA, 50. nesilde rastgele aramadan anlamlı biçimde iyi (3 tohum ön deneme yeterli, sonra 10 tohum) |
| Faz 3 | E1: NEAT + morfoloji ≥ yalnız morfoloji GA (anlamlı ya da eşdeğer + daha hızlı yakınsama raporlanır); E2 tamamlanmış ve raporlanmış |
| Faz 5 | Hazard modeli test C-index ≥ 0.7 ve Cox PH'den yüksek; E3 raporlanmış |
| Faz 6 | Tutulan nesillerde Spearman ρ ≥ 0.3; E4 raporlanmış |

**Not:** E2 ve E3'ün "olumsuz" sonucu (fark yok) kapıyı kapatmaz; deney doğru yürütülüp raporlandıysa kapı geçer. Kapı, deneyin yapılmasını ve dürüst raporlanmasını şart koşar, belirli bir sonucu değil. Faz 2 ve Faz 6 eşikleri ise sistemin çalıştığının kanıtıdır ve geçilmek zorundadır.

## 5. Hesap tahmini

Ölçülmeden önce kaba tahmin: 100 araç × ortalama 40 s × 60 Hz = 240 000 fizik adımı / nesil. 8 çekirdekte saniyede ~50 000 araç-adımı varsayımıyla bir nesil ~5 s, 300 nesil ~25 dk, 10 tohum ~4 saat / kol. Faz 1'deki ölçümden sonra bu bölüm gerçek değerlerle güncellenir.
