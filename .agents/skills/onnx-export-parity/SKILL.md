---
name: onnx-export-parity
description: Exports EvoDrive PyTorch models (hazard CNN, GCN surrogate, PPO and GNN policies) to ONNX with normalization baked in, then proves numerical parity across PyTorch, onnxruntime (Python), onnxruntime-node and onnxruntime-web. Use whenever a model moves from python/ into packages/ml, apps/web or apps/lab.
---

# ONNX dışa aktarım ve eşitlik

Spesifikasyon: `docs/11-data-formats.md` §6, ADR-005.

## Dışa aktarım

- Modeli `eval()` moduna al; dropout/BatchNorm davranışı sabitlensin.
- Girdi normalleştirmesini (ortalama/std) modelin içine bir `nn.Module` katmanı olarak göm; tarafların ayrı normalleştirme kodu olmasın.
- `torch.onnx.export(model, example, path, input_names=[...], output_names=[...], dynamic_axes={"x": {0: "batch"}}, opset_version=<onnxruntime-web'in desteklediği sürüm>)`. Opset'i seçmeden önce kurulu `onnxruntime-web` sürümünün desteklediği operatörleri kontrol et.
- **Graflar (GCN, GNN politika):** dinamik graf yerine sabit maksimum düğüm (`N_max`) + düğüm maskesi + yoğun komşuluk matrisi `[batch, N_max, N_max]` girdisi. Normalleştirilmiş komşuluk (`D^{-1/2} Ã D^{-1/2}`) TS tarafında değil modelin içinde hesaplansın. Okumada (mean/max) maskeyi kullan; dolgu düğümleri sonucu değiştirmemeli (test et).
- `*.meta.json`: girdi/çıktı adları ve şekilleri, `N_max`, normalleştirme istatistikleri, eğitim verisi koşuları, metrikler, sha256.

## Eşitlik testleri (zorunlu)

1. **PyTorch ↔ onnxruntime (Python):** 256 rastgele + 256 gerçek örnek, `max |Δ| < 1e-4`.
2. **onnxruntime (Python) ↔ onnxruntime-node:** aynı örnekler JSON/ikili dosya ile Node'a, çıktılar geri; `max |Δ| < 1e-4`.
3. **Node ↔ Web:** Playwright içinde aynı test; WASM backend varsayılan. WebGPU/WebGL backend kullanılacaksa ayrıca test et (tolerans 1e-3 olabilir, raporla).
4. **Dolgu testi (graflar):** aynı graf farklı `N_max` dolgusuyla aynı skoru verir; düğüm sırası permütasyonu skoru değiştirmez.

## Çalışma zamanı

- `InferenceSession` uygulama başında bir kez oluşturulur ve tekrar kullanılır; her çağrıda yeni oturum açma.
- Toplu çıkarım: Worker'da araç başına değil, o anda hazır olan tüm araçların penceresiyle tek `run`.
- Çıkarım asenkrondur; simülasyon adımını bekletmemek için P5 bir sonraki kontrol adımında kullanılır (1 adım gecikme determinizme dahil edilir: aynı gecikme her koşuda aynı olmalı).
