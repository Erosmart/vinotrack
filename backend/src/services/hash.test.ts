import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalJson, fileHash, payloadHash } from "./hash.js";

describe("canonicalJson", () => {
  it("produces identical output regardless of object key insertion order", () => {
    const a = { z: 1, a: 2, m: { y: true, x: false } };
    const b = { m: { x: false, y: true }, a: 2, z: 1 };

    expect(canonicalJson(a)).toBe('{"a":2,"m":{"x":false,"y":true},"z":1}');
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(payloadHash(a)).toBe(payloadHash(b));
  });

  it("orders object keys strictly by UTF-16 code units, independent of locale", () => {
    // UTF-16 code units:
    // "A" (65) < "B" (66) < "Z" (90) < "_" (95) < "a" (97) < "b" (98) < "f" (102) < "z" (122)
    // < "á" (225) < "ä" (228) < "é" (233) < "ñ" (241)
    // localeCompare in en-US/es-ES would interleave case and accented letters differently.
    const obj = {
      é: 1,
      f: 2,
      a: 3,
      B: 4,
      _: 5,
      Z: 6,
      ñ: 7,
      ä: 8,
      A: 9,
      b: 10,
      z: 11,
      á: 12,
    };

    expect(canonicalJson(obj)).toBe(
      '{"A":9,"B":4,"Z":6,"_":5,"a":3,"b":10,"f":2,"z":11,"á":12,"ä":8,"é":1,"ñ":7}',
    );

    // Explicitly verify UTF-16 code-unit ordering (surrogate pair 0xD83D < 0xE000)
    expect(canonicalJson({ "\uE000": 1, "😀": 2 })).toBe('{"😀":2,"\uE000":1}');
  });

  it("handles nested objects, arrays, primitives, escaping, and omits undefined object properties", () => {
    const value = {
      lot: "L-2026-0412",
      omitted: undefined,
      nested: {
        b: "line1\n\"quoted\"\\path",
        a: [1, -0, 13.5, null, true, false, { d: 4, c: undefined }],
        onlyUndefined: { x: undefined },
      },
      emptyArr: [],
      emptyObj: {},
    };

    expect(canonicalJson(value)).toBe(
      '{"emptyArr":[],"emptyObj":{},"lot":"L-2026-0412","nested":{"a":[1,0,13.5,null,true,false,{"d":4}],"b":"line1\\n\\"quoted\\"\\\\path","onlyUndefined":{}}}',
    );
  });

  it("supports null-prototype plain objects and shared non-circular references", () => {
    const shared = { b: 2, a: 1 };
    const nullProto = Object.create(null) as Record<string, unknown>;
    nullProto.second = shared;
    nullProto.first = shared;

    expect(canonicalJson(nullProto)).toBe('{"first":{"a":1,"b":2},"second":{"a":1,"b":2}}');
  });

  it("rejects top-level and array undefined values with TypeError", () => {
    expect(() => canonicalJson(undefined)).toThrow(TypeError);
    expect(() => canonicalJson([1, undefined, 3])).toThrow(TypeError);

    const sparse = new Array(2);
    sparse[0] = 1;
    expect(() => canonicalJson(sparse)).toThrow(TypeError);
  });

  it("rejects non-finite numbers everywhere with TypeError", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => canonicalJson(bad)).toThrow(TypeError);
      expect(() => canonicalJson([bad])).toThrow(TypeError);
      expect(() => canonicalJson({ value: bad })).toThrow(TypeError);
    }
  });

  it("rejects functions, symbols, bigints, non-plain objects, and circular references with TypeError", () => {
    const fn = () => 1;
    const sym = Symbol("s");
    const big = 42n;

    expect(() => canonicalJson(fn)).toThrow(TypeError);
    expect(() => canonicalJson({ fn })).toThrow(TypeError);
    expect(() => canonicalJson([fn])).toThrow(TypeError);

    expect(() => canonicalJson(sym)).toThrow(TypeError);
    expect(() => canonicalJson({ sym })).toThrow(TypeError);
    expect(() => canonicalJson([sym])).toThrow(TypeError);
    expect(() => canonicalJson({ [sym]: 1 })).toThrow(TypeError);

    expect(() => canonicalJson(big)).toThrow(TypeError);
    expect(() => canonicalJson({ big })).toThrow(TypeError);
    expect(() => canonicalJson([big])).toThrow(TypeError);

    expect(() => canonicalJson(new Date("2026-04-15T00:00:00.000Z"))).toThrow(TypeError);
    expect(() => canonicalJson(new Map([["a", 1]]))).toThrow(TypeError);
    expect(() => canonicalJson(new Set([1]))).toThrow(TypeError);
    expect(() => canonicalJson(/abc/)).toThrow(TypeError);
    expect(() => canonicalJson(new Uint8Array([1, 2, 3]))).toThrow(TypeError);

    const circularObj: Record<string, unknown> = { a: 1 };
    circularObj.self = circularObj;
    expect(() => canonicalJson(circularObj)).toThrow(TypeError);

    const circularArr: unknown[] = [];
    circularArr.push(circularArr);
    expect(() => canonicalJson(circularArr)).toThrow(TypeError);
  });
});

describe("payloadHash and fileHash", () => {
  it("matches known SHA-256 test vectors for fileHash", () => {
    // FIPS 180-4 known SHA-256 vectors
    expect(fileHash(Buffer.alloc(0))).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(fileHash(Buffer.from("abc", "utf8"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );

    const rawBytes = new Uint8Array([0x00, 0x01, 0xfe, 0xff]);
    expect(fileHash(rawBytes)).toBe(createHash("sha256").update(rawBytes).digest("hex"));
  });

  it("matches known SHA-256 vector for canonical payloadHash", () => {
    // sha256('{"a":1,"b":2}')
    const expected = "43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777";
    expect(payloadHash({ b: 2, a: 1, ignored: undefined })).toBe(expected);
    expect(payloadHash({ a: 1, b: 2 })).toBe(expected);
  });
});
