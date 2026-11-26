#!/usr/bin/env python3
"""Check or remove photo metadata (GPS location, camera info) from JPEG files.

  python3 tools/photo_meta.py check src/assets/img/*.jpg
  python3 tools/photo_meta.py strip src/assets/img/new-photo.jpg

Note: stripping also removes the orientation tag, so look at the photo afterwards
and rotate it with `sips -r 90` if it comes out sideways.
"""
import struct
import sys


def segments(b):
    i = 2
    while i < len(b) and b[i] == 0xFF:
        m = b[i + 1]
        if m == 0xDA:  # image data starts: no more metadata
            yield m, i, len(b)
            return
        length = struct.unpack(">H", b[i + 2:i + 4])[0]
        yield m, i, i + 2 + length
        i += 2 + length


def has_gps(b):
    for m, s, e in segments(b):
        if m == 0xE1 and b[s + 4:s + 10] == b"Exif\0\0":
            t = b[s + 10:e]
            en = "<" if t[:2] == b"II" else ">"
            off = struct.unpack(en + "I", t[4:8])[0]
            n = struct.unpack(en + "H", t[off:off + 2])[0]
            for k in range(n):
                tag = struct.unpack(en + "H", t[off + 2 + 12 * k:off + 4 + 12 * k])[0]
                if tag == 0x8825:  # GPS info
                    return True
    return False


def strip(path):
    b = open(path, "rb").read()
    out = bytearray(b[:2])
    for m, s, e in segments(b):
        if 0xE1 <= m <= 0xEF and m != 0xEE:  # APP1-APP15: EXIF, XMP, maker notes...
            continue
        out += b[s:e]
    open(path, "wb").write(out)


if __name__ == "__main__":
    cmd, paths = sys.argv[1], sys.argv[2:]
    for p in paths:
        if cmd == "strip":
            strip(p)
        print(p, "HAS GPS" if has_gps(open(p, "rb").read()) else "no GPS")
