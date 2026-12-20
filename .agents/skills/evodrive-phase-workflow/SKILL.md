---
name: evodrive-phase-workflow
description: Runs one EvoDrive/GenCar roadmap phase end to end — reads the phase file and specs, writes a short plan, implements in small steps, runs the acceptance gate and updates plan/PROGRESS.md. Use whenever the user says "Faz N", "phase N", "sonraki faz", "faz kapısı" or asks to continue the project.
---

# EvoDrive faz iş akışı

Bu skill, `plan/phase-NN.md` dosyalarındaki bir fazı baştan sona yürütmenin tek doğru yoludur. `AGENTS.md` kuralları her zaman önce gelir.

## Adımlar

1. **Aktif fazı doğrula.** `plan/PROGRESS.md` içindeki "Aktif faz" satırını oku. Kullanıcının istediği faz bununla eşleşmiyorsa dur ve sor. Önceki fazın kapısı geçilmemişse yeni faza başlama.
1b. **Model.** `plan/MODELS.md`'deki önerilen modeli planın ilk satırına yaz; farklı modelde olduğunu biliyorsan kullanıcıya söyle (`AGENTS.md` §8).
2. **Oku.** Faz dosyasının "Okunacaklar" satırındaki tüm `docs/` bölümlerini oku. Gerekirse `docs/DECISIONS.md`'yi de oku.
3. **Plan yaz (kod yok).** Kullanıcıya şu başlıklarla kısa bir plan göster:
   - Dosyalar ve paketler (yeni/değişen)
   - Sıralama (küçük, derlenebilir adımlar)
   - Kapının nasıl ölçüleceği (komutlar)
   - Riskler ve belirsizlikler (spesifikasyonun sessiz kaldığı yerler)
   - "Neden bu yol" — 3–5 cümle (kullanıcı öğrenmek istiyor)
4. **Uygula.** Faz dosyasındaki görev kutularını sırayla işaretle. Her adımdan sonra `pnpm typecheck && pnpm test` (Python adımlarında `uv run pytest`).
5. **Belirsizlik.** Spesifikasyonda olmayan bir karar gerekiyorsa: geri alınabilirse makul olanı seç ve `docs/DECISIONS.md`'ye ADR ekle; geri alınması zorsa (veri formatı, genom şeması, paket sınırı, yeni ağır bağımlılık) dur ve sor.
6. **Kapı.** Faz dosyasının "Kabul testleri" listesini tek tek çalıştır. Her test için komutu ve çıktının özetini kaydet.
   - Geçmeyen kriterin eşiği düşürülmez, test atlanmaz, `skip` eklenmez.
   - Geçmiyorsa: olası nedenleri sırala, bir sonraki denemeyi öner, kullanıcıya bildir.
7. **Kaydet.** `plan/PROGRESS.md` şablonuyla giriş ekle (en yeni en üstte). Kullanıcıya Carbon ile bağımsız kapı incelemesini hatırlat (`plan/MODELS.md`). Kapı geçtiyse "Aktif faz" satırını bir sonraki faza çevir — ancak kullanıcı "kapı geçti, devam" dedikten sonra.
8. **Not.** Algoritmik bir modül yazıldıysa `docs/notes/NN-<konu>.md` altına kısa "nasıl çalışıyor" notu.

## Rapor formatı (faz sonu, sohbette)

```
Faz N — <ad>: <Tamamlandı | Kapı geçmedi>
Kapı: <k/n> kriter geçti
- [x] <kriter> — <komut> → <sonuç>
- [ ] <kriter> — <komut> → <sonuç> · olası neden: …
Sapmalar: <ADR-0NN …>
Onayın gereken: <…>
```

## Yapma

- Sonraki fazın işini "hazır olsun" diye başlatma.
- Bir kapı metriğini elle, sabit değerle ya da seçilmiş tohumlarla "iyi gösterme".
- Altın tohum özetlerini (`tests/golden/`) onaysız güncelleme.
