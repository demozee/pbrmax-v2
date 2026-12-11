#!/usr/bin/env python3
"""
Pure-Python Binary FBX (v7400/v7500+) geometry extractor for Rock_LOD3.fbx.
Extracts triangulated positions, normals, UVs, and tangents into a compact JSON
for real-time WebGL PBR rendering with real Albedo, Normal, Roughness, and AO maps.
"""
import json
import math
import struct
import zlib
from pathlib import Path

FBX_PATH = Path("/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-demo/assets/rock/Rock_LOD3.fbx")
OUT_JSON = Path("/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-demo/assets/rock/rock_mesh.json")


def read_prop(data, off):
    t = chr(data[off])
    off += 1
    if t == 'Y':
        return struct.unpack_from('<h', data, off)[0], off + 2
    if t == 'C':
        return bool(data[off]), off + 1
    if t == 'I':
        return struct.unpack_from('<i', data, off)[0], off + 4
    if t == 'F':
        return struct.unpack_from('<f', data, off)[0], off + 4
    if t == 'D':
        return struct.unpack_from('<d', data, off)[0], off + 8
    if t == 'L':
        return struct.unpack_from('<q', data, off)[0], off + 8
    if t in ('S', 'R'):
        length = struct.unpack_from('<I', data, off)[0]
        off += 4
        val = data[off:off + length]
        if t == 'S':
            val = val.decode('utf-8', errors='replace')
        return val, off + length
    if t in ('f', 'd', 'l', 'i', 'b'):
        arr_len, enc, comp_len = struct.unpack_from('<III', data, off)
        off += 12
        raw = data[off:off + comp_len]
        off += comp_len
        if enc == 1:
            raw = zlib.decompress(raw)
        fmt_map = {'f': 'f', 'd': 'd', 'l': 'q', 'i': 'i', 'b': 'B'}
        arr = struct.unpack(f'<{arr_len}{fmt_map[t]}', raw)
        return arr, off
    raise ValueError(f"Unknown FBX prop type: {t!r} at {off}")


def read_node(data, off, is64):
    if is64:
        end_off, num_props, prop_len = struct.unpack_from('<QQQ', data, off)
        off += 24
        null_size = 25
    else:
        end_off, num_props, prop_len = struct.unpack_from('<III', data, off)
        off += 12
        null_size = 13
    name_len = data[off]
    off += 1
    if end_off == 0 and num_props == 0 and prop_len == 0 and name_len == 0:
        return None, off
    name = data[off:off + name_len].decode('utf-8', errors='replace')
    off += name_len
    props = []
    for _ in range(num_props):
        v, off = read_prop(data, off)
        props.append(v)
    children = []
    while off < end_off - null_size:
        child, off = read_node(data, off, is64)
        if child is None:
            break
        children.append(child)
    return {'name': name, 'props': props, 'children': children}, end_off


def find_first(nodes, name):
    for n in nodes:
        if n['name'] == name:
            return n
        res = find_first(n['children'], name)
        if res is not None:
            return res
    return None


def main():
    data = FBX_PATH.read_bytes()
    assert data.startswith(b'Kaydara FBX Binary'), "Not binary FBX"
    version = struct.unpack_from('<I', data, 23)[0]
    is64 = version >= 7500
    print(f"FBX version: {version} (64-bit={is64})")

    off = 27
    root = []
    while off < len(data) - 32:
        node, off = read_node(data, off, is64)
        if node is None:
            break
        root.append(node)

    geom = find_first(root, 'Geometry')
    assert geom is not None, "No Geometry node found"

    verts = find_first(geom['children'], 'Vertices')['props'][0]
    pvi = find_first(geom['children'], 'PolygonVertexIndex')['props'][0]

    uv_layer = find_first(geom['children'], 'LayerElementUV')
    uvs = find_first(uv_layer['children'], 'UV')['props'][0] if uv_layer else []
    uv_idx_node = find_first(uv_layer['children'], 'UVIndex') if uv_layer else None
    uv_idx = uv_idx_node['props'][0] if uv_idx_node else None
    uv_map_node = find_first(uv_layer['children'], 'MappingInformationType') if uv_layer else None
    uv_map = uv_map_node['props'][0] if uv_map_node else 'ByPolygonVertex'

    norm_layer = find_first(geom['children'], 'LayerElementNormal')
    norms = find_first(norm_layer['children'], 'Normals')['props'][0] if norm_layer else []
    norm_idx_node = find_first(norm_layer['children'], 'NormalsIndex') if norm_layer else None
    norm_idx = norm_idx_node['props'][0] if norm_idx_node else None
    norm_map_node = find_first(norm_layer['children'], 'MappingInformationType') if norm_layer else None
    norm_map = norm_map_node['props'][0] if norm_map_node else 'ByPolygonVertex'

    print(f"Raw vertices: {len(verts)//3}, PVI len: {len(pvi)}, UV map: {uv_map} ({len(uvs)//2}), Norm map: {norm_map}")

    # Normalize & center vertex coordinates
    xs = verts[0::3]
    ys = verts[1::3]
    zs = verts[2::3]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    cz = (min(zs) + max(zs)) * 0.5
    span = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) or 1.0
    scale = 2.28 / span
    print(f"Bounds center=({cx:.2f},{cy:.2f},{cz:.2f}), span={span:.2f}, scale={scale:.5f}")

    # Build deduplicated indexed triangles
    out_pos = []
    out_norm = []
    out_uv = []
    out_idx = []
    vmap = {}

    def get_v(vi, pv_i):
        # UV
        if uvs:
            ui = uv_idx[pv_i] if uv_idx is not None else (pv_i if uv_map == 'ByPolygonVertex' else vi)
            u = uvs[ui * 2]
            v = 1.0 - uvs[ui * 2 + 1]  # flip V for WebGL
        else:
            u, v = 0.0, 0.0
        # Normal
        if norms:
            ni = norm_idx[pv_i] if norm_idx is not None else (pv_i if norm_map == 'ByPolygonVertex' else vi)
            nx, ny, nz = norms[ni * 3], norms[ni * 3 + 1], norms[ni * 3 + 2]
        else:
            nx, ny, nz = 0.0, 1.0, 0.0

        key = (vi, round(u, 4), round(v, 4), round(nx, 3), round(ny, 3), round(nz, 3))
        if key in vmap:
            return vmap[key]
        idx = len(out_pos) // 3
        vmap[key] = idx
        x = (verts[vi * 3] - cx) * scale
        y = (verts[vi * 3 + 1] - cy) * scale
        z = (verts[vi * 3 + 2] - cz) * scale
        out_pos.extend([round(x, 4), round(y, 4), round(z, 4)])
        out_norm.extend([round(nx, 4), round(ny, 4), round(nz, 4)])
        out_uv.extend([round(u, 4), round(v, 4)])
        return idx

    poly = []
    for pv_i, raw_vi in enumerate(pvi):
        is_end = raw_vi < 0
        vi = (~raw_vi) if is_end else raw_vi
        poly.append((vi, pv_i))
        if is_end:
            # Fan triangulate polygon
            if len(poly) >= 3:
                v0 = get_v(poly[0][0], poly[0][1])
                for k in range(1, len(poly) - 1):
                    v1 = get_v(poly[k][0], poly[k][1])
                    v2 = get_v(poly[k + 1][0], poly[k + 1][1])
                    out_idx.extend([v0, v1, v2])
            poly = []

    vcount = len(out_pos) // 3
    tcount = len(out_idx) // 3
    print(f"Triangulated mesh: {vcount} vertices, {tcount} triangles (uint16 ok: {vcount < 65535})")

    # Compute smooth per-vertex tangents for true tangent-space normal mapping!
    tan_x = [0.0] * vcount
    tan_y = [0.0] * vcount
    tan_z = [0.0] * vcount
    for t in range(0, len(out_idx), 3):
        i0, i1, i2 = out_idx[t], out_idx[t + 1], out_idx[t + 2]
        x0, y0, z0 = out_pos[i0*3], out_pos[i0*3+1], out_pos[i0*3+2]
        x1, y1, z1 = out_pos[i1*3], out_pos[i1*3+1], out_pos[i1*3+2]
        x2, y2, z2 = out_pos[i2*3], out_pos[i2*3+1], out_pos[i2*3+2]
        u0, v0 = out_uv[i0*2], out_uv[i0*2+1]
        u1, v1 = out_uv[i1*2], out_uv[i1*2+1]
        u2, v2 = out_uv[i2*2], out_uv[i2*2+1]
        dx1, dy1, dz1 = x1 - x0, y1 - y0, z1 - z0
        dx2, dy2, dz2 = x2 - x0, y2 - y0, z2 - z0
        du1, dv1 = u1 - u0, v1 - v0
        du2, dv2 = u2 - u0, v2 - v0
        denom = du1 * dv2 - du2 * dv1
        if abs(denom) > 1e-8:
            f = 1.0 / denom
            tx = f * (dv2 * dx1 - dv1 * dx2)
            ty = f * (dv2 * dy1 - dv1 * dy2)
            tz = f * (dv2 * dz1 - dv1 * dz2)
            for idx_v in (i0, i1, i2):
                tan_x[idx_v] += tx
                tan_y[idx_v] += ty
                tan_z[idx_v] += tz

    out_tan = []
    for i in range(vcount):
        tx, ty, tz = tan_x[i], tan_y[i], tan_z[i]
        l = math.hypot(tx, ty, tz)
        if l < 1e-6:
            tx, ty, tz = 1.0, 0.0, 0.0
        else:
            tx /= l; ty /= l; tz /= l
        out_tan.extend([round(tx, 4), round(ty, 4), round(tz, 4)])

    payload = {
        'vcount': vcount,
        'tcount': tcount,
        'pos': out_pos,
        'norm': out_norm,
        'uv': out_uv,
        'tan': out_tan,
        'idx': out_idx
    }
    OUT_JSON.write_text(json.dumps(payload, separators=(',', ':')), encoding='utf-8')
    print(f"Wrote {OUT_JSON} ({OUT_JSON.stat().st_size:,} bytes)")


if __name__ == '__main__':
    main()
