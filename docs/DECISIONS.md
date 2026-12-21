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

## ADR-011 · Deterministik trigonometri (`detmath.ts` — FDLIBM 5.3) ve Planck.js yaması
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** Node.js v22.23.5 (V8 `12.4.254.21-node.57`) ile Chromium/Chrome `158.0.8127.36` (V8 `15.8.62.31`) arasında native `Math.cos`, `Math.sin`, `Math.atan2` ve `Math.log` çıktıları 1-ULP farklılaşmaktadır (ör. `x = 2.3888449846182427` için `Math.cos(x)`: Node `0xbfe75aa131bce02b` vs Chrome `0xbfe75aa131bce02a`). Bu 1-ULP fark `decodeMorph()` ve Planck içi trigonometrik çağrılar üzerinden 2.210 adımda kaotik ayrışmaya yol açmaktadır.
- **Karar:** Global `Math` nesnesine dokunmadan `packages/sim-core/src/detmath.ts` içine saf JS SunSoft FDLIBM 5.3 portu (`detSin`, `detCos`, `detTan`, `detAtan2`, `detLog`, `detExp`) yazılır. `planck@1.5.1` içindeki 8 yerel trigonometri takma adı (`Rot`, `Matrix`, `Position`, `Sweep`) `pnpm patch` (`patches/planck@1.5.1.patch`) ile eklenen `setTrigImpl({ sin, cos, atan2 })` üzerinden `detmath`'e yönlendirilir. `packages/shared/src/genome.ts` içindeki `decodeMorph(morph, trig, opts?)` zorunlu `TrigProvider` parametresi alır. `eslint.config.mjs`, `sim-core`, `evo`, `ml` ve `shared/src` içinde native `Math.{sin,cos,tan,atan2,exp,log,pow}` çağrılarını yasaklar.
- **Sonuçlar:** Node ve tarayıcı Worker'ları farklı V8 sürümlerinde bile bit-bire-bir aynı fizik yörüngesi üretir; global `Math` temiz kalır; `pnpm install --frozen-lockfile` yamayı CI'da otomatik uygular.

## ADR-012 · Genom tipleri, 92 genlik tablo ve `decodeMorph()` konumu (`@evodrive/shared`)
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** `AGENTS.md` §2.6 gereği `sim-core` yalnızca `@evodrive/shared` paketini import edebilir (`@evodrive/evo`'yu import edemez). Ancak `createCarSim()` şasi köşelerini ve teker parametrelerini genomdan çözmek zorundadır.
- **Karar:** `Genome` veri tipleri, 92 genlik sabit `GENE_TABLE`, `zod` şemaları (`GenomeJsonSchema`) ve saf `decodeMorph(morph, trig, opts?)` fonksiyonu (ADR-011 gereği zorunlu `TrigProvider` parametresiyle) `@evodrive/shared` paketine konur. Evrimsel üretim/onarım/serileştirme ve operatörler (`randomGenome`, `repairMorph`, `serializeGenome`) `@evodrive/evo/src/genome/` içinde kalır.
- **Sonuçlar:** Paket bağımlılık yönü (`shared ← sim-core ← evo ← ml ← runner`) bozulmadan tek kaynak şema korunur.

## ADR-013 · `repairMorph()` kütle oranı (≤ 10:1) idempotent onarım stratejisi
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** `docs/03-genome.md` §3, `totalMass / minPartMass ≤ 10` kuralı için yalnızca en ağır parçanın yoğunluğunu düşürmeyi tarif eder. Maksimum yarıçaplı şasi (3 m) ile minimum yarıçaplı/yoğunluklu teker (0.2 m) bir arada geldiğinde sadece yoğunluk düşürmek oranı 10:1'in altına indiremeyebilir.
- **Karar:** Onarım deterministik ve idempotent döngüyle uygulanır: (1) sonlu olmayan değerleri `0.5` yapıp `[0,1]`'e kırp, (2) hiç aktif teker yoksa slot 0'ı aç, (3) şasi alanı `< 0.5 m²` ise yarıçapları orantılı büyüt, (4) oran `> 10` sürdükçe önce en ağır parçanın yoğunluk genini düşür, hâlâ `> 10` ise en hafif aktif tekerin yoğunluğunu ve gerekirse yarıçapını büyüt, gerekirse şasi yarıçaplarını `chassisAreaM2 ≥ 0.5 m²` sınırını koruyarak orantılı küçült. Tüm invaryantlar sağlandığında hiçbir gene dokunulmaz.
- **Sonuçlar:** 10.000 rastgele genom ve `fast-check` uç girdilerinin tamamı geçerli ve `repair(repair(g)) === repair(g)` idempotenttir.

## ADR-014 · `apps/lab` için `@evodrive/runner` kullanımı
- **Tarih:** 2026-12-20 · **Durum:** Kabul
- **Bağlam:** `plan/phase-01.md`, Node tarafında aynı Worker kodunun `worker_threads` ile `WorkerLike` soyutlaması üzerinden (`apps/lab` içinden) kullanılmasını ister. `docs/01-architecture.md` §2'deki ilk tabloda `apps/lab` iç bağımlılıklarında `runner` listelenmemişti.
- **Karar:** `eslint.config.mjs` içinde `apps/lab`'ın `@evodrive/runner`'ı import etmesine izin verilir (`@evodrive/web` yasak kalır). Worker havuzu tek yerde (`packages/runner`) tutulur.
- **Sonuçlar:** Kod tekrarı önlenir; Worker 1 vs 4 ve tarayıcı vs Node testleri aynı çekirdeği doğrular.

## ADR-015 · Parçalı dinamik `ChainShape` penceresi (64 segment, ±40 m)
- **Tarih:** 2026-12-21 · **Durum:** Kabul
- **Bağlam:** `docs/02-sim-core.md` §3, tüm pist zincirinin her araç dünyasına tek parça kopyalanmasını tarif eder. 3000 m / 2.132 köşelik tek `ChainShape` 100 araç kurulumunu `~1080 ms`'ye çıkarıyor ve araç başına gereksiz broadphase ağacı maliyeti yaratıyordu.
- **Karar:** `packages/sim-core/src/car-sim.ts` içinde pist köşeleri 64 segmentlik (`TRACK_CHUNK_SEGMENTS = 64`, ~95 m) dilimlere bölünür; ardışık parçalar sınır köşesini paylaşır ve her iki uçta `setPrevVertex` / `setNextVertex` hayalet köşeleri atanır. Her araç dünyasında yalnız `[carX - 40 m, carX + 40 m]` aralığıyla kesişen parçalar (1–3 fixture) canlı tutulur.
- **Sonuçlar:** 100 araç kurulum süresi `1079.91 ms → 44.28 ms` (24.4×) düştü; ek yerlerinde hayalet çarpışma olmaz; parça sınırı geçişi `car-sim.test.ts` içinde doğrulanır (`<= 3` aktif fixture).

## ADR-016 · `observe()` yer yüksekliğinde `world.rayCast` yerine `sampleGroundYAt(pos.x)`
- **Tarih:** 2026-12-21 · **Durum:** Kabul
- **Bağlam:** `docs/02-sim-core.md` §6 kanal 9 için aşağı yönlü 1 adet `rayCast` öngörür. Faz 1–2 pisti kesin monoton `x`'li olduğu (köprü/sarkıt/dikey basamak yok) için broadphase üzerinden ışın atma gereksiz yere `3.25 ms / 100 araç` harcıyordu.
- **Karar:** `pos.x ∈ [0, finishXM]` aralığında `clamp(pos.y - track.sampleGroundYAt(pos.x), 0, groundRayLengthM)` kullanılır (aralık dışında `groundRayLengthM`).
- **Sonuçlar:** `observe()` 10.0× hızlandı (`3.251 → 0.324 ms`). Araç zeminin üstündeyken `world.rayCast` ile `< 1e-4 m` eşdeğerdir (`car-sim.test.ts`). Fark notu: şasi merkezi anlık olarak zemin altına inerse (`pos.y < groundY`) ışın zemini ıskalayıp `5 m` döndürürken bu formül `0 m` döndürür.
- **Yeniden değerlendirme tetikleyicisi (Faz 3):** Pistte dikey basamak, köprü veya sarkıt parçaları açıldığında kanal 9 tekrar `world.rayCast` (veya hibrit sorgu) ile değiştirilmelidir.

