---
name: rl-env-bridge-ppo
description: Builds the EvoDrive reinforcement learning stack — the Node vectorized env-server with a length-prefixed MessagePack stdio protocol, the Gymnasium VectorEnv wrapper in Python, a CleanRL-style PPO, PPO-Lagrangian for constrained runs and a debugging checklist. Use for Faz 8 work and research tracks R1, R2, R3 and R6.
---

# RL köprüsü ve PPO

Spesifikasyon: `docs/09-research-tracks.md` §0, R1, R2, R3, R6.

## env-server (Node)

- Python, Node'u alt süreç olarak başlatır; stdin/stdout ikili kanal. **stdout'a log yazma** (protokolü bozar); loglar stderr'e.
- Çerçeve: `u32 LE uzunluk` + MessagePack. Diziler `bin` alanı olarak ham `Float32Array` baytları (LE), şekil ayrı alanda.
- Ortamlar `worker_threads` ile bölünür; `step` mesajı tüm ortamların eylemini taşır, cevap tüm ortamların sonucunu. Ortam başına mesaj yok.
- Otomatik reset Gymnasium vektör kuralıyla: biten ortamın son gözlemi `info.final_obs`, dönen `obs` yeni bölümün ilk gözlemi.
- Determinizm: ortam `i`'nin bölüm `k`'sının tohumu `hash(seed, "env", i, k)`.

## Python sarmalayıcı

- `EvoDriveVecEnv(gymnasium.vector.VectorEnv)`: `observation_space`, `action_space`, `single_*` alanları; `close()` alt süreci kapatır; alt süreç ölürse açık hata.
- Gymnasium vektör ortam API sürümüne (autoreset modu) dikkat et; kurulu sürümün dokümanına göre `final_obs` alanını ayarla.
- Doğrulama: aynı politika + aynı tohum ile env-server'daki bölüm mesafesi `apps/lab` ile aynı olmalı.

## PPO (CleanRL tarzı, tek dosya)

Varsayılanlar `docs/09-research-tracks.md` §0.3. Uygulama notları:
- Gözlem normalleştirme (koşan ortalama/varyans) ve ödül normalleştirme (getiri std'si) — istatistikler politika ile birlikte kaydedilir ve ONNX'e gömülür.
- Eylem: Gauss politika, `tanh` sıkıştırma **yok**; ortam [-1,1]'e kırpar (CleanRL sürekli PPO'su gibi). Log-olasılık kırpılmamış örnekten.
- GAE'de `truncated` bölümlerde bootstrap için `final_obs` değerini kullan; `terminated`'da kullanma.

## PPO-Lagrangian (R6)

- İkinci kritik: maliyet değeri `V_c`. Avantaj: `A = A_r − λ · A_c`, sonra normalize.
- λ güncelleme (her iterasyon): `λ ← max(0, λ + lr_λ · (J_c − d))`, `J_c` = bölüm başına ortalama toplam maliyet.
- λ, `J_c` ve kısıt ihlal oranı her iterasyon loglanır.

## Hata ayıklama kontrol listesi

| Belirti | Bak |
| --- | --- |
| Getiri artmıyor | Düz pist akıl sağlığı testi; ödül ölçeği (Δx/adım çok küçükse normalleştirme açık mı); eylem slot maskesi |
| KL patlıyor | Öğrenme oranı, minibatch boyutu, avantaj normalizasyonu |
| Entropi hızla çöküyor | Başlangıç log-std, ent katsayısı, ödülde istismar edilebilen bir kısa yol (ör. yerinde titreyerek ilerleme) |
| Ajan "hile" yapıyor | Bölümü video/Zaman Makinesi ile izle; ödül yalnız ileri ilerleme mi? |
| Verim düşük | Mesaj başına ortam sayısı, MessagePack yerine ham tampon, Worker sayısı; profil al |

Her RL koşusu: öğrenme eğrisi + entropi + KL + clip oranı + açıklanan varyans grafikleri rapora girer.
