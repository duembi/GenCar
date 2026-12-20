/**
 * Pure-JavaScript deterministic math library ported from SunSoft FDLIBM 5.3
 * (http://www.netlib.org/fdlibm) for bit-exact cross-environment physics
 * determinism across differing V8 / CPU versions (ADR-011).
 *
 * Notice (FDLIBM 5.3):
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunSoft, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 *
 * Design guarantees:
 * - Never reads or mutates global Math.{sin,cos,tan,atan2,exp,log,pow}.
 * - Only uses IEEE-754 arithmetic, Math.abs, Math.sqrt, Math.floor, Math.imul.
 * - Zero heap allocations per call (module-level pre-allocated scratch buffers).
 */

const _buf = new ArrayBuffer(8);
const _f64 = new Float64Array(_buf);
const _u32 = new Uint32Array(_buf);
const _i32 = new Int32Array(_buf);
_f64[0] = 1.0;
const _HI = _u32[1] === 0x3ff00000 ? 1 : 0;
const _LO = 1 - _HI;

function fromBits(hi: number, lo: number): number {
  _u32[_HI] = hi >>> 0;
  _u32[_LO] = lo >>> 0;
  return _f64[0] ?? 0;
}

function getHigh(x: number): number {
  _f64[0] = x;
  return _i32[_HI] ?? 0;
}

function getLow(x: number): number {
  _f64[0] = x;
  return _u32[_LO] ?? 0;
}

function setHigh(x: number, hi: number): number {
  _f64[0] = x;
  _i32[_HI] = hi | 0;
  return _f64[0] ?? 0;
}

function setLow(x: number, lo: number): number {
  _f64[0] = x;
  _u32[_LO] = lo >>> 0;
  return _f64[0] ?? 0;
}

function makeDouble(hi: number, lo: number): number {
  _i32[_HI] = hi | 0;
  _u32[_LO] = lo >>> 0;
  return _f64[0] ?? 0;
}

/**
 * Formats an IEEE-754 Float64 as a big-endian 16-digit lowercase hex string
 * prefixed with `0x` (e.g. `0xbfe75aa131bce02b`).
 */
export function float64ToHex(x: number): string {
  _f64[0] = x;
  const hi = (_u32[_HI] ?? 0).toString(16).padStart(8, '0');
  const lo = (_u32[_LO] ?? 0).toString(16).padStart(8, '0');
  return `0x${hi}${lo}`;
}

// ---------------------------------------------------------------------------
// Shared FDLIBM 5.3 constants (exact IEEE-754 bit patterns)
// ---------------------------------------------------------------------------

const ZERO = 0.0;
const HALF = 0.5;
const ONE = 1.0;
const TWO24 = fromBits(0x41700000, 0x00000000); // 1.67772160000000000000e+07
const TWON24 = fromBits(0x3e700000, 0x00000000); // 5.96046447753906250000e-08
const TWO54 = fromBits(0x43500000, 0x00000000); // 1.80143985094819840000e+16
const HUGE = 1.0e300;
const TINY = 1.0e-300;

// k_sin.c
const S1 = fromBits(0xbfc55555, 0x55555549); // -1.66666666666666324348e-01
const S2 = fromBits(0x3f811111, 0x1110f8a6); //  8.33333333332248946124e-03
const S3 = fromBits(0xbf2a01a0, 0x19c161d5); // -1.98412698298579493134e-04
const S4 = fromBits(0x3ec71de3, 0x57b1fe7d); //  2.75573137070700676789e-06
const S5 = fromBits(0xbe5ae5e6, 0x8a2b9ceb); // -2.50507602534068634195e-08
const S6 = fromBits(0x3de5d93a, 0x5acfd57c); //  1.58969099521155010221e-10

// k_cos.c
const C1 = fromBits(0x3fa55555, 0x5555554c); //  4.16666666666666019037e-02
const C2 = fromBits(0xbf56c16c, 0x16c15177); // -1.38888888888741095749e-03
const C3 = fromBits(0x3efa01a0, 0x19cb1590); //  2.48015872894767294178e-05
const C4 = fromBits(0xbe927e4f, 0x809c52ad); // -2.75573143513906633035e-07
const C5 = fromBits(0x3e21ee9e, 0xbdb4b1c4); //  2.08757232129817482790e-09
const C6 = fromBits(0xbda8fae9, 0xbe8838d4); // -1.13596475577881948265e-11

// k_tan.c
const PIO4 = fromBits(0x3fe921fb, 0x54442d18); // 7.85398163397448278999e-01
const PIO4LO = fromBits(0x3c81a626, 0x33145c07); // 3.06161699786838301793e-17
const T0 = fromBits(0x3fd55555, 0x55555563);
const T1 = fromBits(0x3fc11111, 0x1110fe7a);
const T2 = fromBits(0x3faba1ba, 0x1bb341fe);
const T3 = fromBits(0x3f9664f4, 0x8406d637);
const T4 = fromBits(0x3f8226e3, 0xe96e8493);
const T5 = fromBits(0x3f6d6d22, 0xc9560328);
const T6 = fromBits(0x3f57dbc8, 0xfee08315);
const T7 = fromBits(0x3f4344d8, 0xf2f26501);
const T8 = fromBits(0x3f3026f7, 0x1a8d1068);
const T9 = fromBits(0x3f147e88, 0xa03792a6);
const T10 = fromBits(0x3f12b80f, 0x32f0a7e9);
const T11 = fromBits(0xbef375cb, 0xdb605373);
const T12 = fromBits(0x3efb2a70, 0x74bf7ad4);

// e_rem_pio2.c
const INVPIO2 = fromBits(0x3fe45f30, 0x6dc9c883); // 2/pi
const PIO2_1 = fromBits(0x3ff921fb, 0x54400000); // first 33 bits of pi/2
const PIO2_1T = fromBits(0x3dd0b461, 0x1a626331); // pi/2 - pio2_1
const PIO2_2 = fromBits(0x3dd0b461, 0x1a600000); // second 33 bits of pi/2
const PIO2_2T = fromBits(0x3ba3198a, 0x2e037073); // pi/2 - (pio2_1 + pio2_2)
const PIO2_3 = fromBits(0x3ba3198a, 0x2e000000); // third 33 bits of pi/2
const PIO2_3T = fromBits(0x397b839a, 0x252049c1); // pi/2 - (pio2_1 + pio2_2 + pio2_3)

// High 32 bits of (k+1)*pi/2 for k=0..31 (e_rem_pio2.c)
const NPIO2_HW = new Int32Array([
  0x3ff921fb, 0x400921fb, 0x4012d97c, 0x401921fb, 0x401f6a7a, 0x4022d97c, 0x4025fdbb, 0x402921fb,
  0x402c463a, 0x402f6a7a, 0x4031475c, 0x4032d97c, 0x40346b9c, 0x4035fdbb, 0x40378fdb, 0x403921fb,
  0x403ab41b, 0x403c463a, 0x403dd85a, 0x403f6a7a, 0x40407e4c, 0x4041475c, 0x4042106c, 0x4042d97c,
  0x4043a28c, 0x40446b9c, 0x404534ac, 0x4045fdbb, 0x4046c6cb, 0x40478fdb, 0x404858eb, 0x404921fb,
]);

// 1584 bits of 2/pi in 24-bit chunks (e_rem_pio2.c)
const TWO_OVER_PI = new Int32Array([
  0xa2f983, 0x6e4e44, 0x1529fc, 0x2757d1, 0xf534dd, 0xc0db62, 0x95993c, 0x439041, 0xfe5163,
  0xabdebb, 0xc561b7, 0x246e3a, 0x424dd2, 0xe00649, 0x2eea09, 0xd1921c, 0xfe1deb, 0x1cb129,
  0xa73ee8, 0x8235f5, 0x2ebb44, 0x84e99c, 0x7026b4, 0x5f7e41, 0x3991d6, 0x398353, 0x39f49c,
  0x845f8b, 0xbdf928, 0x3b1ff8, 0x97ffde, 0x05980f, 0xef2f11, 0x8b5a0a, 0x6d1f6d, 0x367ecf,
  0x27cb09, 0xb74f46, 0x3f669e, 0x5fea2d, 0x7527ba, 0xc7ebe5, 0xf17b3d, 0x0739f7, 0x8a5292,
  0xea6bfb, 0x5fb11f, 0x8d5d08, 0x560330, 0x46fc7b, 0x6babf0, 0xcfbc20, 0x9af436, 0x1da9e3,
  0x91615e, 0xe61b08, 0x659985, 0x5f14a0, 0x68408d, 0xffd880, 0x4d7327, 0x310606, 0x1556ca,
  0x73a8c9, 0x60e27b, 0xc08c6b,
]);

// k_rem_pio2.c
const INIT_JK = new Int32Array([2, 3, 4, 6]); // initial value of jk for prec = 0..3
const PIO2_CHUNKS = new Float64Array([
  fromBits(0x3ff921fb, 0x40000000),
  fromBits(0x3e74442d, 0x00000000),
  fromBits(0x3cf84698, 0x80000000),
  fromBits(0x3b78cc51, 0x60000000),
  fromBits(0x39f01b83, 0x80000000),
  fromBits(0x387a2520, 0x40000000),
  fromBits(0x36e38222, 0x80000000),
  fromBits(0x3569f31d, 0x00000000),
]);

// s_atan.c
const ATANHI = new Float64Array([
  fromBits(0x3fddac67, 0x0561bb4f), // atan(0.5) hi
  fromBits(0x3fe921fb, 0x54442d18), // atan(1.0) hi
  fromBits(0x3fef730b, 0xd281f69b), // atan(1.5) hi
  fromBits(0x3ff921fb, 0x54442d18), // atan(inf) hi
]);
const ATANLO = new Float64Array([
  fromBits(0x3c7a2b7f, 0x222f65e2), // atan(0.5) lo
  fromBits(0x3c81a626, 0x33145c07), // atan(1.0) lo
  fromBits(0x3c700788, 0x7af0cbbd), // atan(1.5) lo
  fromBits(0x3c91a626, 0x33145c07), // atan(inf) lo
]);
const AT0 = fromBits(0x3fd55555, 0x5555550d);
const AT1 = fromBits(0xbfc99999, 0x9998ebc4);
const AT2 = fromBits(0x3fc24924, 0x920083ff);
const AT3 = fromBits(0xbfbc71c6, 0xfe231671);
const AT4 = fromBits(0x3fb745cd, 0xc54c206e);
const AT5 = fromBits(0xbfb3b0f2, 0xaf749a6d);
const AT6 = fromBits(0x3fb10d66, 0xa0d03d51);
const AT7 = fromBits(0xbfadde2d, 0x52defd9a);
const AT8 = fromBits(0x3fa97b4b, 0x24760deb);
const AT9 = fromBits(0xbfa2b444, 0x2c6a6c2f);
const AT10 = fromBits(0x3f90ad3a, 0xe322da11);

// e_atan2.c
const PI_O_4 = fromBits(0x3fe921fb, 0x54442d18);
const PI_O_2 = fromBits(0x3ff921fb, 0x54442d18);
const PI_VAL = fromBits(0x400921fb, 0x54442d18);
const PI_LO = fromBits(0x3ca1a626, 0x33145c07);

// e_log.c
const LN2_HI = fromBits(0x3fe62e42, 0xfee00000);
const LN2_LO = fromBits(0x3dea39ef, 0x35793c76);
const LG1 = fromBits(0x3fe55555, 0x55555593);
const LG2 = fromBits(0x3fd99999, 0x9997fa04);
const LG3 = fromBits(0x3fd24924, 0x94229359);
const LG4 = fromBits(0x3fcc71c5, 0x1d8e78af);
const LG5 = fromBits(0x3fc74664, 0x96cb03de);
const LG6 = fromBits(0x3fc39a09, 0xd078c69f);
const LG7 = fromBits(0x3fc2f112, 0xdf3e5244);

// e_exp.c
const EXP_HALF_POS = 0.5;
const EXP_HALF_NEG = -0.5;
const LN2HI_POS = fromBits(0x3fe62e42, 0xfee00000);
const LN2HI_NEG = fromBits(0xbfe62e42, 0xfee00000);
const LN2LO_POS = fromBits(0x3dea39ef, 0x35793c76);
const LN2LO_NEG = fromBits(0xbdea39ef, 0x35793c76);
const INVLN2 = fromBits(0x3ff71547, 0x652b82fe);
const O_THRESHOLD = fromBits(0x40862e42, 0xfefa39ef); //  7.09782712893383973096e+02
const U_THRESHOLD = fromBits(0xc0874910, 0xd52d3051); // -7.45133219101941108420e+02
const P1 = fromBits(0x3fc55555, 0x5555553e);
const P2 = fromBits(0xbf66c16c, 0x16bebd93);
const P3 = fromBits(0x3f11566a, 0xaf25de2c);
const P4 = fromBits(0xbebbbd41, 0xc5d26bf1);
const P5 = fromBits(0x3e663769, 0x72bea4d0);

// ---------------------------------------------------------------------------
// Pre-allocated scratch buffers for zero-allocation range reduction
// ---------------------------------------------------------------------------

let _remY0 = 0.0;
let _remY1 = 0.0;
const _tx = new Float64Array(3);
const _f = new Float64Array(20);
const _q = new Float64Array(20);
const _fq = new Float64Array(20);
const _iq = new Int32Array(20);

// ---------------------------------------------------------------------------
// Kernel functions (k_sin.c, k_cos.c, k_tan.c, k_rem_pio2.c, e_rem_pio2.c)
// ---------------------------------------------------------------------------

function kernelSin(x: number, y: number, iy: number): number {
  const ix = getHigh(x) & 0x7fffffff;
  if (ix < 0x3e400000) {
    // |x| < 2**-27
    if ((x | 0) === 0) {
      return x;
    }
  }
  const z = x * x;
  const v = z * x;
  const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  if (iy === 0) {
    return x + v * (S1 + z * r);
  }
  return x - (z * (HALF * y - v * r) - y - v * S1);
}

function kernelCos(x: number, y: number): number {
  const ix = getHigh(x) & 0x7fffffff;
  if (ix < 0x3e400000) {
    // |x| < 2**-27
    if ((x | 0) === 0) {
      return ONE;
    }
  }
  const z = x * x;
  const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3fd33333) {
    // |x| < 0.3
    return ONE - (0.5 * z - (z * r - x * y));
  }
  let qx: number;
  if (ix > 0x3fe90000) {
    // |x| > 0.78125
    qx = 0.28125;
  } else {
    qx = makeDouble(ix - 0x00200000, 0); // x / 4
  }
  const hz = 0.5 * z - qx;
  const a = ONE - qx;
  return a - (hz - (z * r - x * y));
}

function kernelTan(x: number, y: number, iy: number): number {
  const hx = getHigh(x);
  const ix = hx & 0x7fffffff;
  if (ix < 0x3e300000) {
    // |x| < 2**-28
    if ((x | 0) === 0) {
      if ((ix | getLow(x) | (iy + 1)) === 0) {
        return ONE / Math.abs(x);
      }
      return iy === 1 ? x : -ONE / x;
    }
  }
  let xc = x;
  let yc = y;
  if (ix >= 0x3fe59428) {
    // |x| >= 0.6744
    if (hx < 0) {
      xc = -xc;
      yc = -yc;
    }
    const z = PIO4 - xc;
    const w = PIO4LO - yc;
    xc = z + w;
    yc = 0.0;
  }
  const z = xc * xc;
  const w = z * z;
  // Break x^5*(T1+x^2*T2+...) into even and odd powers
  const r = T1 + w * (T3 + w * (T5 + w * (T7 + w * (T9 + w * T11))));
  const v = z * (T2 + w * (T4 + w * (T6 + w * (T8 + w * (T10 + w * T12)))));
  const s = z * xc;
  let u = yc + z * (s * (r + v) + yc);
  u += T0 * s;
  const ww = xc + u;
  if (ix >= 0x3fe59428) {
    const v2 = iy;
    return (1 - ((hx >>> 30) & 2)) * (v2 - 2.0 * (xc - ((ww * ww) / (ww + v2) - u)));
  }
  if (iy === 1) {
    return ww;
  }
  // -1 / (x + r) accurately
  const z2 = setLow(ww, 0);
  const v2 = u - (z2 - xc);
  const a = -ONE / ww;
  const t = setLow(a, 0);
  return t + a * (ONE + t * z2 + t * v2);
}

/**
 * Port of FDLIBM 5.3 `__kernel_rem_pio2` (k_rem_pio2.c) with prec = 2 (double).
 * Stores reduced (y0, y1) in module-level `_remY0`, `_remY1` and returns n mod 8.
 */
function kernelRemPio2(nx: number, e0: number): number {
  const jk = INIT_JK[2] ?? 4; // prec = 2 -> jk = 4
  const jp = jk;
  const jx = nx - 1;
  const jv = Math.max(0, Math.floor((e0 - 3) / 24));
  let q0 = e0 - 24 * (jv + 1);

  let j = jv - jx;
  const m = jx + jk;
  for (let i = 0; i <= m; i += 1, j += 1) {
    _f[i] = j < 0 ? ZERO : (TWO_OVER_PI[j] ?? 0);
  }

  for (let i = 0; i <= jk; i += 1) {
    let fw = 0.0;
    for (j = 0; j <= jx; j += 1) {
      fw += (_tx[j] ?? 0) * (_f[jx + i - j] ?? 0);
    }
    _q[i] = fw;
  }

  let jz = jk;
  let n = 0;
  let ih = 0;
  let z = 0.0;
  let fw = 0.0;

  for (;;) {
    // Distill q[] into iq[] reversely
    let i = 0;
    let k = jz;
    for (z = _q[jz] ?? 0; k > 0; i += 1, k -= 1) {
      fw = Math.floor(TWON24 * z);
      _iq[i] = Math.floor(z - TWO24 * fw);
      z = (_q[k - 1] ?? 0) + fw;
    }

    // Compute n
    z = scalbn(z, q0);
    z -= 8.0 * Math.floor(z * 0.125); // trim off integer >= 8
    n = Math.floor(z);
    z -= n;
    ih = 0;

    if (q0 > 0) {
      i = (_iq[jz - 1] ?? 0) >> (24 - q0);
      n += i;
      _iq[jz - 1] = (_iq[jz - 1] ?? 0) - (i << (24 - q0));
      ih = (_iq[jz - 1] ?? 0) >> (23 - q0);
    } else if (q0 === 0) {
      ih = (_iq[jz - 1] ?? 0) >> 23;
    } else if (z >= 0.5) {
      ih = 2;
    }

    if (ih > 0) {
      n += 1;
      let carry = 0;
      for (i = 0; i < jz; i += 1) {
        j = _iq[i] ?? 0;
        if (carry === 0) {
          if (j !== 0) {
            carry = 1;
            _iq[i] = 0x1000000 - j;
          }
        } else {
          _iq[i] = 0xffffff - j;
        }
      }
      if (q0 > 0) {
        switch (q0) {
          case 1:
            _iq[jz - 1] = (_iq[jz - 1] ?? 0) & 0x7fffff;
            break;
          case 2:
            _iq[jz - 1] = (_iq[jz - 1] ?? 0) & 0x3fffff;
            break;
        }
      }
      if (ih === 2) {
        z = ONE - z;
        if (carry !== 0) {
          z -= scalbn(ONE, q0);
        }
      }
    }

    // Check if recomputation is needed
    if (z === ZERO) {
      j = 0;
      for (i = jz - 1; i >= jk; i -= 1) {
        j |= _iq[i] ?? 0;
      }
      if (j === 0) {
        for (k = 1; (_iq[jk - k] ?? 0) === 0; k += 1) {
          // find nonzero leading chunk
        }
        for (i = jz + 1; i <= jz + k; i += 1) {
          _f[jx + i] = TWO_OVER_PI[jv + i] ?? 0;
          fw = 0.0;
          for (j = 0; j <= jx; j += 1) {
            fw += (_tx[j] ?? 0) * (_f[jx + i - j] ?? 0);
          }
          _q[i] = fw;
        }
        jz += k;
        continue;
      }
    }
    break;
  }

  // Chop off zero terms
  if (z === 0.0) {
    jz -= 1;
    q0 -= 24;
    while ((_iq[jz] ?? 0) === 0) {
      jz -= 1;
      q0 -= 24;
    }
  } else {
    z = scalbn(z, -q0);
    if (z >= TWO24) {
      fw = Math.floor(TWON24 * z);
      _iq[jz] = Math.floor(z - TWO24 * fw);
      jz += 1;
      q0 += 24;
      _iq[jz] = Math.floor(fw);
    } else {
      _iq[jz] = Math.floor(z);
    }
  }

  // Convert integer "bit" chunk to floating-point value
  fw = scalbn(ONE, q0);
  for (let i = jz; i >= 0; i -= 1) {
    _q[i] = fw * (_iq[i] ?? 0);
    fw *= TWON24;
  }

  // Compute PIo2[0,...,jp]*q[jz,...,0]
  for (let i = jz; i >= 0; i -= 1) {
    fw = 0.0;
    for (let k = 0; k <= jp && k <= jz - i; k += 1) {
      fw += (PIO2_CHUNKS[k] ?? 0) * (_q[i + k] ?? 0);
    }
    _fq[jz - i] = fw;
  }

  // Compress fq[] into (y0, y1) for prec = 2
  fw = 0.0;
  for (let i = jz; i >= 0; i -= 1) {
    fw += _fq[i] ?? 0;
  }
  _remY0 = ih === 0 ? fw : -fw;
  fw = (_fq[0] ?? 0) - fw;
  for (let i = 1; i <= jz; i += 1) {
    fw += _fq[i] ?? 0;
  }
  _remY1 = ih === 0 ? fw : -fw;
  return n & 7;
}

/**
 * Exact binary scaling `x * 2^n` (s_scalbn.c) with zero external Math.pow.
 */
function scalbn(x: number, n: number): number {
  let hx = getHigh(x);
  const lx = getLow(x);
  let k = (hx & 0x7ff00000) >> 20;
  if (k === 0) {
    if ((lx | (hx & 0x7fffffff)) === 0) {
      return x;
    }
    const xs = x * TWO54;
    hx = getHigh(xs);
    k = ((hx & 0x7ff00000) >> 20) - 54;
    if (n < -50000) {
      return TINY * xs;
    }
    return scalbnFromParts(hx, getLow(xs), k, n);
  }
  if (k === 0x7ff) {
    return x + x;
  }
  return scalbnFromParts(hx, lx, k, n);
}

function scalbnFromParts(hx: number, lx: number, kIn: number, n: number): number {
  let k = kIn + n;
  if (k > 0x7fe) {
    return HUGE * (hx < 0 ? -HUGE : HUGE);
  }
  if (k > 0) {
    return makeDouble((hx & 0x800fffff) | (k << 20), lx);
  }
  if (k <= -54) {
    if (n > 50000) {
      return HUGE * (hx < 0 ? -HUGE : HUGE);
    }
    return TINY * (hx < 0 ? -TINY : TINY);
  }
  k += 54;
  return makeDouble((hx & 0x800fffff) | (k << 20), lx) * fromBits(0x3c900000, 0x00000000); // 2^-54
}

/**
 * Port of FDLIBM 5.3 `__ieee754_rem_pio2` (e_rem_pio2.c).
 * Writes reduced (y0, y1) to `_remY0`, `_remY1` and returns n.
 */
function remPio2(x: number): number {
  const hx = getHigh(x);
  const ix = hx & 0x7fffffff;

  if (ix <= 0x3fe921fb) {
    // |x| ~<= pi/4, no reduction needed
    _remY0 = x;
    _remY1 = 0;
    return 0;
  }

  if (ix < 0x4002d97c) {
    // |x| < 3*pi/4, special case n = +-1
    if (hx > 0) {
      const z = x - PIO2_1;
      if (ix !== 0x3ff921fb) {
        _remY0 = z - PIO2_1T;
        _remY1 = z - _remY0 - PIO2_1T;
      } else {
        const z2 = z - PIO2_2;
        _remY0 = z2 - PIO2_2T;
        _remY1 = z2 - _remY0 - PIO2_2T;
      }
      return 1;
    }
    const z = x + PIO2_1;
    if (ix !== 0x3ff921fb) {
      _remY0 = z + PIO2_1T;
      _remY1 = z - _remY0 + PIO2_1T;
    } else {
      const z2 = z + PIO2_2;
      _remY0 = z2 + PIO2_2T;
      _remY1 = z2 - _remY0 + PIO2_2T;
    }
    return -1;
  }

  if (ix <= 0x413921fb) {
    // |x| ~<= 2^19 * (pi/2), Cody-Waite medium-size reduction
    const t = Math.abs(x);
    const n = Math.floor(t * INVPIO2 + HALF);
    const fn = n;
    let r = t - fn * PIO2_1;
    let w = fn * PIO2_1T;
    if (n < 32 && ix !== (NPIO2_HW[n - 1] ?? 0)) {
      _remY0 = r - w;
    } else {
      const j = ix >> 20;
      _remY0 = r - w;
      let i = j - ((getHigh(_remY0) >> 20) & 0x7ff);
      if (i > 16) {
        const t2 = r;
        w = fn * PIO2_2;
        r = t2 - w;
        w = fn * PIO2_2T - (t2 - r - w);
        _remY0 = r - w;
        i = j - ((getHigh(_remY0) >> 20) & 0x7ff);
        if (i > 49) {
          const t3 = r;
          w = fn * PIO2_3;
          r = t3 - w;
          w = fn * PIO2_3T - (t3 - r - w);
          _remY0 = r - w;
        }
      }
    }
    _remY1 = r - _remY0 - w;
    if (hx < 0) {
      _remY0 = -_remY0;
      _remY1 = -_remY1;
      return -n;
    }
    return n;
  }

  // Infinite or NaN
  if (ix >= 0x7ff00000) {
    _remY0 = x - x;
    _remY1 = _remY0;
    return 0;
  }

  // Full Payne-Hanek reduction for huge finite |x| > 2^19 * (pi/2)
  const e0 = (ix >> 20) - 1046; // e0 = ilogb(z) - 23
  let z = setHigh(x, ix - (e0 << 20));
  let i = 0;
  for (; i < 2; i += 1) {
    const ti = Math.floor(z);
    _tx[i] = ti;
    z = (z - ti) * TWO24;
  }
  _tx[2] = z;
  let nx = 3;
  while ((_tx[nx - 1] ?? 0) === ZERO) {
    nx -= 1;
  }
  const n = kernelRemPio2(nx, e0);
  if (hx < 0) {
    _remY0 = -_remY0;
    _remY1 = -_remY1;
    return -n;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Public deterministic math API (FDLIBM 5.3)
// ---------------------------------------------------------------------------

/** Deterministic sine (FDLIBM 5.3 `s_sin.c`). */
export function detSin(x: number): number {
  // Zero-allocation fast path for common small angles (exact same formula as k_sin.c iy=0)
  if (x >= -0.7853981 && x <= 0.7853981) {
    if (x >= 7.450580596923828e-9 || x <= -7.450580596923828e-9) {
      const z = x * x;
      const v = z * x;
      const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
      return x + v * (S1 + z * r);
    }
    return x;
  }
  const ix = getHigh(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) {
    return kernelSin(x, 0.0, 0);
  }
  if (ix >= 0x7ff00000) {
    return x - x; // NaN or Inf -> NaN
  }
  const n = remPio2(x);
  switch (n & 3) {
    case 0:
      return kernelSin(_remY0, _remY1, 1);
    case 1:
      return kernelCos(_remY0, _remY1);
    case 2:
      return -kernelSin(_remY0, _remY1, 1);
    default:
      return -kernelCos(_remY0, _remY1);
  }
}

/** Deterministic cosine (FDLIBM 5.3 `s_cos.c`). */
export function detCos(x: number): number {
  // Zero-allocation fast path for |x| < 0.3 (exact same formula as k_cos.c)
  if (x >= -0.2999999 && x <= 0.2999999) {
    if (x >= 7.450580596923828e-9 || x <= -7.450580596923828e-9) {
      const z = x * x;
      const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
      return ONE - (0.5 * z - z * r);
    }
    return ONE;
  }
  const ix = getHigh(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) {
    return kernelCos(x, 0.0);
  }
  if (ix >= 0x7ff00000) {
    return x - x; // NaN or Inf -> NaN
  }
  const n = remPio2(x);
  switch (n & 3) {
    case 0:
      return kernelCos(_remY0, _remY1);
    case 1:
      return -kernelSin(_remY0, _remY1, 1);
    case 2:
      return -kernelCos(_remY0, _remY1);
    default:
      return kernelSin(_remY0, _remY1, 1);
  }
}

/** Deterministic tangent (FDLIBM 5.3 `s_tan.c`). */
export function detTan(x: number): number {
  const ix = getHigh(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) {
    return kernelTan(x, 0.0, 1);
  }
  if (ix >= 0x7ff00000) {
    return x - x;
  }
  const n = remPio2(x);
  return kernelTan(_remY0, _remY1, 1 - ((n & 1) << 1));
}

/** Deterministic arctangent (FDLIBM 5.3 `s_atan.c`). */
export function detAtan(xIn: number): number {
  let x = xIn;
  const hx = getHigh(x);
  const ix = hx & 0x7fffffff;
  if (ix >= 0x44100000) {
    // |x| >= 2^66
    if (ix > 0x7ff00000 || (ix === 0x7ff00000 && getLow(x) !== 0)) {
      return x + x; // NaN
    }
    const ah3 = ATANHI[3] ?? 0;
    const al3 = ATANLO[3] ?? 0;
    return hx > 0 ? ah3 + al3 : -ah3 - al3;
  }
  let id: number;
  if (ix < 0x3fdc0000) {
    // |x| < 0.4375
    if (ix < 0x3e200000) {
      // |x| < 2^-29
      if (HUGE + x > ONE) {
        return x;
      }
    }
    id = -1;
  } else {
    x = Math.abs(x);
    if (ix < 0x3ff30000) {
      // |x| < 1.1875
      if (ix < 0x3fe60000) {
        // 7/16 <= |x| < 11/16
        id = 0;
        x = (2.0 * x - ONE) / (2.0 + x);
      } else {
        // 11/16 <= |x| < 19/16
        id = 1;
        x = (x - ONE) / (x + ONE);
      }
    } else if (ix < 0x40038000) {
      // |x| < 2.4375
      id = 2;
      x = (x - 1.5) / (ONE + 1.5 * x);
    } else {
      // 2.4375 <= |x| < 2^66
      id = 3;
      x = -1.0 / x;
    }
  }
  const z = x * x;
  const w = z * z;
  const s1 = z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))));
  const s2 = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))));
  if (id < 0) {
    return x - x * (s1 + s2);
  }
  const zOut = (ATANHI[id] ?? 0) - (x * (s1 + s2) - (ATANLO[id] ?? 0) - x);
  return hx < 0 ? -zOut : zOut;
}

/** Deterministic two-argument arctangent (FDLIBM 5.3 `e_atan2.c`). */
export function detAtan2(y: number, x: number): number {
  const hx = getHigh(x);
  const ix = hx & 0x7fffffff;
  const lx = getLow(x);
  const hy = getHigh(y);
  const iy = hy & 0x7fffffff;
  const ly = getLow(y);

  // x or y is NaN
  if (
    ix > 0x7ff00000 ||
    (ix === 0x7ff00000 && lx !== 0) ||
    iy > 0x7ff00000 ||
    (iy === 0x7ff00000 && ly !== 0)
  ) {
    return x + y;
  }
  // x === 1.0
  if (((hx - 0x3ff00000) | lx) === 0) {
    return detAtan(y);
  }
  const m = ((hy >> 31) & 1) | ((hx >> 30) & 2); // 2*sign(x) + sign(y)

  // y === +-0
  if ((iy | ly) === 0) {
    switch (m) {
      case 0:
      case 1:
        return y; // atan(+-0, +anything) = +-0
      case 2:
        return PI_VAL + TINY; // atan(+0, -anything) = pi
      default:
        return -PI_VAL - TINY; // atan(-0, -anything) = -pi
    }
  }
  // x === +-0
  if ((ix | lx) === 0) {
    return hy < 0 ? -PI_O_2 - TINY : PI_O_2 + TINY;
  }
  // x is INF
  if (ix === 0x7ff00000) {
    if (iy === 0x7ff00000) {
      switch (m) {
        case 0:
          return PI_O_4 + TINY;
        case 1:
          return -PI_O_4 - TINY;
        case 2:
          return 3.0 * PI_O_4 + TINY;
        default:
          return -3.0 * PI_O_4 - TINY;
      }
    }
    switch (m) {
      case 0:
        return ZERO;
      case 1:
        return -ZERO;
      case 2:
        return PI_VAL + TINY;
      default:
        return -PI_VAL - TINY;
    }
  }
  // y is INF
  if (iy === 0x7ff00000) {
    return hy < 0 ? -PI_O_2 - TINY : PI_O_2 + TINY;
  }

  // Compute y / x
  const k = (iy - ix) >> 20;
  let z: number;
  if (k > 60) {
    z = PI_O_2 + 0.5 * PI_LO; // |y/x| > 2^60
  } else if (hx < 0 && k < -60) {
    z = 0.0; // |y|/x < -2^60
  } else {
    z = detAtan(Math.abs(y / x));
  }
  switch (m) {
    case 0:
      return z; // atan(+, +)
    case 1:
      return -z; // atan(-, +)
    case 2:
      return PI_VAL - (z - PI_LO); // atan(+, -)
    default:
      return z - PI_LO - PI_VAL; // atan(-, -)
  }
}

/** Deterministic natural logarithm (FDLIBM 5.3 `e_log.c`). */
export function detLog(xIn: number): number {
  let x = xIn;
  let hx = getHigh(x);
  const lx = getLow(x);
  let k = 0;

  if (hx < 0x00100000) {
    // x < 2^-1022
    if (((hx & 0x7fffffff) | lx) === 0) {
      return -TWO54 / ZERO; // log(+-0) = -inf
    }
    if (hx < 0) {
      return (x - x) / ZERO; // log(-x) = NaN
    }
    k -= 54;
    x *= TWO54; // subnormal -> normal
    hx = getHigh(x);
  }
  if (hx >= 0x7ff00000) {
    return x + x;
  }
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  x = setHigh(x, hx | (i ^ 0x3ff00000)); // normalize x or x/2
  k += i >> 20;
  const f = x - 1.0;

  if ((0x000fffff & (2 + hx)) < 3) {
    // |f| < 2^-20
    if (f === ZERO) {
      if (k === 0) {
        return ZERO;
      }
      const dk = k;
      return dk * LN2_HI + dk * LN2_LO;
    }
    const r = f * f * (0.5 - (1.0 / 3.0) * f);
    if (k === 0) {
      return f - r;
    }
    const dk = k;
    return dk * LN2_HI - (r - dk * LN2_LO - f);
  }

  const s = f / (2.0 + f);
  const dk = k;
  const z = s * s;
  const i2 = hx - 0x6147a;
  const w = z * z;
  const j = 0x6b851 - hx;
  const t1 = w * (LG2 + w * (LG4 + w * LG6));
  const t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
  const i3 = i2 | j;
  const r = t2 + t1;
  if (i3 > 0) {
    const hfsq = 0.5 * f * f;
    if (k === 0) {
      return f - (hfsq - s * (hfsq + r));
    }
    return dk * LN2_HI - (hfsq - (s * (hfsq + r) + dk * LN2_LO) - f);
  }
  if (k === 0) {
    return f - s * (f - r);
  }
  return dk * LN2_HI - (s * (f - r) - dk * LN2_LO - f);
}

/** Deterministic exponential (FDLIBM 5.3 `e_exp.c`). */
export function detExp(xIn: number): number {
  let x = xIn;
  const hx0 = getHigh(x);
  const xsb = (hx0 >>> 31) & 1; // sign bit
  const hx = hx0 & 0x7fffffff;

  // Filter out non-finite argument
  if (hx >= 0x40862e42) {
    // if |x| >= 709.78...
    if (hx >= 0x7ff00000) {
      if (((hx & 0xfffff) | getLow(x)) !== 0) {
        return x + x; // NaN
      }
      return xsb === 0 ? x : 0.0; // exp(+inf)=+inf, exp(-inf)=0
    }
    if (x > O_THRESHOLD) {
      return HUGE * HUGE; // overflow
    }
    if (x < U_THRESHOLD) {
      return TINY * TINY; // underflow -> 0
    }
  }

  let k = 0;
  let hi = 0.0;
  let lo = 0.0;
  if (hx > 0x3fd62e42) {
    // |x| > 0.5 * ln2
    if (hx < 0x3ff0a2b2) {
      // |x| < 1.5 * ln2
      hi = x - (xsb === 0 ? LN2HI_POS : LN2HI_NEG);
      lo = xsb === 0 ? LN2LO_POS : LN2LO_NEG;
      k = 1 - xsb - xsb;
    } else {
      k = Math.trunc(INVLN2 * x + (xsb === 0 ? EXP_HALF_POS : EXP_HALF_NEG));
      const t = k;
      hi = x - t * LN2HI_POS;
      lo = t * LN2LO_POS;
    }
    x = hi - lo;
  } else if (hx < 0x3e300000) {
    // |x| < 2^-28
    if (HUGE + x > ONE) {
      return ONE + x;
    }
  }

  const t = x * x;
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) {
    return ONE - ((x * c) / (c - 2.0) - x);
  }
  const y = ONE - (lo - (x * c) / (2.0 - c) - hi);
  if (k >= -1021) {
    return setHigh(y, getHigh(y) + (k << 20));
  }
  return setHigh(y, getHigh(y) + ((k + 1000) << 20)) * fromBits(0x01700000, 0x00000000); // 2^-1000
}

/** Deterministic trig provider passed to `@evodrive/shared`'s `decodeMorph()`. */
export const DET_TRIG = {
  sin: detSin,
  cos: detCos,
} as const;
