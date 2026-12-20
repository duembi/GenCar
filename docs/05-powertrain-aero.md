# 05 — Güç ünitesi, aerodinamik ve rüzgâr

Bu modeller **oyuncak ama tutarlıdır**: gerçek araç verisi iddiası yoktur, ama enerji korunur, birimler SI'dır ve davranışlar doğru yöndedir. Sayısal değerler Faz 4'te kalibre edilir; aşağıdakiler başlangıç değerleridir.

## 1. Tek parametrik güç ünitesi modeli

Beş ön ayar aynı modelin parametre setleridir. Kod tek bir `Powertrain` sınıfıdır; ön ayarlar `config/powertrain.default.json` içindedir.

### 1.1 Durum

`energyJ` (ana kaynak), `batteryJ` (hibrit/EV), `fuelMassKg`, `tempC`, `lagState` (turbo gecikmesi filtresi).

### 1.2 Tork

```
ω_motor = |ω_wheel| · gearRatio
τ_avail = curve(ω_motor) · derate(T) · lag
τ_wheel = throttle · τ_avail · gearRatio
```

- `curve` tipleri: `ice_peaky` (tepe %60 ω_max'ta), `ice_flat` (dizel: düşük devirde düz, %50 sonrası düşer), `ev` (ω_base = 0.4·ω_max'a kadar sabit tork, sonra sabit güç).
- Toplam tork sürülen tekerlere dağıtılır; eylem slotu 1 ön/arka oranını belirler (tekerler şasi yerel x'ine göre ön/arka sayılır).
- Fren (throttle < 0): teker hızına zıt tork; EV ve hibritte rejeneratif.

### 1.3 Enerji

```
P_wheel = Σ τ_i · ω_i
P_wheel > 0:  E -= (P_wheel / η + P_idle) · dt
P_wheel < 0 (rejen): batteryJ += |P_wheel| · η_regen · dt   (kapasiteye kadar)
```

Benzin, dizel ve LPG'de harcanan enerjiyle orantılı olarak yakıt kütlesi azalır ve gövde kütlesi güncellenir (her 30 adımda bir; `MassData` yeniden ayarlanır).

### 1.4 Termal model (toplu)

```
dT/dt = ( k_heat · P_loss − k_cool · (T − T_amb) · (1 + 0.05·|v|) ) / C_th
P_loss = P_wheel · (1/η − 1)
```

`T > T_crit` ise tork `T_crit + 20 °C`'de %50'ye inecek şekilde doğrusal düşürülür. Sıcaklık aşınma modeline girer (`docs/06-wear-pdm.md`).

### 1.5 Ön ayarlar (başlangıç değerleri)

| Ön ayar | Ünite kütlesi (kg) | Eğri | τ_peak (N·m) | ω_max (rad/s) | η | Enerji (kJ) | Depo / batarya | Rejen η | P_idle (kW) | Özel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Benzin | 60 | ice_peaky | 120 | 60 | 0.30 | 500 | 30 kg yakıt (azalır) | — | 0.5 | Yüksek devirde hızlı ısınma |
| Dizel | 90 | ice_flat | 180 | 40 | 0.38 | 400 | 35 kg yakıt (azalır) | — | 0.5 | Turbo gecikmesi τ = 0.5 s; titreşim çarpanı 1.5 |
| LPG | 65 | ice_peaky | 110 | 60 | 0.29 | 520 | 25 kg yakıt (azalır) + 20 kg tank kabuğu, şasinin arka yarısında | — | 0.5 | Isı üretimi ×1.2 |
| EV | 40 | ev | 200 | 70 | 0.85 | 176 | 120 kg batarya, şasi tabanında | 0.6 | 0 | Düşük ağırlık merkezi |
| Hibrit | 40 + 60 | ev + ice_peaky | 150 + 120 | 65 | 0.85 / 0.30 | 60 (batarya) + 330 (yakıt) | 50 kg batarya + 20 kg yakıt | 0.5 | 0.3 | EMS eylemi (slot 3) elektrik payını belirler |

Hedef: her ön ayarda **tekere ulaşan** enerji ~150 kJ olsun (η × enerji). `ptTankScale` geni enerji ve depo/batarya kütlesini birlikte 0.6–1.4 ölçekler; `ptGearRatio` tork-hız takasını yapar.

**Kalibrasyon görevi (Faz 4):** Auto kontrolcü ile orta karmaşıklıkta rastgele 100 araç koşturulur; ortanca araç enerjisi pistin 1500–2500 m aralığında bitecek şekilde enerji değerleri tek bir ortak katsayıyla ölçeklenir. Ön ayarlar arası oranlar korunur.

Faz 1–3'te güç ünitesi kapalıdır: tork `docs/02-sim-core.md` §4 formülüyle verilir, enerji sınırı yoktur.

## 2. Aerodinamik — Newtoncu panel modeli

### 2.1 Kuvvet

Aracın dış çevresi (şasi kabuğunun 8 kenarı + primitiflerin dış kenarları + kanatçık) panellere ayrılır. Her panel `i` için uzunluk `L_i`, dış normal `n̂_i`, orta nokta `p_i`:

```
v_rel = v_point(p_i) − v_wind(p_i, t)
c_i   = max(0, n̂_i · v̂_rel)              # panel akışa bakıyor mu (aracın hareket yönüne dönük yüz)
F_i   = −½ · ρ · C_p · L_i · c_i² · |v_rel|² · n̂_i
```

`F_i` panel orta noktasına uygulanır (`applyForce`); tork kendiliğinden oluşur. Drag ve downforce, `F_i`'nin yatay ve dikey bileşenleridir; ayrıca katsayı yoktur.

- `ρ`: Dünya 1.2, Mars 0.02, Ay 0 kg/m³.
- `C_p`: 1.0 (kalibre edilebilir).
- Kanatçık iki yüzlü tek panel olarak işlenir.

### 2.2 Örtülüm

Akışa bakan bir panelin önü başka bir panelle kapalıysa kuvvet uygulanmaz: panel orta noktasından akışın geldiği yöne (`+v̂_rel`) 3 m'lik ışın aynı aracın diğer panelleriyle kesişim testi yapar (araç başına ≤ 16 panel, O(16²)).

### 2.3 Frekans

Aero kuvvetleri 20 Hz'de hesaplanır (kontrolle aynı), arada sabit tutulur.

### 2.4 Doğrulama

- Aynı kütle ve tekerlerle kama burunlu araç, kutu burunlu araçtan 20 m/s karşı rüzgârda daha az geri çekme kuvveti görür.
- Ters çevrilmiş kanatçık (negatif hücum açısı) pozitif downforce üretir.
- Sıfır bağıl hızda kuvvet sıfırdır.

## 3. Rüzgâr

```
v_wind(x, t) = A(d(x)) · ( n1(x/200 + t/20),  0.2 · n2(x/80 + t/7) )
A(d) = 15 · d  m/s
```

`n1`, `n2`: `wind` akışından tohumlanmış 1D değer gürültüsü (value noise, [-1, 1]). Tüm araçlar aynı rüzgâr alanını görür. Rüzgâr, görselde akış çizgileriyle gösterilir (`docs/08-viz-ux.md`).
