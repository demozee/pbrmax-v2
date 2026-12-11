#!/usr/bin/env python3
"""
Pure-Python Binary FBX (v7500) extractor + UV-seam-safe spatial vertex clustering
decimator for high-poly Peach.fbx (501K quads -> ~18K-24K triangles) for WebGL PBR.
"""
import json
import math
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import extract_fbx_rock as ex

FBX_PATH = Path("/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-demo/assets/peach/Peach.fbx")
OUT_JSON = Path("/Users/xijie/.gemini/antigravity/scratch/pbrmax-workshop-demo/assets/peach/peach_mesh.json")
GRID_RES = 76  # ~18K-25K triangles on a closed organic surface


def main():
    data = FBX_PATH.read_bytes()
    assert data.startswith(b'Kaydara FBX Binary'), "Not binary FBX"
    version = struct.unpack_from('<I', data, 23)[0]
    is64 = version >= 7500
    print(f"FBX version: {version} (64-bit={is64})")

    off = 27
    root = []
    while off < len(data) - 32:
        node, off = ex.read_node(data, off, is64)
        if node is None:
            break
        root.append(node)

    geom = ex.find_first(root, 'Geometry')
    assert geom is not None, "No Geometry node found"

    verts = ex.find_first(geom['children'], 'Vertices')['props'][0]
    pvi = ex.find_first(geom['children'], 'PolygonVertexIndex')['props'][0]

    uv_layer = ex.find_first(geom['children'], 'LayerElementUV')
    uvs = ex.find_first(uv_layer['children'], 'UV')['props'][0] if uv_layer else []
    uv_idx_node = ex.find_first(uv_layer['children'], 'UVIndex') if uv_layer else None
    uv_idx = uv_idx_node['props'][0] if uv_idx_node else None
    uv_map_node = ex.find_first(uv_layer['children'], 'MappingInformationType') if uv_layer else None
    uv_map = uv_map_node['props'][0] if uv_map_node else 'ByPolygonVertex'

    norm_layer = ex.find_first(geom['children'], 'LayerElementNormal')
    norms = ex.find_first(norm_layer['children'], 'Normals')['props'][0] if norm_layer else []
    norm_idx_node = ex.find_first(norm_layer['children'], 'NormalsIndex') if norm_layer else None
    norm_idx = norm_idx_node['props'][0] if norm_idx_node else None
    norm_map_node = ex.find_first(norm_layer['children'], 'MappingInformationType') if norm_layer else None
    norm_map = norm_map_node['props'][0] if norm_map_node else 'ByPolygonVertex'

    nv = len(verts) // 3
    print(f"Raw vertices: {nv}, PVI len: {len(pvi)}, UV map: {uv_map} ({len(uvs)//2}), Norm map: {norm_map}")

    xs = verts[0::3]
    ys = verts[1::3]
    zs = verts[2::3]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    cz = (min_z + max_z) * 0.5
    span = max(max_x - min_x, max_y - min_y, max_z - min_z) or 1.0
    scale = 2.05 / span
    print(f"Bounds X=[{min_x:.2f},{max_x:.2f}] Y=[{min_y:.2f},{max_y:.2f}] Z=[{min_z:.2f},{max_z:.2f}] span={span:.2f}")

    # Step 1: Map each original vertex to a spatial cell (gx, gy, gz)
    # Accumulate average position per spatial cell (guarantees watertight mesh)
    cell_of_v = [None] * nv
    cell_pos = {}  # cell -> [sx, sy, sz, count]
    inv_span = GRID_RES / span
    for i in range(nv):
        x, y, z = verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]
        gx = int((x - min_x) * inv_span)
        gy = int((y - min_y) * inv_span)
        gz = int((z - min_z) * inv_span)
        c = (gx, gy, gz)
        cell_of_v[i] = c
        acc = cell_pos.get(c)
        if acc is None:
            cell_pos[c] = [x, y, z, 1]
        else:
            acc[0] += x
            acc[1] += y
            acc[2] += z
            acc[3] += 1

    print(f"Spatial clusters: {len(cell_pos)}")

    # Compute normalized center position for each spatial cell
    cell_xyz = {}
    for c, acc in cell_pos.items():
        inv_n = 1.0 / acc[3]
        cell_xyz[c] = (
            (acc[0] * inv_n - cx) * scale,
            (acc[1] * inv_n - cy) * scale,
            (acc[2] * inv_n - cz) * scale,
        )

    # Step 2: Walk polygons, collapse vertices inside same spatial cell,
    # keeping distinct UV islands per cell (by coarse UV bucket) so seams stay clean.
    # Accumulate averaged normal & UV per (cell, uv_bucket).
    vkey_to_id = {}
    v_acc = []  # [cell, snx, sny, snz, su, sv, count]
    raw_tris = []  # list of (id0, id1, id2)

    def get_corner_uv_norm(vi, pv_i):
        if uvs:
            ui = uv_idx[pv_i] if uv_idx is not None else (pv_i if uv_map == 'ByPolygonVertex' else vi)
            u = uvs[ui * 2]
            v = 1.0 - uvs[ui * 2 + 1]
        else:
            u, v = 0.0, 0.0
        if norms:
            ni = norm_idx[pv_i] if norm_idx is not None else (pv_i if norm_map == 'ByPolygonVertex' else vi)
            nx, ny, nz = norms[ni * 3], norms[ni * 3 + 1], norms[ni * 3 + 2]
        else:
            nx, ny, nz = 0.0, 1.0, 0.0
        return u, v, nx, ny, nz

    def register_corner(vi, pv_i):
        c = cell_of_v[vi]
        u, v, nx, ny, nz = get_corner_uv_norm(vi, pv_i)
        # Coarse UV bucket (16x16 grid) keeps vertices on opposite sides of a UV seam separate
        uvb = (int(u * 16.0), int(v * 16.0))
        key = (c, uvb)
        vid = vkey_to_id.get(key)
        if vid is None:
            vid = len(v_acc)
            vkey_to_id[key] = vid
            v_acc.append([c, nx, ny, nz, u, v, 1])
        else:
            rec = v_acc[vid]
            rec[1] += nx
            rec[2] += ny
            rec[3] += nz
            rec[4] += u
            rec[5] += v
            rec[6] += 1
        return vid, c

    seen_tris = set()
    poly = []
    for pv_i, raw_vi in enumerate(pvi):
        is_end = raw_vi < 0
        vi = (~raw_vi) if is_end else raw_vi
        poly.append((vi, pv_i))
        if is_end:
            if len(poly) >= 3:
                # Check quickly if polygon spans at least 3 distinct spatial cells
                c0 = cell_of_v[poly[0][0]]
                for k in range(1, len(poly) - 1):
                    c1 = cell_of_v[poly[k][0]]
                    c2 = cell_of_v[poly[k + 1][0]]
                    if c0 == c1 or c1 == c2 or c0 == c2:
                        continue
                    id0, _ = register_corner(poly[0][0], poly[0][1])
                    id1, _ = register_corner(poly[k][0], poly[k][1])
                    id2, _ = register_corner(poly[k + 1][0], poly[k + 1][1])
                    if id0 == id1 or id1 == id2 or id0 == id2:
                        continue
                    # Deduplicate identical triangles
                    tkey = tuple(sorted((id0, id1, id2)))
                    if tkey in seen_tris:
                        continue
                    seen_tris.add(tkey)
                    raw_tris.append((id0, id1, id2))
            poly = []

    vcount = len(v_acc)
    tcount = len(raw_tris)
    print(f"Decimated mesh: {vcount} vertices, {tcount} triangles (uint16 ok: {vcount < 65535})")

    out_pos = []
    out_norm = []
    out_uv = []
    for rec in v_acc:
        c, snx, sny, snz, su, sv, cnt = rec
        px, py, pz = cell_xyz[c]
        out_pos.extend([round(px, 4), round(py, 4), round(pz, 4)])
        nl = math.hypot(snx, sny, snz) or 1.0
        out_norm.extend([round(snx / nl, 4), round(sny / nl, 4), round(snz / nl, 4)])
        out_uv.extend([round(su / cnt, 4), round(sv / cnt, 4)])

    out_idx = []
    for i0, i1, i2 in raw_tris:
        out_idx.extend([i0, i1, i2])

    # Compute smooth per-vertex tangents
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
        'idx': out_idx,
    }
    OUT_JSON.write_text(json.dumps(payload, separators=(',', ':')), encoding='utf-8')
    print(f"Wrote {OUT_JSON} ({OUT_JSON.stat().st_size:,} bytes)")


if __name__ == '__main__':
    main()
