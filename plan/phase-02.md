# Faz 2 — İlk evrim demosu

**Önerilen model:** Orchestrator (Neon) · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Kontrolcüsüz, yalnız morfoloji evrimiyle (BoxCar2D yaklaşımı) çalışan ilk tarayıcı demosu; aynı GA'yı `apps/lab` ile ölçmek; canlı önizleme URL'si.

**Okunacaklar:** `docs/04-evolution.md` §1, §2, §8; `docs/03-genome.md` §5; `docs/08-viz-ux.md` §2, §3, §5, §6; `docs/10-experiments.md` §1–4.

## Görevler

### Evrim
- [ ] Baseline GA: turnuva (boyut 2), iki noktalı crossover (0.9), mutasyon (`p_m 0.05`, `σ_m 0.15`, %20 yeniden çekme), 1 elit klon.
- [ ] Rastgele arama baseline'ı.
- [ ] Nesil döngüsü (`docs/04-evolution.md` §1, adım 1–4, 6, 8).
- [ ] `generations.jsonl` (`docs/11-data-formats.md` §2; Faz 2'de olmayan alanlar `null`).
- [ ] `config/experiments/E1.json` ilk iki kol (`random`, `ga-morph`).
- [ ] `pnpm lab run --exp E1 --arms random,ga-morph --seeds 0-2` ve `pnpm lab report --exp E1` (PNG grafik: nesil × en iyi mesafe, ortanca + IQR bandı; CSV).

### Web
- [ ] `apps/web`: Vite + React (yalnız HUD) + PixiJS v8. PixiJS uygulaması React'ten bağımsız bir modülde başlatılır.
- [ ] Katmanlar: `background` (düz gradyan yeterli), `track`, `ghosts`, `leader`. Çağ I görseli: poligon silüet + disk tekerler.
- [ ] Görünüm kırpma; elenen aracın solması.
- [ ] Kamera (`docs/08-viz-ux.md` §5).
- [ ] HUD üst şerit (nesil, canlı araç, lider mesafe), mini grafik (en iyi / ilk 10 / ortalama), Durdur/Devam ve Hız ikonları (1x/5x/20x/çizme), klavye kısayolları.
- [ ] Sayfa açılınca otomatik başlar; vitrin pisti, tohum sabit (URL `?seed=` ile değiştirilebilir).
- [ ] Kullanıcı oyu altyapısı (runner tarafı) — arayüz düğmesi Faz 7'de.
- [ ] Playwright duman testi.

### Yayın
- [ ] Statik host'a önizleme dağıtımı (kullanıcının seçtiği host; hesap açma kullanıcıda). Her push'ta önizleme URL'si.

## Kabul testleri

1. `E1` (random vs ga-morph), 3 tohum: 50. nesilde ga-morph en iyi mesafe ortancası rastgele aramadan yüksek ve Mann–Whitney p < 0.05 (3 tohum yetersizse 10 tohum koştur).
2. Tarayıcıda: sayfa açılınca 10 s içinde ilk nesil biter; 20x modunda ana thread kare süresi p95 < 20 ms (Performance panelinden ölçüm, raporla).
3. "Çizme" modunda nesil hızı, 1x'e göre en az 10 kat.
4. Determinizm: tarayıcıda tohum 0 ile 5 nesil sonra en iyi mesafe, `apps/lab` ile aynı.
5. Duman testi + tüm kontroller temiz.

## Kapsam dışı

NEAT, güç ünitesi, inceleyici, çağ geçişleri, Zaman Makinesi, IndexedDB.
