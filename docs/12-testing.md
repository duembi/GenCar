# 12 — Test ve kalite

## 1. Test katmanları

| Katman | Araç | Örnek |
| --- | --- | --- |
| Birim | Vitest | PRNG akışları, genom eşleme, `repair()`, crossover hizası, NEAT topolojik sıralama, normalleştirme |
| Özellik tabanlı | `fast-check` | Rastgele genom → `repair()` sonrası her zaman geçerli; `repair(repair(g)) == repair(g)`; mutasyon [0,1] dışına çıkmaz |
| Fizik invaryantı | Vitest + `sim-core` | Bkz. §3 |
| Altın tohum | Vitest | Bkz. §2 |
| Entegrasyon | Vitest (Node) | `apps/lab` ile 5 nesillik mini koşu; Worker 1 vs 4 eşitliği |
| Tarayıcı duman testi | Playwright | Sayfa açılır, 10 s içinde nesil sayacı ≥ 1, konsolda hata yok |
| Python | pytest | Veri dönüştürücü, hazard kaybı (elle hesaplanmış küçük örnek), overfit-one-batch, ONNX çıktısı = PyTorch çıktısı (tolerans 1e-4) |

## 2. Altın tohum testleri

- `tests/golden/` altında 3 sabit senaryo: (tohum 0, 1, 2) × 10 nesil, küçük popülasyon (20).
- Kaydedilen: nesil başına mesafe dizisinin SHA-256 özeti + son neslin ilk 5 genom kimliği.
- Test, aynı özeti üretmeyi bekler. Değişirse: ya bir hata vardır ya da bilinçli bir davranış değişikliği. Bilinçli değişiklikte `pnpm golden:update` ile güncellenir ve `PROGRESS.md`'ye neden yazılır. **Kullanıcı onayı şarttır** (`AGENTS.md` §3.1).
- Ayrıca: aynı genomun Worker içinde (tarayıcı, Playwright) ve Node'da aynı mesafeyi verdiği bir çapraz ortam testi (Faz 1).

## 3. Fizik invaryantları

1. **Determinizm:** aynı girdi iki kez → aynı durum hash'i, 600 adım sonra.
2. **Düşme:** tekersiz kutu, düz zeminde 1 s sonra hareketsiz; y ≥ zemin.
3. **Enerji (Faz 4):** `E_başlangıç − E_kalan = ∫ (P_wheel⁺ / η + P_idle) dt − rejen` (bağıl hata < %0.5).
4. **Kütle (Faz 4):** yakıt harcandıkça kütle monoton azalır; EV'de sabit.
5. **Aero (Faz 4):** sıfır bağıl hızda kuvvet 0; kama < kutu drag; ters kanatçık downforce üretir.
6. **Aşınma (Faz 5):** D monoton artar; `σ < σ_e` iken artmaz; D ≥ 1 olayı bir kez tetiklenir.
7. **Bekçiler:** NaN veya hız > 80 m/s → `physics_error`, simülasyon çökmez.

## 4. ML testleri

- **NEAT:** XOR'u 100 nesilde çözen birim testi (klasik doğrulama); inovasyon numarası tekrar kullanımı; crossover sonrası ağ geçerli (döngüsüz).
- **Hazard:** 50 örnekli sentetik veri setinde (bilinen hazard) model gerçek eğriye yaklaşır; sansürlü örnek kaybı elle hesaplanmış değere eşit.
- **GCN:** permütasyon değişmezliği (düğüm sırası karıştırılınca skor aynı); tek grafa aşırı öğrenme.
- **PPO:** `Pendulum-v1` üzerinde (Gymnasium) referans getiriye ulaşma (CI dışı, elle); düz pistte akıl sağlığı testi (`docs/09-research-tracks.md` §0.3).

## 5. CI

GitHub Actions, her push'ta:

```
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test && pnpm build
uv sync && uv run ruff check && uv run pytest          # Faz 5+
pnpm playwright test --project=smoke                     # Faz 2+
```

Uzun deneyler CI'da koşmaz; yalnız `apps/lab` mini koşu testi koşar.

## 6. Kod kalitesi

- ESLint: `@typescript-eslint/strict`, paket sınırları kuralı, `no-restricted-globals` ile `sim-core`/`evo`/`ml` içinde `Math.random`, `Date`, `performance`, `window`, `document` yasağı.
- Prettier, `ruff format`.
- Kapsam (coverage) hedefi: `sim-core` ve `evo` için satır kapsamı ≥ %80.
