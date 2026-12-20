# 01 — Mimari

## 1. Repo yapısı

```
GenCar/
├─ AGENTS.md
├─ README.md
├─ package.json                # pnpm workspace kökü
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ config/                     # tipli varsayılan konfigürasyonlar (JSON + TS tipleri)
│  ├─ sim.default.json
│  ├─ evo.default.json
│  ├─ pdm.default.json
│  └─ experiments/             # E1..E5, R1..R6 konfigürasyonları
├─ packages/
│  ├─ sim-core/                # saf, deterministik simülasyon
│  ├─ evo/                     # genom, GA, NEAT, türleşme, MAP-Elites
│  ├─ ml/                      # GCN ileri geçişi, hazard çıkarımı, ONNX yükleyici
│  ├─ runner/                  # Worker havuzu, nesil döngüsü, hız modları
│  └─ shared/                  # tipler, sabitler, mesaj protokolleri
├─ apps/
│  ├─ web/                     # Vite + PixiJS + React HUD
│  ├─ lab/                     # Node headless CLI (deneyler)
│  └─ env-server/              # Node vektörize Gym ortam sunucusu (Faz 8)
├─ python/
│  ├─ pyproject.toml           # uv
│  ├─ evodrive/                # bridge, gym env, eğitim, analiz
│  └─ notebooks/
├─ tests/golden/               # altın tohum beklenen sonuçları
├─ reports/                    # deney çıktıları (grafik + markdown)
├─ docs/
└─ plan/
```

## 2. Paketler ve sorumluluklar

| Paket | Sorumluluk | Çalıştığı yer | İç bağımlılık |
| --- | --- | --- | --- |
| `shared` | Ortak tipler, birimler, mesaj şemaları | Her yer | — |
| `sim-core` | Pist üretimi, araç kurulumu (genom → Planck gövdeleri), fizik adımı, aero, güç ünitesi, aşınma, sensörler, elenme | Worker, Node | `shared` |
| `evo` | Genom şeması, rastgele üretim, mutasyon, crossover, baseline GA, NEAT, türleşme, yenilik koruması, MAP-Elites | Worker, Node | `sim-core` (yalnız tipler), `shared` |
| `ml` | NEAT ağı ileri geçişi, GCN ileri geçişi, hazard modeli çıkarımı (ONNX Runtime Web/Node), özellik çıkarımı | Worker, Node | `evo`, `sim-core`, `shared` |
| `runner` | Worker havuzu, iş dağıtımı, nesil döngüsü, model sürümü dağıtımı, snapshot toplama | Tarayıcı | hepsi |
| `apps/web` | PixiJS sahnesi, kamera, efektler, HUD, inceleyici, IndexedDB | Ana thread | `runner`, `shared` |
| `apps/lab` | Deney CLI'ı, JSONL log, tohum taraması, rapor üretimi | Node | `sim-core`, `evo`, `ml` |
| `apps/env-server` | Gymnasium uyumlu vektörize ortam, stdio üzerinden ikili protokol | Node | `sim-core`, `ml` |
| `python/evodrive` | Hazard ve GCN eğitimi, PPO, analiz, ONNX dışa aktarımı | Python | — |

Bağımlılık yönü tek yönlüdür; ters import `AGENTS.md` kuralıyla yasaktır. Bunu `eslint-plugin-boundaries` veya `dependency-cruiser` ile CI'da zorla.

## 3. Thread modeli (tarayıcı)

```
Ana thread (apps/web)
  ├─ PixiJS render döngüsü (requestAnimationFrame)
  ├─ React HUD (yalnız düşük frekanslı istatistik)
  └─ runner (koordinatör)
        │ postMessage (genom + tohum, komutlar)
        ▼
  Sim Worker × k   (k = min(navigator.hardwareConcurrency - 1, 8))
        │ her Worker kendi araç alt kümesini simüle eder
        │ her araç kendi planck.World'ünde
        ▼ transferable Float32Array snapshot (yalnız istenen araçlar)
  Ana thread → PixiJS

  Eğitim Worker × 1 (Faz 5+)
        ├─ nesil sonu sensör pencerelerini alır
        └─ ONNX modelini yükler / tarayıcı içi ince ayar (opsiyonel)
```

- **Adım bütçesi:** Sim Worker'lar kendi hızlarında ilerler; ana thread her karede son snapshot'ı çizer. Hız modu, Worker'ın kare başına attığı fizik adımı sayısıdır (1x = 1, 5x = 5, 20x = 20, "çizme" = sınırsız, snapshot gönderilmez).
- **Senkronizasyon:** Nesil sonu bir bariyerdir: tüm Worker'lar "nesil bitti" + sonuç listesi gönderir, runner seçilim yapar, yeni genomları dağıtır.
- **Snapshot:** Varsayılan `postMessage` + transferable. `SharedArrayBuffer` yalnız ölçüm ihtiyaç gösterirse (COOP/COEP başlıkları gerekir; host seçimi buna uygun olmalı).

## 4. Node ve Python hattı

- `apps/lab`: aynı `sim-core` + `evo` + `ml` kodunu `worker_threads` ile çalıştırır. Render yok. Çıktı: `runs/<deney>/<tohum>/generations.jsonl`, `failures.jsonl`, `windows.npz` (Python için).
- `python/evodrive`: logları okur, hazard modelini ve GCN'i eğitir, ONNX'e dışa aktarır (`models/*.onnx`). Bu dosyalar `apps/web` ve `apps/lab` tarafından yüklenir.
- `apps/env-server` (Faz 8): Python, Node sürecini başlatır; stdio üzerinden uzunluk önekli ikili mesajlarla toplu `reset`/`step` yapar (`docs/09-research-tracks.md`).

## 5. Teknoloji yığını

| Katman | Seçim | Not |
| --- | --- | --- |
| Paket yönetimi | pnpm workspaces | Monorepo |
| Dil | TypeScript (strict) | `noUncheckedIndexedAccess` açık |
| Derleme | Vite (web), tsup veya tsc (paketler) | |
| Fizik | Planck.js (`planck` npm paketi, 1.x) | `WheelJoint`, `ChainShape`. Yedek: `@dimforge/rapier2d-deterministic` (ADR-002) |
| Render | PixiJS v8 | WebGL; WebGPU opsiyonel |
| UI | React (yalnız HUD) + vanilla CSS | |
| Test | Vitest; Python'da pytest | |
| ML çıkarım (JS) | ONNX Runtime Web / Node | Hazard, GCN, PPO politikaları |
| ML eğitim | PyTorch, PyTorch Geometric | Python 3.11+, `uv` |
| RL | Gymnasium arayüzü, CleanRL tarzı tek dosya PPO | Faz 8 |
| Kalıcılık | IndexedDB (tarayıcı), dosya sistemi (Node) | |
| Hosting | Statik host, başlık ayarı destekli (Cloudflare Pages / Netlify / Vercel) | COOP/COEP gerekirse taşımaya gerek kalmasın |

Sürümler ilk kurulumda en güncel kararlı sürüm olarak seçilir ve lockfile ile sabitlenir; sürüm yükseltme ayrı bir iş olarak yapılır.

## 6. Konfigürasyon

Tüm sayısal varsayılanlar `config/*.default.json` dosyalarındadır ve `shared` paketindeki tiplerle doğrulanır (ör. `zod`). Deney konfigürasyonları varsayılanların üzerine yazar (`config/experiments/E1.json`). Kodda sihirli sayı olmaz; dokümanlardaki tüm "varsayılan" değerler bu dosyalara karşılık gelir.

## 7. Sürümleme ve tekrar üretilebilirlik

Her koşu (run) şunları kaydeder: git commit hash, konfigürasyonun tamamı, tohum, `schemaVersion`, model sürümleri (ONNX dosya hash'i). Bir sonuç bu beş bilgiyle birebir tekrar üretilebilmelidir.
