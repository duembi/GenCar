# Faz 0 — Temel

**Önerilen model:** Gemini Neon (High) · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Kod yazılacak zemini kurmak: monorepo, araç zinciri, seeded PRNG, `sim-core` iskeleti, headless runner, test ve CI. Bu fazda fizik yok.

**Okunacaklar:** `AGENTS.md`, `docs/00-vision.md`, `docs/01-architecture.md`, `docs/02-sim-core.md` §1, `docs/11-data-formats.md` §2, `docs/12-testing.md`.

## Görevler

- [x] (Kullanıcı) `scripts/install-skills.ps1 -Phase 0` ile Superpowers kurulumu (`test-driven-development`, `systematic-debugging`, `verification-before-completion`); ajan `.agents/skills/` altındaki proje skill'lerini listeler ve okuduğunu teyit eder.
- [x] Git deposu, `.gitignore` (node_modules, dist, runs/, models/*.onnx hariç meta), `.editorconfig`, MIT lisansı.
- [x] pnpm workspace: `packages/{shared,sim-core,evo,ml,runner}`, `apps/{web,lab}` (boş iskelet). `apps/env-server` ve `python/` Faz 5/8'de eklenecek; klasörleri şimdi açma.
- [x] `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, ES2022, `moduleResolution: bundler`.
- [x] ESLint (`@typescript-eslint/strict`), Prettier, paket sınırları kuralı, `sim-core`/`evo`/`ml` için yasaklı global kuralı (`docs/12-testing.md` §6).
- [x] Vitest kökten çalışır (`pnpm test`).
- [x] Kök script'ler: `typecheck`, `lint`, `test`, `build`, `lab`.
- [x] `packages/shared`: birim tipleri, `zod` ile konfigürasyon şemaları iskeleti, `config/sim.default.json` (şimdilik `dt`, `gravity`, iterasyonlar).
- [x] `packages/sim-core/src/rng.ts`: `splitmix32`, `xoshiro128**`, `hash(…)` ile akış türetme (`docs/02-sim-core.md` §1). `nextFloat()`, `nextInt(n)`, `nextGaussian()` (Box–Muller, önbellekli).
- [x] PRNG testleri: bilinen tohum için ilk 10 değer sabit (referans değerler testte); akış bağımsızlığı (bir akışı tüketmek diğerini değiştirmez); `nextFloat` ∈ [0,1).
- [x] `apps/lab`: `pnpm lab hello --seed N` komutu; `runs/hello/<seed>/manifest.json` yazar (git hash, konfigürasyon, tohum). Komut çatısı: `commander` veya `cac`.
- [x] `tests/golden/` klasörü ve `pnpm golden:update` script'i (şimdilik PRNG çıktısının hash'i ile).
- [x] GitHub Actions: `docs/12-testing.md` §5'in ilk satırları.
- [x] `docs/notes/00-setup.md`: kurulum adımları (Node sürümü, pnpm, komutlar).

## Kabul testleri

1. `pnpm install && pnpm typecheck && pnpm lint && pnpm test && pnpm build` temiz.
2. `pnpm lab hello --seed 7` iki kez çalıştırılınca iki `manifest.json` içindeki `rngDigest` alanı aynı.
3. `sim-core` içine `Math.random()` yazan bir satır eklenince lint başarısız olur (test sonrası satır geri alınır; sonucu raporla).
4. CI ilk push'ta yeşil.

## Kapsam dışı

Fizik, render, genom. React/PixiJS kurulumu Faz 2'de.
