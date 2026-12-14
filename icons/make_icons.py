# Regenerates icon-192.png, icon-512.png, apple-touch-icon.png (pure Python, no deps). Run: python icons/make_icons.py
import zlib, struct, os
def png(size):
    bg = (10, 132, 255); fg = (255, 255, 255)
    def inside(x, y):  # coordinates on a 512 grid
        rects = [(96,216,48,80),(368,216,48,80),(60,188,36,136),(416,188,36,136),(144,244,224,24)]
        return any(rx <= x < rx+w and ry <= y < ry+h for rx,ry,w,h in rects)
    rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            c = fg if inside(px*512//size, py*512//size) else bg
            row += bytes(c)
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t+d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
here = os.path.dirname(os.path.abspath(__file__))
for name, size in [('icon-192.png',192),('icon-512.png',512),('apple-touch-icon.png',180)]:
    open(os.path.join(here, name), 'wb').write(png(size))
