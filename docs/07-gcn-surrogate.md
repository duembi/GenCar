# 07 — GCN surrogate (GNN destekli evrim)

Amaç: aday morfolojilerin performansını **piste çıkmadan** tahmin edip, her nesil daha fazla aday üretip yalnız umut verici olanları simüle etmek. GCN kontrolcü değildir (kontrolcü GNN'i R3'tür).

## 1. Graf

Her morfoloji (yalnız ifade edilen parçalar) bir grafa dönüşür:

| Düğüm türü | Özellikler |
| --- | --- |
| Şasi merkezi | tür one-hot, toplam şasi alanı, yoğunluk |
| Şasi köşesi (8) | tür, yerel (x, y), yarıçap |
| Teker | tür, yarıçap, yoğunluk, kenar sayısı, yay ve sönüm çarpanı, sürtünme, aks açısı (sin, cos) |
| Primitif | tür + primitif tipi one-hot, ölçek, yoğunluk, yerel konum |
| Kanatçık / itici | tür, açı (sin, cos), boyut / itki |
| Güç ünitesi | ön ayar one-hot, tankScale, gearRatio |

Kenarlar (yönsüz): merkez ↔ her köşe, ardışık köşeler, köşe ↔ ona takılı teker/primitif/kanatçık/itici, merkez ↔ güç ünitesi. Düğüm özellik vektörü sabit boyutludur (kullanılmayan alanlar 0); boyut `shared` paketinde tanımlıdır.

## 2. Model

- 2 katman GCN: `H^(l+1) = ReLU( D̃^{-1/2} Ã D̃^{-1/2} H^(l) W^(l) )`, gizli boyut 32.
- Okuma (readout): düğüm ortalaması ⊕ düğüm maksimumu → MLP(64 → 1) skor.
- Eğitim Python'da (PyTorch Geometric), çıkarım tarayıcıda ve Node'da ONNX ile. Tek bir graf için ileri geçiş elle de yazılabilir (küçük); ONNX tercih edilir.

## 3. Hedef ve kayıp

- **Hedef:** aynı nesildeki rank (fitness sırası), [0, 1]'e normalleştirilmiş. Mutlak mesafe değil: farklı nesillerin ölçekleri farklıdır.
- **Kayıp:** çiftli sıralama kaybı (RankNet): aynı nesilden rastgele çiftler `(a, b)`, `L = BCE(σ(s_a − s_b), [rank_a > rank_b])`.
- **Veri:** son 30 neslin tüm bireyleri (kayan pencere). Her 10 nesilde bir yeniden eğitim (Node/Python hattında); tarayıcı demosunda önceden eğitilmiş model.
- Not: fitness beyne de bağlıdır; morfoloji yalnız kısmi bilgi taşır. Bu yüzden hedef "bu gövde, o neslin beyinleriyle ne kadar iyi gitti"dir. Bu sınırlama raporlarda açıkça yazılır.

## 4. Ön eleme kullanımı

```
1. Üreme operatörleriyle 4N aday üret.
2. GCN ile her adayın skoru.
3. En yüksek skorlu 0.8N aday + kalanlardan rastgele 0.2N aday → N birey simüle edilir.
```

Rastgele %20, modelin kör noktalarını keşfeder ve eğitim verisini çeşitlendirir.

## 5. Güvenlik kapısı

- Her nesil, simüle edilen bireylerin GCN skorları ile gerçek rankları arasında **Spearman ρ** hesaplanır ve loglanır.
- Son 3 neslin ortalama ρ'su < 0.3 ise surrogate kapanır (seçim tamamen rastgele N aday) ve bir sonraki yeniden eğitime kadar kapalı kalır.
- HUD inceleyicisinde ρ eğrisi gösterilir.

## 6. Doğrulama (Faz 6 kapısı)

- Tutulan (held-out) nesillerde ortalama Spearman ρ ≥ 0.3.
- E4: surrogate açık/kapalı, aynı simülasyon bütçesiyle; surrogate açıkken belirli bir mesafe eşiğine ulaşmak için gereken simülasyon sayısı daha az.
