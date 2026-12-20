---
name: planck-vehicle-physics
description: Builds and tunes the EvoDrive 2D vehicle physics with Planck.js — one world per car, ChainShape track, polar triangle chassis, WheelJoint suspension and motors, mass updates, joint breakage, ray casts and stability guards. Use when writing or debugging createTrack, createCarSim, wheel/suspension/motor code, aero force application or physics invariants.
---

# Planck.js ile araç fiziği

Spesifikasyon: `docs/02-sim-core.md` §2–4, `docs/03-genome.md` §2, `docs/05-powertrain-aero.md`. Planck.js, Box2D'nin JS/TS yeniden yazımıdır; API'yi **kurulu sürümün `.d.ts` dosyasından doğrula** (sürümler arasında alan adları değişebilir). Aşağıdaki adlar planck 1.x içindir.

## Kurulum kalıpları

- **Dünya:** `new World({ gravity: Vec2(0, -9.81) })`; `allowSleep: false`. Her araç için bir dünya. `world.step(1/60, 8, 3)`.
- **Pist:** köşe dizisi bir kez üretilir; her dünyada `ground.createFixture(new Chain(vertices, false), { friction: 0.9, restitution: 0 })`. Chain, iç köşelerde hayalet çarpışmayı önler; tek tek `Edge` kullanma.
- **Şasi:** tek dinamik gövde; her ardışık köşe çifti + merkez için `new Polygon([Vec2(0,0), v_i, v_{i+1}])` fixture'ı. Köşeler saat yönü tersinde (CCW) olmalı, alan > 1e-4 m². Polygon başına en fazla 8 köşe.
- **Kendiyle çarpışma yok:** aracın tüm fixture'larında `filterGroupIndex: -1`.
- **Teker:** ayrı dinamik gövde, `Circle(r)` veya düzgün çokgen; konumu şasideki köşe noktası.
- **WheelJoint:** `world.createJoint(new WheelJoint({ enableMotor: true, maxMotorTorque, motorSpeed, frequencyHz, dampingRatio }, chassis, wheel, wheel.getPosition(), axis))`. `axis` şasi yerel aks açısından dünya koordinatına çevrilmiş birim vektör.
  - Yay frekansı adım frekansının çok altında kalmalı: 60 Hz adımda `frequencyHz ≤ 15` (bizim aralık 2–8 Hz). Üstü titreşir/patlar.
  - `motorSpeed` negatif = saat yönünde dönüş = +x'e ilerleme (tekerin yer ile temasında).

## Güç ünitesi ile tork (Faz 3+)

Motor hız kontrolü yerine tork uygulamak istersen iki yol var; birini seç ve ADR yaz:
1. **Motor ile:** `motorSpeed = sign(throttle) · ω_hedef_büyük`, `maxMotorTorque = |throttle| · τ_avail`. Box2D motoru torku sınıra kadar uygular; basit ve kararlı.
2. **Doğrudan:** `joint.enableMotor(false)` ve tekere `applyTorque(τ)` + şasiye `−τ` (tepki). Enerji hesabı daha şeffaf ama fren davranışını kendin kurarsın.

Enerji için `P = Σ τ_i · ω_i` her adımda gerçek uygulanan torkla hesaplanır (`joint.getMotorTorque(1/dt)`).

## Kütle ve parça değişimi

- Yakıt azalınca: ilgili fixture'da `setDensity(d)` → gövdede `resetMassData()`. Her adımda değil, 30 adımda bir.
- Aks kırılması: `world.destroyJoint(joint)`; referansı null'la, sonraki adımlarda o tekeri sürme.
- Elenen araç: tüm dünyayı bırak (referansları sil); tek tek gövde yok etmeye gerek yok.

## Kuvvetler

- Aero: panel orta noktasına `body.applyForce(F, worldPoint, true)`. 20 Hz'de hesaplanan kuvvet aradaki adımlarda **her adım tekrar** uygulanır (Box2D kuvvetleri her adımdan sonra sıfırlar).
- İtici: `applyForce` yerel yönün dünyaya çevrilmişiyle.

## Işın ve sorgular

- Zemine yükseklik: `world.rayCast(p1, p2, (fixture, point, normal, fraction) => …)`; yalnız pist fixture'ını kabul et (araç kendi fixture'larını görmesin), en yakın kesişimi dönmek için `fraction` döndür.
- İleri eğim: ışın atma; pist dizisinde ikili arama yeter.

## Kararlılık ve bekçiler

- Kütle oranı ≤ 10:1 (genom onarımı sağlar). Çok hafif büyük teker + çok ağır şasi titreşim yapar.
- Her adım sonunda şasi konumu/hızında `Number.isFinite` kontrolü; değilse `physics_error`.
- Hız > 80 m/s → `physics_error`. Bu bir hatanın belirtisidir, kırpma ile gizleme.
- Hızlı ince engel yoksa CCD (`bullet`) gerekmez; tünelleme görülürse önce adım başına yer değiştirmeyi (v·dt) teker yarıçapıyla karşılaştır.

## Testler

`docs/12-testing.md` §3: düşme, determinizm, bekçiler. Ek öneri: tek bir sabit genom için 600 adım sonrası konumun bilinen değere eşitliği (fizik regresyonu).
