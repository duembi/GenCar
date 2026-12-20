# Mimari karar kayıtları (ADR)

Biçim: her karar için numara, tarih, durum (Kabul / Değiştirildi / Reddedildi), bağlam, karar, sonuçlar. Ajan yeni varsayımları buraya `ADR-0NN` olarak ekler.

---

## ADR-001 · Araç başına ayrı fizik dünyası
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** Tek dünyada 100 araç başlangıçta üst üste durur. Box2D `groupIndex` filtresi broadphase çift üretiminden sonra uygulanır; çift sayısı O(N²) olur.
- **Karar:** Her araç kendi `planck.World`'ünde, pist zinciri her dünyaya kopyalanır.
- **Sonuçlar:** Araçlar arası maliyet sıfır; Worker'lara bölme ve tek araç tekrarı kolay. Bellek: pist köşeleri paylaşılır, `ChainShape` her dünyada ayrı.

## ADR-002 · Fizik motoru: Planck.js
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** `WheelJoint` (yay-amortisör) ve `ChainShape` gerekiyor; aynı makinede determinizm yeterli.
- **Karar:** Planck.js (`planck` 1.x). Farklı makineler arası bire bir determinizm şart olursa yedek: `@dimforge/rapier2d-deterministic` (prismatic + motorlu yay ile süspansiyon).
- **Sonuçlar:** Saf JS, Node ve Worker'da aynı. Rapier'e geçiş `sim-core/physics` arayüzü arkasında izole tutulur.

## ADR-003 · Simülasyon Worker'larda, ana thread yalnız render
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Karar:** Fizik + evrim Sim Worker'larda; snapshot `postMessage` + transferable. `SharedArrayBuffer` yalnız ölçüm gerektirirse (COOP/COEP).

## ADR-004 · İlk demo kontrol ağı olmadan (BoxCar2D yaklaşımı)
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** BoxCar2D ve klonları polar gövde + köşeye bağlı teker + kütleden otomatik torkla kontrolcüsüz çalışan bir evrim gösteriyor.
- **Karar:** Faz 2 demosu yalnız morfoloji GA; NEAT Faz 3'te. Aynı GA, E1'in baseline'ı.

## ADR-005 · ML eğitimi Python'da, çıkarım ONNX ile
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** El yazımı backprop (1D-CNN, GCN, PPO) en riskli kod; PPO milyonlarca adım ister.
- **Karar:** Eğitim PyTorch / PyTorch Geometric; çıkarım ONNX Runtime Web/Node. El yazımı kod yalnız NEAT ileri geçişi. Tarayıcı içi eğitim kapsam dışı.

## ADR-006 · Kestirimci bakımda gizli sağlık ve sansürlü hayatta kalma modeli
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** Görünür ve deterministik hasar, tahmini anlamsız kılar; arızadan önce elenen araçlar sansürlüdür.
- **Karar:** Araç başına üretim varyansı, gürültülü dolaylı sensörler, ayrık zamanlı hazard modeli; model evrim sırasında dondurulur.

## ADR-007 · GCN yalnız surrogate
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Karar:** GCN, NEAT'e girdi vermez; aday ön elemesi yapar ve Spearman ρ < 0.3'te kendini kapatır. GNN kontrolcü ayrı araştırma kolu (R3).

## ADR-008 · Leksikografik fitness
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Karar:** Önce mesafe, %2 içinde eşitse enerji verimliliği. Ağırlıklı toplam yok. NSGA-II opsiyonel.

## ADR-009 · Sabit genom şeması, uyuyan genler
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Karar:** Tüm gen aileleri 0. nesilden genomda; çağ/faz kilitleri ifadeyi engeller. `schemaVersion` + migration zorunlu.

## ADR-010 · Geliştirme kodlama ajanıyla
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Karar:** Antigravity ile; `AGENTS.md` kuralları, altın tohum testleri ve faz kapıları darboğazı doğrulamaya taşır.
