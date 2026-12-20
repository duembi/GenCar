# Yol haritası

Her faz bir **kapıyla** biter. Kapı geçilmeden sonraki faza başlanmaz (`AGENTS.md` §1.1). Süreler elle geliştirme için kaba tahmindir; ajanla kısalır, sıra ve kapılar değişmez.

| Faz | Ad | Dosya | Bağımlılık | Kapı (özet) |
| --- | --- | --- | --- | --- |
| 0 | Temel | `phase-00.md` | — | Aynı tohum → bit düzeyinde aynı sonuç; CI yeşil |
| 1 | Fizik çekirdeği | `phase-01.md` | 0 | 100 araç, paralel adım < 8 ms; Worker 1 = Worker 4 sonucu; 20x'te arayüz donmaz |
| 2 | İlk evrim demosu | `phase-02.md` | 1 | Yalnız morfoloji GA, 50. nesilde rastgele aramadan anlamlı iyi; canlı önizleme URL'si |
| 3 | NEAT kontrolü ve primitifler | `phase-03.md` | 2 | E1 (3 kol) ve E2 10 tohumla raporlandı |
| 4 | Enerji ve aerodinamik | `phase-04.md` | 3 | Enerji/kütle/aero invaryantları; kalibrasyon raporu |
| 5 | Aşınma ve kestirimci bakım | `phase-05.md` | 4 | C-index ≥ 0.7 ve > Cox PH; E3 raporlandı |
| 6 | GCN surrogate | `phase-06.md` | 5 | Spearman ρ ≥ 0.3; E4 raporlandı |
| 7 | Çağlar, sinematik görsel, yayın | `phase-07.md` | 6 | 100 araçta 60 FPS ölçümü; E5; canlı URL; tüm testler temiz |
| 8 | Araştırma kolları R1–R6 | `phase-08.md` | 7 | Her kol kendi raporuyla |

## Paralellik notu

Faz 4 ile Faz 5'in sırası değiştirilebilir (kestirimci bakım öncelikliyse). Bu durumda Faz 5'te güç ünitesi yerine yalnız termal model (otomatik torkla) kullanılır ve Faz 4'te enerji eklenince E3 yeniden koşturulur. Değişiklik `DECISIONS.md`'ye yazılır.

## Kapsam kuralı

Bir fazda bir özellik zor çıkarsa iki seçenek vardır: (1) fazı uzatmak, (2) özelliği bir sonraki faza `PROGRESS.md`'de "devreden iş" olarak not edip kapının gerektirmediği kısımları kesmek. Kapının gerektirdiği hiçbir şey kesilmez.
