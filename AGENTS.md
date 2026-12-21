# AGENTS.md — Kodlama ajanı için kurallar

Bu dosya her oturumun başında okunur. Buradaki kurallar `docs/` ve `plan/` dosyalarından önce gelir. Bir kural ile bir görev çatışırsa dur ve kullanıcıya sor.

## 1. Çalışma biçimi

1. **Sadece aktif fazın işini yap.** Aktif faz `plan/PROGRESS.md` içindeki "Aktif faz" satırıdır. Sonraki fazın işine başlama, "hazır olsun" diye kod yazma.
2. **Önce plan, sonra kod.** Bir faza başlarken o fazın dosyasını oku, ilgili `docs/` dosyalarını oku, kısa bir uygulama planı yaz (dosyalar, sıralama, riskler) ve kullanıcıya göster.
3. **Küçük adımlar.** Her adım derlenebilir ve testleri geçer durumda bırakılır. Tek seferde birden çok paketi kökten değiştiren büyük değişiklik yapma.
4. **Faz sonu raporu.** Her faz sonunda `plan/PROGRESS.md` dosyasına şunları ekle: tarih, tamamlanan görevler, kabul testlerinin çıktısı (komut + sonuç), bilinen sorunlar, spesifikasyondan sapmalar ve nedenleri.
5. **Belirsizlikte sor.** Spesifikasyon bir konuda sessizse makul varsayımı seç, `docs/DECISIONS.md` dosyasına yeni bir ADR olarak yaz ve raporda belirt. Varsayım geri alınması zor bir şeyse (veri formatı, genom şeması, paket sınırı) önce sor.

## 2. Asla çiğnenmeyecek mimari kurallar

1. **`sim-core` saf ve deterministiktir.**
   - `Math.random()` yasak. Tüm rastgelelik `sim-core/src/rng.ts` içindeki seeded PRNG'den gelir.
   - `Date.now()`, `performance.now()`, `setTimeout` ve DOM API'leri `sim-core`, `evo` ve `ml` (çıkarım kısmı) içinde yasak.
   - Simülasyon adımı sabittir: `dt = 1/60 s`. Değişken adım yok.
   - Aynı (genom, tohum, pist) üçlüsü her zaman bit düzeyinde aynı sonucu verir.
2. **Bir araç, bir fizik dünyası.** Her araç kendi `planck.World` örneğinde simüle edilir. Araçlar birbirinin dünyasına erişmez.
3. **Ana thread yalnızca çizer.** Fizik ve evrim Web Worker'larda çalışır. Ana thread'e yalnızca snapshot tamponları gelir (`docs/11-data-formats.md`).
4. **React yalnız HUD içindir.** Simülasyon verisi React state'ine konmaz; PixiJS sahnesi React render döngüsüne bağlanmaz.
5. **Genom şeması sürümlüdür.** `schemaVersion` artırılmadan genom alanı eklenmez, silinmez, anlamı değiştirilmez. Her sürüm artışında bir dönüştürücü (migration) ve testi yazılır.
6. **Paket sınırları.** Bağımlılık yönü: `sim-core` ← `evo` ← `ml` ← `runner` ← `viz`/`lab`. Ters yönde import yasak. `sim-core` başka hiçbir iç pakete bağımlı olmaz.
7. **Konfigürasyon kodda gömülü değildir.** Sayısal parametreler (`docs/` içindeki varsayılanlar) `config/` altındaki tipli konfigürasyon nesnelerinden okunur.

## 3. Test ve doğrulama kuralları

1. **Altın tohum testleri dokunulmazdır.** `tests/golden/` altındaki beklenen sonuç özetleri (hash) kullanıcı onayı olmadan güncellenmez. Değişirse nedenini açıkla ve onay iste.
2. **Kabul kriteri gevşetilmez.** Bir fazın çıkış kriteri geçmiyorsa eşiği düşürme, testi atlama, `skip`/`todo` ekleme. Başarısızlığı raporla ve olası nedenleri listele.
3. **Sahte başarı yasak.** Bir metrik hesaplanamıyorsa sabit değer döndürme, sonucu uydurma, grafiği elle üretme. "Hesaplanamadı" de.
4. **Her yeni modül test ile gelir.** Saf fonksiyonlar için birim testi; fizik için invaryant testi; ML için küçük bir "aşırı öğrenme" (overfit-one-batch) testi.
5. **Komutlar her faz sonunda temiz geçer:** `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`. Python tarafı eklendikten sonra `uv run pytest` ve `uv run ruff check`.

## 4. Kod stili

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`. `any` yasak; gerekiyorsa `unknown` ve daraltma.
- Sıcak döngülerde (fizik adımı, ağ ileri geçişi) her karede nesne/dizi oluşturma yok; önceden ayrılmış `Float32Array`/`Float64Array` tamponları kullanılır.
- Birimler SI'dır: metre, kilogram, saniye, radyan, joule, newton. Değişken adlarında birim belirsizse son ek kullan: `speedMps`, `energyJ`, `angleRad`.
- Kod tanımlayıcıları İngilizce; yorumlar ve dokümanlar Türkçe olabilir.
- Python: 3.11+, `uv` ile yönetim, `ruff` ile biçim, tip ipuçları zorunlu.

## 5. Kullanıcı ile çalışma

Kullanıcı (Emre) projeyi hem portföy hem öğrenme için yapıyor. Bu yüzden:

- Her faz başında yazdığın planda **neden** bu yolu seçtiğini 3–5 cümleyle açıkla.
- Algoritmik bir modülü (NEAT, hazard modeli, GCN, PPO) yazdıktan sonra kısa bir "nasıl çalışıyor" notunu `docs/notes/` altına ekle.
- Deney sonuçlarını yorumlama kararı kullanıcınındır; sen grafikleri ve tabloları üret, gözlemleri yaz, "bu kol bitti" deme.

## 6. Yapılmayacaklar

- Yeni bir ağır bağımlılık eklemeden önce sor (fizik motoru, render motoru, ML çatısı değişikliği dahil).
- Kullanıcı istemeden dağıtım (deploy), dış servis hesabı açma, API anahtarı ekleme.
- Dosya silme veya geçmişi yeniden yazma (`git push --force`) kullanıcı onayı olmadan yapılmaz.

## 7. Skill'ler

- Proje skill'leri `.agents/skills/` altındadır (liste: `SKILLS.md`). Bir faza başlarken `evodrive-phase-workflow` skill'ini kullan; konuya uyan diğer proje skill'lerini (ör. `planck-vehicle-physics`, `neat-implementation`) ilgili kodu yazmadan önce oku.
- Proje skill'i ile dış bir skill çelişirse proje skill'i ve `docs/` geçerlidir.
- Plan yazma skill'leri (ör. Superpowers `brainstorming`, `writing-plans`) yalnız aktif fazın uygulama planını üretmek için kullanılır; `plan/` ve `docs/` dosyalarını değiştirmez, kapsamı genişletmez.
- Yeni dış skill kurulmasını önerebilirsin ama kurulumu kullanıcı yapar.

## 8. Model seçimi

- Faz başında `plan/MODELS.md` ve faz dosyasındaki "Önerilen model" satırını oku. Planının ilk satırında önerilen modeli yaz. Şu an farklı bir modelde çalıştığını biliyorsan bunu belirt ve kullanıcıya geçmesini öner; kullanıcı aynı modelde devam etmeyi seçerse devam et.
- Kendi modelini değiştirmeye çalışma; seçim kullanıcınındır.
- Faz kapısı geçtikten sonra kullanıcıya, `plan/MODELS.md` içindeki inceleme istemiyle Gemini Carbon'da yeni bir sohbet açmasını hatırlat.

## 9. Git ve GitHub iş akışı (Agentic GitHub Workflow)

1. **`main` dalına doğrudan commit yasaktır.** Her değişiklik bir GitHub Issue üzerinden açılan özellik dalında (`feat/...`, `fix/...`, `docs/...`) yapılır.
2. **Sırlar ve `.env` dosyaları asla commit edilmez.** Kimlik bilgileri, API anahtarları ve yerel ortam dosyaları `.gitignore` dışında bırakılmaz.
3. **Issue → Branch → Geliştirme → Pull Request:**
   - Önce aktif faz için Milestone ve Issue oluşturulur.
   - Ajan ilgili Issue'yu okuyup özellik dalını açar; kod, test ve dokümantasyon değişikliklerini bu dalda yapar.
   - Pull Request açıklaması yapılan değişiklikleri, doğrulama çıktılarını ve kapanacak Issue numaralarını (`Closes #N`) içerir.
4. **Review ve CI:** `main`'e merge etmeden önce GitHub Actions CI yeşil geçmeli ve kullanıcı PR'ı inceleyip onaylamalıdır. Ajan PR'ı kendi başına merge etmez.
5. **Release:** Her faz `main`'e birleştirildikten sonra anlamsal sürüm etiketiyle (ör. `v0.1.0`, `v0.2.0`) GitHub Release oluşturulur.

