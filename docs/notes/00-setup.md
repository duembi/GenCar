# 00 — Kurulum ve Geliştirme Ortamı

Bu not, EvoDrive AI (`GenCar`) monoreposunu yerel ortamda kurmak, doğrulamak ve deterministik PRNG çekirdeğini anlamak için temel rehberdir.

## Gereksinimler

- **Node.js:** `>= 22.0.0` (test edilen sürüm: `v22.23.5`)
- **pnpm:** `12.x` (`package.json` içindeki `packageManager`: `pnpm@12.21.0`)
- **Git:** `>= 2.40`

## Kurulum

```bash
git clone https://github.com/duembi/GenCar.git
cd GenCar
pnpm install
```

## Temel Komutlar

| Komut | Ne Yapar |
| --- | --- |
| `pnpm typecheck` | Tüm paketler, testler ve script'ler için katı TypeScript tip kontrolü (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). |
| `pnpm lint` | ESLint (`@typescript-eslint/strict`), paket sınırları ve `sim-core`/`evo`/`ml` determinizm yasaklarını kontrol eder. |
| `pnpm test` | Vitest ile tüm birim testlerini ve `tests/golden/` altın tohum testlerini çalıştırır. |
| `pnpm build` | Tüm workspace paketlerini topolojik sırada `dist/` altına derler. |
| `pnpm lab hello --seed 7` | Faz 0 deterministik PRNG duman testini koşar ve `runs/hello/7/manifest.json` dosyasını üretir. |
| `pnpm golden:update` | `tests/golden/prng-v1.json` altın özet dosyasını yeniden üretir (yalnız bilinçli değişiklik ve onay sonrası). |
| `pnpm format` / `pnpm format:check` | Prettier ile kod biçimlendirme ve kontrolü. |

## Deterministik PRNG Nasıl Çalışır? (`packages/sim-core/src/rng.ts`)

`sim-core`, `evo` ve `ml` paketlerinde `Math.random()`, `Date`, `performance`, `setTimeout` ve DOM global'leri ESLint ile yasaklanmıştır (`AGENTS.md` §2.1).

1. **`splitmix32(seed)`:** Tek bir 32-bit başlangıç tohumunu, 4 bağımsız 32-bit durum kelimesine genişletir (Murmur3 `fmix32` karıştırıcısı ile).
2. **`xoshiro128**`:** Blackman & Vigna'nın 32-bit referans algoritması. Her çağrıda sıfır bellek ayırmasıyla (allocation-free) hızlı ve istatistiksel olarak güçlü `uint32` üretir.
3. **İsimli Akış Türetme (`hashSeed` / `deriveStream`):** `track`, `wind`, `init`, `evo` ve `car` akışları tür etiketli FNV-1a + `fmix32` ile ayrı tohumlanır. Bir akıştan 1 ya da 10.000 sayı çekmek diğer akışların çıktısını hiç değiştirmez.
4. **Normal Dağılım (`nextGaussian`):** Önbellekli Box–Muller dönüşümü kullanılır; her iki çağrıda bir tek çift hesaplanır ve `u1 ∈ (0, 1]` aralığı sayesinde `Math.log(0)` hatası önlenir.
