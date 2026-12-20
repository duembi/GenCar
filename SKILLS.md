# Skill'ler

Antigravity, çalışma alanındaki `.agents/skills/<ad>/SKILL.md` dosyalarını otomatik bulur; her turda yalnız ad ve açıklamaları görür, ilgili olanı açıp okur. Bir skill'i elle çağırmak için sohbette `/<skill-adı>` yazılır.

## 1. Bu repoyla gelen proje skill'leri (`.agents/skills/`)

Bunlar bu proje için yazıldı; `docs/` dosyalarındaki kararları uygulanabilir adımlara çevirir.

| Skill | Ne zaman | Faz |
| --- | --- | --- |
| `evodrive-phase-workflow` | Bir fazı baştan sona yürütürken (plan → uygulama → kapı → PROGRESS) | Hepsi |
| `evodrive-determinism` | `sim-core`/`evo`/`ml` kodu yazarken; aynı tohum farklı sonuç verdiğinde | 0+ |
| `planck-vehicle-physics` | Pist, şasi, teker, süspansiyon, motor, kuvvet, kırılma | 1, 3, 4, 5 |
| `neat-implementation` | NEAT, türleşme, crossover, XOR testi | 3 |
| `evodrive-pixi-render` | Sahne, kamera, HUD, efektler, FPS | 2, 7 |
| `survival-hazard-pdm` | Sansürlü veri, hazard modeli, C-index, E3 | 5 |
| `onnx-export-parity` | Python modelini tarayıcıya/Node'a taşırken | 5, 6, 8 |
| `experiment-report` | Deney koşturma, istatistik, rapor | 2+ |
| `rl-env-bridge-ppo` | env-server, Gymnasium sarmalayıcı, PPO, PPO-Lagrangian | 8 |

## 2. Kurulması önerilen dış skill'ler

Bunlar zip'e konmadı: hacimli ve güncel tutulmaları gerekiyor (özellikle PixiJS'in 60+ dosyalık resmi seti). Kurulum `skills` CLI ile yapılır; `-a antigravity` bayrağı skill'i projedeki `.agents/skills/` klasörüne koyar. Komutlar `scripts/install-skills.ps1` içinde de var.

**Kurmadan önce:** dış skill'ler betik (script) içerebilir. Her birinin `SKILL.md` ve `scripts/` klasörünü bir kez oku. Hepsini en başta kurma; fazı gelince kur. Çok sayıda ilgisiz skill, ajanın doğru olanı seçmesini zorlaştırır.

| Skill | Kaynak · lisans | Neden | Ne zaman |
| --- | --- | --- | --- |
| `pixijs` | [pixijs/pixijs-skills](https://github.com/pixijs/pixijs-skills) · MIT (resmi) | PixiJS v8 API'sini doğru kullanmak (v7 alışkanlıklarını önler) | Faz 2 |
| Superpowers (TDD, systematic-debugging, verification-before-completion, writing-plans …) | [obra/superpowers](https://github.com/obra/superpowers) · MIT | Test önce yazma, kök neden ayıklama, "bitti demeden önce doğrula" disiplini | Faz 0 |
| `scikit-survival` | [K-Dense-AI/scientific-agent-skills](https://github.com/K-Dense-AI/scientific-agent-skills) · MIT | Sansürlü veride sızıntısız ön işleme, C-index, IBS | Faz 5 |
| `torch-geometric` | aynı depo | PyG ile GCN/GraphSAGE, mesaj geçişi | Faz 6, R3 |
| `stable-baselines3` | aynı depo | Kendi PPO'nu SB3 PPO ile çapraz kontrol etmek; Gymnasium özel ortam kontrolleri | Faz 8 |
| `statistical-analysis` | aynı depo | Test seçimi, etki büyüklüğü, raporlama | Faz 2+ |
| `scientific-visualization` | aynı depo | Yayın kalitesinde grafik | Faz 2+ |
| `pymoo` | aynı depo | NSGA-II (opsiyonel çok amaçlı fitness) | Faz 4 (opsiyonel) |
| `camera-systems`, `performance-optimization` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) · Apache-2.0 | Kamera takibi ve profil disiplini. Örnekleri Godot/Unity odaklı; projeye özel kurallar `evodrive-pixi-render`'da | Faz 7 (opsiyonel) |

### Superpowers ile çakışma

Superpowers'ın `brainstorming` ve `writing-plans` skill'leri kendi plan dosyalarını üretmek isteyebilir. Bu projede plan zaten `plan/` altında. Ajan için kural (`AGENTS.md` §7): plan yazma skill'leri yalnız fazın **uygulama planını** (adımlar, dosyalar) üretmek için kullanılır; `plan/phase-NN.md` ve `docs/` değiştirilmez, kapsam genişletilmez.

## 3. Global mi, proje mi?

- Proje skill'leri (bu repodakiler ve yukarıdaki `-a antigravity` kurulumları) `.agents/skills/` altında, git'e girer.
- Antigravity global skill klasörü `~/.gemini/config/skills/` (Windows'ta `C:\Users\<kullanıcı>\.gemini\config\skills\`). Superpowers gibi her projede işine yarayacakları oraya kurabilirsin.
