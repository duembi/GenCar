# Faz başına model önerisi (Antigravity)

Model seçimi kullanıcının işidir: ajan kendi modelini değiştiremez. Ajan her faz başında bu tabloyu okur, önerilen modeli kullanıcıya söyler ve kullanıcı seçiciden (veya CLI'da `agy --model "<ad>"`) geçer.

| Faz / iş | Önerilen model | Neden |
| --- | --- | --- |
| Faz 0 · Temel | Gemini Neon (High) | Repo kurulumu, araç zinciri, kurallar; geniş ama net iş |
| Faz 1 · Fizik çekirdeği | Orchestrator (Neon) | Çok dosya, spesifikasyon net; plan Neon, uygulama Hydrogen |
| Faz 2 · İlk evrim demosu | Orchestrator (Neon) | GA + web iskeleti, iyi tanımlı |
| Faz 3 · NEAT ve primitifler | Gemini Neon (High) | Algoritmik incelik (döngü kontrolü, türleşme) |
| Faz 4 · Enerji ve aero | Gemini Neon (High) | Fizik modelleri ve kalibrasyon kararları |
| Faz 5 · Aşınma ve kestirimci bakım | Gemini Carbon | Sansürlü hayatta kalma modeli, sızıntı riski, en ağır akıl yürütme |
| Faz 6 · GCN surrogate | Gemini Neon (High) | TS ↔ Python graf eşitliği, ONNX |
| Faz 7 · Çağlar, görsel, yayın | Orchestrator (Neon) | Çok sayıda görsel/arayüz işi, net spesifikasyon |
| Faz 8.1 · RL altyapısı | Gemini Neon (High) | Protokol + PPO doğruluğu |
| R4, R1, R3, R5 | Gemini Neon (High) | Deney kurulumu ve raporlama |
| R6 (PPO-Lagrangian), R2 (Baldwin/Lamarck) | Gemini Carbon | Kısıtlı optimizasyon ve pahalı deney tasarımı |
| Determinizm hatası avı (her fazda) | Gemini Carbon | Kök neden analizi |
| Faz kapısı incelemesi (her faz sonunda) | Gemini Carbon, **yeni sohbette** | Kodu yazan modelden bağımsız denetim |
| Küçük düzeltme, test ekleme, tekrarlı iş | Gemini Hydrogen | Hızlı ve ucuz |

Gemini Helium: hakkında yeterli bilgi yok; ana model olarak kullanılmaz.

## Faz kapısı inceleme istemi (Carbon, yeni sohbet)

> `AGENTS.md`, `plan/phase-NN.md` ve `plan/PROGRESS.md` dosyalarındaki son girişi oku. Kabul testlerini kendin yeniden çalıştır. Her kriter için: geçti / kaldı / doğrulanamadı. Spesifikasyondan sapmaları, şüpheli ölçümleri ve eksik testleri listele. Kod değiştirme.

Model adları ve özellikleri hızla değişiyor; bu tablo 2026-12-20 itibarıyla yazıldı. Seçicide yeni bir model çıkarsa tablo kullanıcıyla birlikte güncellenir.
