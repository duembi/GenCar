# Faz 7 — Çağlar, sinematik görsel, yayın

**Önerilen model:** Orchestrator (Neon) · kapı incelemesi: Gemini Carbon, yeni sohbette (`plan/MODELS.md`).

**Amaç:** Demonun son hali: çağ geçişleri, çağ görselleri, Ay/Mars, iticiler, tüm inceleyici sekmeleri, Zaman Makinesi, kalıcılık, kullanıcı oyu, performans ve yayın. E5 son sürüm.

**Okunacaklar:** `docs/08-viz-ux.md` (tamamı), `docs/03-genome.md` §2.6, §4, `docs/05-powertrain-aero.md` §2.1 (ρ değerleri).

## Görevler

### Simülasyon
- [ ] Çağ geçiş koşulları (yalnız demo modu) ve kilit açma.
- [ ] Çağ II: çokgen tekerler, kanatçık, EV ve hibrit.
- [ ] Çağ III: iticiler (eylem slotu 4, itki kuvveti, enerji tüketimi), Ay (−1.62, ρ 0) ve Mars (−3.71, ρ 0.02) ortamları. Çağ III demosunda pist bölümleri gezegenlere ayrılır (ör. 0–1000 m Dünya, 1000–2000 m Mars, 2000–3000 m Ay); deneylerde konfigürasyonla seçilir.

### Görsel
- [ ] Çağ II kaporta (spline), kokpit camı, jant, fren/rejen ışığı.
- [ ] Çağ III metalik çizgiler, itici plazma izi, düşük yerçekiminde toz.
- [ ] Paralaks arka plan, mesafe işaretleri, eğime göre pist tonu.
- [ ] Çağ geçişinde kısa (1.5 s) sinematik geçiş: kamera yavaşlar, çağ adı belirir.
- [ ] `prefers-reduced-motion` desteği.

### Arayüz
- [ ] İnceleyici: Beyin (canlı NEAT), Araç kartı (Koru/Ele oyu), tüm sekmeler tamam.
- [ ] Zaman Makinesi: Hall of Fame, seçilen kayıtların yan yana yeniden koşusu.
- [ ] IndexedDB kalıcılık, otomatik kayıt, JSON dışa/içe aktarma, Sıfırla.
- [ ] FPS sayacı (`?debug=1`).

### Yayın ve doğrulama
- [ ] Üretim derlemesi, statik host, (gerekirse) COOP/COEP başlıkları.
- [ ] E5 son sürüm (`reports/E5`).
- [ ] Kök `README.md`'ye: demo bağlantısı, ekran görüntüsü/GIF, mimari özet, deney sonuç özetleri.

## Kabul testleri

1. Referans makinede 100 araç, 1x, lider detayları açıkken ortalama ≥ 58 FPS, p95 kare süresi < 20 ms (Chrome Performance ölçümü, raporla).
2. Zaman Makinesi: aynı kaydın iki yeniden koşusu aynı mesafe (determinizm).
3. Sayfa yenilenince popülasyon ve nesil kaldığı yerden devam eder.
4. Playwright: tüm ikonlar ve klavye kısayolları çalışır; konsolda hata yok.
5. Canlı URL erişilebilir; `pnpm typecheck && pnpm lint && pnpm test && pnpm build` ve Python kontrolleri temiz.

## Kapsam dışı

RL ve araştırma kolları.
