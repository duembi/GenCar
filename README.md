# EvoDrive AI (GenCar)

Tarayıcıda çalışan, **beden ve beynin birlikte evrimleştiği**, kendi arızalarını tahmin edip ona göre sürüş yapan 2D araç ajanları için bir yapay zekâ deney platformu.

## Hızlı Başlangıç (Faz 0)

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm lab hello --seed 7
```

Kurulum ayrıntıları için [docs/notes/00-setup.md](docs/notes/00-setup.md), faz ilerleyişi için [plan/PROGRESS.md](plan/PROGRESS.md) dosyasına bakın.

---

## Ajan için başlangıç talimatı

Antigravity'ye ilk mesaj olarak şunu ver:

> Bu repodaki `AGENTS.md` dosyasını ve `docs/` klasörünü baştan sona oku. Sonra `plan/ROADMAP.md` dosyasını oku ve yalnızca `plan/phase-00.md` dosyasındaki işleri yap. Faz 0'ın kabul testleri geçmeden Faz 1'e geçme. Her fazın sonunda `plan/PROGRESS.md` dosyasını güncelle ve bana bir özet ver.

Sonraki her faz için:

> `plan/phase-NN.md` dosyasını uygula. `AGENTS.md` kurallarına uy. Faz bitince kabul testlerinin çıktısını ve `PROGRESS.md` güncellemesini göster.

`AGENTS.md` dosyasını Antigravity'nin çalışma alanı kuralı (workspace rule) olarak da ekle; böylece her oturumda otomatik okunur.

**Skill'ler:** `.agents/skills/` altındaki 9 proje skill'i klasörü açınca hazırdır. Dış skill'leri faz geldikçe kur: `powershell -ExecutionPolicy Bypass -File scripts\install-skills.ps1 -Phase 0` (ayrıntı: `SKILLS.md`).

---

## Doküman haritası

| Dosya | İçerik | Ne zaman okunur |
| --- | --- | --- |
| `AGENTS.md` | Ajanın asla çiğneyemeyeceği kurallar ve çalışma biçimi | Her oturumun başında |
| `docs/00-vision.md` | Vizyon, kapsam, kapsam dışı, başarı tanımı | Bir kez, başta |
| `docs/01-architecture.md` | Paketler, veri akışı, thread modeli, teknoloji yığını | Her faz öncesi |
| `docs/02-sim-core.md` | Pist, araç dünyası, fizik parametreleri, sensörler, elenme | Faz 0–1, 4–5 |
| `docs/03-genome.md` | Genom şeması, kodlama, mutasyon, geçerlilik, çağ genleri | Faz 1–3 |
| `docs/04-evolution.md` | Baseline GA, NEAT, türleşme, yenilik koruması, fitness | Faz 2–3 |
| `docs/05-powertrain-aero.md` | Parametrik güç ünitesi, 5 ön ayar, Newtoncu aero, rüzgâr | Faz 4 |
| `docs/06-wear-pdm.md` | Gizli sağlık, Miner kuralı, sensörler, hazard modeli | Faz 5 |
| `docs/07-gcn-surrogate.md` | Morfoloji grafı, GCN, sıralama kaybı, ön eleme | Faz 6 |
| `docs/08-viz-ux.md` | PixiJS sahnesi, kamera, HUD, inceleyici, çağ görselleri | Faz 2, 7 |
| `docs/09-research-tracks.md` | R1–R6 araştırma kolları, Gym arayüzü, Python köprüsü | Faz 8+ |
| `docs/10-experiments.md` | E1–E5 deneyleri, tohumlar, metrikler, raporlama | Her faz kapısında |
| `docs/11-data-formats.md` | Genom JSON, log JSONL, snapshot tamponu, Worker mesajları | Faz 0'dan itibaren |
| `docs/12-testing.md` | Test stratejisi, altın tohum testleri, invaryantlar, CI | Faz 0'dan itibaren |
| `docs/DECISIONS.md` | Mimari karar kayıtları (ADR) | Bir karar değişeceğinde |
| `docs/GLOSSARY.md` | Türkçe–İngilizce terimler ve kod adları | Gerektiğinde |
| `plan/ROADMAP.md` | Faz sırası, bağımlılıklar, çıkış kapıları | Her faz başında |
| `plan/phase-00.md` … `phase-08.md` | Her fazın görev listesi ve kabul testleri | İlgili fazda |
| `plan/PROGRESS.md` | Ajanın güncellediği ilerleme günlüğü | Her faz sonunda |
| `plan/MODELS.md` | Faz başına önerilen Antigravity modeli ve kapı inceleme istemi | Her faz başında |
| `SKILLS.md` | Proje skill'leri ve kurulması önerilen dış skill'ler | Kurulumda ve her faz başında |
| `.agents/skills/` | 9 proje skill'i (Antigravity otomatik bulur) | Otomatik |
| `scripts/install-skills.ps1` | Faza göre dış skill kurulum betiği | Faz başlarında |

---

## Projenin özeti

| | |
| --- | --- |
| Problem 1 | Beden + beyin eşevrimi (polar gövde GA → NEAT, türleşme, yenilik koruması) |
| Problem 2 | Sansürlü veriyle kestirimci bakım (gizli sağlık, hazard modeli) |
| Problem 3 | Kapalı döngü karar verme (arıza tahmini kontrolcüye giriyor; ablasyonla ölçülüyor) |
| Problem 4 | GNN destekli evrim (GCN surrogate ile aday ön eleme) |
| Araştırma kolları | R1 NEAT vs PPO · R2 evrim + yaşam boyu öğrenme · R3 GNN kontrolcü · R4 MAP-Elites · R5 açık uçlu pist evrimi · R6 güvenli RL + kestirimci bakım |
| Teknoloji | TypeScript (strict), pnpm monorepo, Vite, React (yalnız HUD), PixiJS v8, Planck.js, Web Workers, Node; Python, PyTorch, PyTorch Geometric, Gymnasium, ONNX Runtime Web |
| Hedef | Portföy / staj + kişisel öğrenme |
