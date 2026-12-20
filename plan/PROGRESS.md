# İlerleme günlüğü

**Aktif faz:** 0

Ajan her faz sonunda aşağıdaki şablonla bir giriş ekler (en yeni en üstte).

---

## Faz 0 — Temel · 2026-12-20

**Durum:** Tamamlandı (Kapı 4/4 geçti; kullanıcı onayı ve bağımsız Carbon kapı incelemesi bekleniyor)

**Tamamlanan görevler**
- [x] Superpowers Faz 0 skill'leri (`test-driven-development`, `systematic-debugging`, `verification-before-completion`) incelendi ve kuruldu; `.agents/skills/` altındaki 9 proje skill'i listelendi ve okundu.
- [x] `duembi/GenCar` public GitHub reposu açıldı; `.gitignore`, `.editorconfig`, MIT `LICENSE` ve `README.md` (Hızlı Başlangıç) eklendi.
- [x] pnpm workspace kuruldu: `packages/{shared,sim-core,evo,ml,runner}`, `apps/{web,lab}` (`apps/env-server` ve `python/` açılmadı).
- [x] `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, ES2022, `moduleResolution: bundler`) ve kök `tsconfig.json` yapılandırıldı.
- [x] ESLint (`@typescript-eslint/strict`, paket sınırları, `sim-core`/`evo`/`ml` için yasaklı global/property kuralları), Prettier ve Vitest kuruldu.
- [x] `config/sim.default.json` ve `packages/shared` (SI birim tipleri, `zod` konfigürasyon ve manifest şemaları, 4 birim testi) tamamlandı.
- [x] `packages/sim-core/src/rng.ts` (`splitmix32`, `xoshiro128**`, `hashSeed`, `deriveStream`, `nextFloat`, `nextInt`, önbellekli Box–Muller `nextGaussian`) ve 7 birim testi (tohum 42 için sabitlenmiş ilk 10 değer + akış bağımsızlığı) tamamlandı.
- [x] `apps/lab` (`commander` ile `pnpm lab hello --seed N` → `runs/hello/<seed>/manifest.json` ve `rngDigest`, 2 birim testi) tamamlandı.
- [x] `tests/golden/` (`prng-v1.json`, `golden.test.ts`) ve `pnpm golden:update` script'i eklendi.
- [x] `.github/workflows/ci.yml` ve `docs/notes/00-setup.md` eklendi.

**Kabul testleri**
| Test | Komut | Sonuç |
| --- | --- | --- |
| 1. Tam doğrulama zinciri | `pnpm install && pnpm typecheck && pnpm lint && pnpm test && pnpm build` | geçti (0 TS hatası, 0 lint hatası, 4 dosya / 14 test geçti, 7 paket derlendi) |
| 2. Deterministik CLI manifest | `pnpm lab hello --seed 7` (2 kez) | geçti (`rngDigest = 1de90dccebb6e62110c138f0cbe8393fc41b7bd503645e30ec2d50c947fdcb6d`, iki koşuda birebir eşit) |
| 3. `Math.random()` lint koruması | `packages/sim-core/src/index.ts` içine geçici `Math.random()` + `pnpm lint` → geri al + `pnpm lint` | geçti (`no-restricted-properties` ile exit 1 verdi; geri alındıktan sonra exit 0) |
| 4. CI ilk push'ta yeşil | GitHub Actions (`duembi/GenCar`, commit `d99a870`) | geçti (22s — https://github.com/duembi/GenCar/actions/runs/50647620205) |

**Ölçümler**
- `pnpm test`: 4 dosya, 14 test, 1.99s.
- GitHub Actions CI (`Typecheck, Lint, Test & Build`): 22s, `conclusion: success`.

**Spesifikasyondan sapmalar**
- Yok. (`pnpm-workspace.yaml` içinde pnpm 12 gereği `allowBuilds: { esbuild: true }` eklendi; ESLint flat config'de paket sınırları `no-restricted-imports` ile yerel olarak zorlandı.)

**Bilinen sorunlar / devreden işler**
- GitHub Actions logunda `actions/checkout@v4`, `actions/setup-node@v4`, `pnpm/action-setup@v4` için Node 20 → Node 24 geçiş uyarısı (annotation) görüldü; iş akışı yeşil geçti, ileride v5/güncel sürümlere yükseltilebilir.

**Kullanıcı onayı gereken konular**
- Bağımsız Faz 0 kapı incelemesi (Gemini Carbon, yeni sohbet — bkz. `plan/MODELS.md`) ve Faz 1'e geçmek için `"kapı geçti, devam"` onayı.

---

<!--
## Faz N — <ad> · <tarih>

**Durum:** Tamamlandı / Devam ediyor / Engellendi

**Tamamlanan görevler**
- [x] …

**Kabul testleri**
| Test | Komut | Sonuç |
| --- | --- | --- |
| … | `pnpm …` | geçti / kaldı (çıktı özeti) |

**Ölçümler** (performans, deney sonuçları; rapor bağlantıları)

**Spesifikasyondan sapmalar** (ne, neden, ADR numarası)

**Bilinen sorunlar / devreden işler**

**Kullanıcı onayı gereken konular**
-->
