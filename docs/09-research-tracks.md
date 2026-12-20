# 09 — Araştırma kolları (Faz 8+)

Faz 0–7 tamamlandığında platform hazırdır. Bu kollar aynı `sim-core` üzerinde çalışır. Her kolun çıktısı `reports/R{n}/README.md` içinde: soru, yöntem, konfigürasyon, grafikler, sonuç, sınırlamalar.

Önerilen sıra: **R4 → R1 → R6 → R3 → R2 → R5.**

---

## 0. Ortak altyapı

### 0.1 Gymnasium ortamı

- **Bölüm (episode):** bir aracın doğumundan elenme / bitiş / zaman aşımına kadar.
- **Morfoloji:** ortam oluşturulurken verilir (`genomes` listesi); her ortam örneği listeden birini kullanır.
- **Gözlem:** `Box(-1, 1, (20,), float32)` — `docs/02-sim-core.md` §6.
- **Eylem:** `Box(-1, 1, (5,), float32)`; kilitli slotlar yok sayılır. (R3'te teker başına eylem için ayrı düzen, §R3.)
- **Adım:** bir kontrol adımı = 3 fizik adımı (20 Hz).
- **Ödül:** `r_t = Δx_t` (bu adımdaki ilerleme, m) + bitişte `+ (90 − süre)`; `flipped` / `fell` elenmede `−5`.
- **Maliyet (R6):** `c_t = P5_t` (dondurulmuş hazard modeli) veya arıza olayında 1.
- **`terminated`:** elenme veya bitiş. **`truncated`:** 90 s zaman sınırı.

### 0.2 `apps/env-server` (Node) ve Python köprüsü

- Python, Node sürecini alt süreç olarak başlatır: `node apps/env-server/dist/main.js`.
- İletişim stdio üzerinden: her mesaj `u32` uzunluk öneki + MessagePack gövde; diziler ham `Float32Array` baytları olarak.
- Komutlar:

| Komut | Girdi | Çıktı |
| --- | --- | --- |
| `init` | `num_envs`, `track_ids`, `genomes`, `seed`, `config` | `obs_dim`, `act_dim`, `act_mask` |
| `reset` | — | `obs [n, obs_dim]` |
| `step` | `actions [n, act_dim]` | `obs`, `reward [n]`, `cost [n]`, `terminated [n]`, `truncated [n]`, `info` (elenme sebebi, mesafe) |
| `close` | — | — |

- Otomatik reset: biten ortam aynı adımda sıfırlanır; son gözlem `info.final_obs` içinde döner (Gymnasium vektör ortamı kuralı).
- Ortamlar env-server içinde `worker_threads` ile çekirdeklere bölünür.
- **Verim hedefi:** 8 çekirdekte, 64 ortamla ≥ 20 000 kontrol adımı/s (ölçülüp raporlanır; tutmazsa darboğaz analizi yazılır).
- Python tarafı: `evodrive.env.EvoDriveVecEnv(gymnasium.vector.VectorEnv)`.

### 0.3 PPO

CleanRL'in sürekli eylem PPO'su tarzında tek dosya (`python/evodrive/rl/ppo.py`).

| Hiperparametre | Varsayılan |
| --- | --- |
| Ağ | Aktör ve kritik ayrı, MLP 64×64 tanh |
| Öğrenme oranı | 3e-4 (doğrusal azalan) |
| `num_envs` × `num_steps` | 64 × 256 |
| γ, λ (GAE) | 0.99, 0.95 |
| Epoch / minibatch | 10 / 32 |
| Clip | 0.2 |
| Entropi katsayısı | 0.0 |
| Değer kaybı katsayısı | 0.5 |
| Maks gradyan normu | 0.5 |
| Gözlem / ödül normalleştirme | açık |
| Toplam adım (R1) | 5 M kontrol adımı / koşu |

Loglanır: bölüm getirisi, mesafe, entropi, yaklaşık KL, clip oranı, açıklanan varyans. **Akıl sağlığı testi:** düz pistte (zorluk 0) PPO 200k adımda auto kontrolcünün mesafesini geçmeli; geçmeden asıl deneye başlanmaz.

Eğitilen politika ONNX'e aktarılır (gözlem normalleştirme istatistikleri dahil) ve tarayıcıda `OnnxPolicyController` ile çalışır.

---

## R4 · MAP-Elites

- **Soru:** Tek en iyi araç yerine çeşitli yüksek kaliteli tasarımlardan oluşan bir arşiv, yeni pistlere uyumda daha faydalı mı?
- **Yöntem:** `docs/04-evolution.md` §7. Beyinler NEAT ile birlikte (birey = morfoloji + beyin). Bütçe 200 000 değerlendirme.
- **Karşılaştırma:** Aynı bütçeyle NEAT (Faz 3 kurulumu).
- **Ölçütler:** QD-score, kapsama, en iyi fitness; **uyum testi:** arşivdeki tüm elitler gizli pistlerde değerlendirilir; "arşivin en iyisi" vs "NEAT şampiyonu"nun gizli pist mesafesi.
- **Görsel:** inceleyicide 20×20 ısı haritası; hücreye tıklayınca o araç piste çıkar.

## R1 · NEAT vs PPO

- **Soru:** Sabit gövdelerde evrimle mi gradyanla mı daha iyi kontrolcü bulunur, hangisi örnek verimli?
- **Kurulum:** Faz 3 koşusundan 5 farklı şampiyon morfoloji (farklı tür ve teker sayısı). Her morfoloji için:
  - NEAT: yalnız beyin evrimi (morfoloji dondurulmuş), popülasyon 100.
  - PPO: §0.3.
  - Bütçe: her ikisi için 5 M kontrol adımı.
- **Tohum:** her morfoloji × yöntem için 5 tohum.
- **Ölçütler:** kontrol adımı başına en iyi mesafe eğrisi; nihai mesafe; duvar saati; gizli pistlere genelleme.
- **Görsel:** Zaman Makinesi'nde "NEAT vs PPO" yarışı.

## R6 · Güvenli RL + kestirimci bakım

- **Soru:** Arıza riskini kısıt olarak alan politika, risk cezalı politikadan daha iyi bir mesafe–arıza dengesi bulur mu?
- **Kurulum:** R1'in 5 morfolojisi. Dondurulmuş hazard modeli (`hazard_vN.onnx`); gözlem kanalı 18 = P5.
- **Kollar:**
  - Kısıtsız PPO.
  - Sabit cezalı PPO: `r − β·c`, β ∈ {0.1, 1, 10}.
  - Lagrange PPO (PPO-Lag): `max E[R]` s.t. `E[Σ c] ≤ d`; λ her güncellemede kısıt ihlaliyle gradyan yükselişi (lr 0.05), λ ≥ 0. d ∈ {2, 5, 10}.
- **Ölçütler:** mesafe × `mechanical` elenme oranı Pareto cephesi; kısıt ihlal oranı.
- **Neden özgün:** Faz 5'in tahmin modelini RL'nin güvenlik kısıtına bağlar.

## R3 · GNN kontrolcü

- **Soru:** Farklı teker sayılı ve farklı gövdeli araçları tek bir paylaşılan politika sürebilir mi, görülmemiş gövdelere sıfır atışla aktarılabilir mi?
- **Graf:** düğümler = şasi merkezi + tekerler + iticiler (maks 16 düğüm, maske ile dolgu). Düğüm gözlemi = global gözlem (20) ⊕ yerel (teker teması, teker açısal hızı, süspansiyon sıkışması, düğüm tipi).
- **Politika:** 3 tur mesaj geçişi (paylaşılan ağırlık, GraphSAGE-ortalama), her teker düğümü kendi torkunu, merkez düğüm denge torkunu üretir. Kritik: düğüm ortalaması üzerinden MLP.
- **Eylem düzeni:** `[denge, tork_teker_0..3, itici_0..1]` (7), maskeli.
- **Eğitim:** 50 farklı morfoloji (1–4 teker) üzerinde PPO, ortamlar morfolojiler arasında karışık. **Test:** 20 tutulan morfoloji.
- **Karşılaştırma:** aynı veriyle maskeli MLP politika; ve her test morfolojisi için tek başına eğitilmiş uzman PPO (üst sınır).
- **Ölçüt:** tutulan morfolojilerde mesafe / uzman mesafesi oranı.
- **ONNX:** sabit 16 düğüm + maske ile dışa aktarım.

## R2 · Evrim + yaşam boyu öğrenme

- **Soru:** Gövdeyi evrim, beyni öğrenme bulursa daha iyi gövdeler ortaya çıkar mı (Baldwin etkisi)?
- **Kollar:**
  - Darwinci: Faz 3 NEAT (öğrenme yok).
  - Baldwinci: her yeni morfoloji için kısa PPO (100k adım) sıfırdan; fitness = öğrenme sonrası mesafe; ağırlıklar kalıtılmaz.
  - Lamarkçı: çocuk, ebeveynin eğitilmiş ağırlıklarından başlar.
- **Ölçek (başlangıç):** dış popülasyon 16, 20 nesil, iç döngü 100k adım ≈ 32 M adım / koşu. Sonuç umut vericiyse büyütülür.
- **Ölçütler:** aynı toplam adım bütçesinde en iyi mesafe; bulunan morfolojilerin çeşitliliği (d_morph); morfoloji "öğrenilebilirliği" (öğrenme eğrisinin eğimi).
- **Uyarı:** en pahalı kol; çok çekirdekli makine veya bulut gerekebilir.

## R5 · Açık uçlu pist evrimi (POET tarzı)

- **Soru:** Pistler ve araçlar birlikte evrilirse, doğrudan optimizasyonla çözülemeyen zor pistler çözülebilir mi?
- **Ortam parametreleri:** zorluk ölçekleri (σ, θ_max), özel parça olasılığı, rüzgâr genliği, yerçekimi.
- **Döngü:** en fazla 10 aktif (pist, araç) çifti. Her 20 iterasyonda pist mutasyonu; yeni pist yalnız **minimal kriteri** geçerse kabul: mevcut en iyi aracın mesafesi pistin %20–%80'i (ne çok kolay ne imkânsız), ve yenilik (parametre uzayında en yakın 5 komşuya ortalama uzaklık) eşiğin üstünde. Her 25 iterasyonda aktarım denemesi: her pist için diğer çiftlerin araçları denenir, daha iyiyse yer değiştirir. Araç optimizasyonu: NEAT (çift başına küçük popülasyon, 32).
- **Değerlendirme:** önceden tanımlı 5 zor pist; POET'in bulduğu araçlar vs bu pistlerde doğrudan NEAT ile aynı bütçede bulunanlar.
- **Ölçüt:** çözülen zor pist sayısı (pist sonuna ulaşma).

---

## Kaynaklar

- Schulman ve ark. (2017), *Proximal Policy Optimization Algorithms*.
- Wang ve ark. (2018), *NerveNet: Learning Structured Policy with Graph Neural Networks*, ICLR.
- Mouret ve Clune (2015), *Illuminating search spaces by mapping elites*.
- Wang ve ark. (2019), *Paired Open-Ended Trailblazer (POET)*.
- Gupta ve ark. (2021), *Embodied intelligence via learning and evolution*, Nature Communications.
- Ray, Achiam ve Amodei (2019), *Benchmarking Safe Exploration in Deep Reinforcement Learning*.
- Huang, CleanRL: tek dosyalık RL uygulamaları (PPO referansı).
