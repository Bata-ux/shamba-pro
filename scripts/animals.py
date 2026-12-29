"""Sculpts the farm animals and writes public/farm/animals.json.

Each animal is a set of rounded limbs blended into one skin, then simplified until it is light enough for a phone.
Run: pip install numpy scikit-image fast-simplification && python3 scripts/animals.py
"""
import base64, json, pathlib
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification

rng = np.random.default_rng(4)
def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255

def limb(p, a, b, ra, rb, sq=(1, 1, 1)):
    """Distance to a tapering limb from a to b. sq squeezes it along x, y, z."""
    q = p / np.array(sq); a, b = np.array(a) / sq, np.array(b) / sq
    ab = b - a
    t = np.clip(((q - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return (np.linalg.norm(q - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)) * min(sq)

def blend(ds, k):
    d = ds[0]
    for e in ds[1:]:
        h = np.clip(0.5 + 0.5 * (e - d) / k, 0, 1)
        d = e + (d - e) * h - k * h * (1 - h)
    return d

def noise(p, scale, seed):
    r = np.random.default_rng(seed); v = np.zeros(len(p))
    for _ in range(7):
        w = r.normal(size=3) * scale; v += np.sin(p @ w + r.uniform(0, 6.3))
    return v / 7

def both(parts): return parts + [((a[0], a[1], -a[2]), (b[0], b[1], -b[2]), *r) for a, b, *r in parts]

def cow(head='up', horns=0.16, hump=0.0, slim=1.0):
    body = [((-.68, 1.08, 0), (.5, 1.08, 0), .37 * slim, .36 * slim, (1, 1.08, .88)), ((-.2, .92, 0), (.15, .92, 0), .33 * slim, .33 * slim, (1, 1, .95)),
            ((-.78, 1.26, .12), (-.78, 1.26, -.12), .2, .2), ((.5, 1.25, 0), (.62, 1.05, 0), .28, .27, (1, 1.1, .8))]
    if hump: body.append(((.42, 1.52, 0), (.5, 1.5, 0), hump, hump, (1, 1, .7)))
    H = np.array((1.12, 1.62, 0)) if head == 'up' else np.array((1.22, .5, 0))
    M = H + (np.array((.36, -.2, 0)) if head == 'up' else np.array((.17, -.36, 0)))
    body += [((.55, 1.2, 0), tuple(H - (.05, .02, 0)), .27, .16, (1, 1, .75)), (tuple(H), tuple(M), .165, .1, (1, 1, .9))]
    legs = both([((.5, .95, .17), (.52, .5, .18), .14, .08), ((.52, .5, .18), (.5, .08, .18), .072, .06), ((.5, .07, .18), (.53, .03, .18), .075, .08),
                 ((-.72, 1.0, .18), (-.68, .56, .2), .19, .085), ((-.68, .56, .2), (-.78, .1, .2), .075, .06), ((-.78, .07, .2), (-.75, .03, .2), .075, .08)])
    up = np.array((0, .1, 0)) if head == 'up' else np.array((.1, .06, 0))
    ears = both([(tuple(H + up * .4 + (0, 0, .12)), tuple(H + up * .3 + (-.04, 0, .33)), .05, .035, (.6, 1, 1))])
    hs = []
    if horns:
        out = .12 + horns * .7
        a, b, c = H + up + (0, .02, .07), H + up + (0, .06 + horns * .35, out), H + up + (.02, .08 + horns * 1.25, out * 1.05)
        r = .032 + horns * .045
        hs = both([(tuple(a), tuple(b), r, r * .9), (tuple(b), tuple(c), r * .9, .012)])
    tail = [((-1.0, 1.35, 0), (-1.08, .9, 0), .04, .028), ((-1.08, .9, 0), (-1.09, .55, 0), .035, .055)]
    udder = [((-.42, .74, 0), (-.3, .72, 0), .16, .14)]
    return dict(groups=[body + legs, ears, tail, udder, hs, eyes(H + ((.13, .035, .125) if head == 'up' else (.1, -.06, .125)), .034)], k=.09, muzzle=M, box=((-1.35, -.06, -1.05), (1.75, 2.75, 1.05)))

def eyes(at, r): return both([(tuple(at), tuple(at), r, r)])

def small(kind):
    if kind == 'goat':
        H, M = np.array((.62, 1.0, 0)), np.array((.83, .88, 0))
        g = [[((-.36, .66, 0), (.3, .68, 0), .2, .19, (1, 1.1, .85)), ((.32, .74, 0), tuple(H), .15, .09, (1, 1, .8)), (tuple(H), tuple(M), .095, .055)]
             + both([((.28, .58, .09), (.29, .3, .1), .07, .038), ((.29, .3, .1), (.28, .03, .1), .036, .036), ((-.38, .62, .1), (-.35, .34, .1), .1, .042), ((-.35, .34, .1), (-.41, .03, .1), .036, .036)]),
             both([(tuple(H + (-.02, .04, .06)), tuple(H + (-.06, -.03, .2)), .032, .022)]), [((-.55, .8, 0), (-.63, .92, 0), .045, .025)],
             [((-.2, .47, 0), (-.16, .46, 0), .08, .07)], both([(tuple(H + (-.03, .07, .03)), tuple(H + (-.13, .22, .06)), .024, .01)])]
        return dict(groups=g + [eyes(H + (.05, .03, .07), .018)], k=.05, muzzle=M, box=((-.8, -.04, -.35), (1.05, 1.35, .35)))
    if kind == 'sheep':
        H, M = np.array((.56, .88, 0)), np.array((.76, .74, 0))
        g = [[((-.34, .62, 0), (.28, .64, 0), .29, .28, (1, .95, .95)), ((.3, .7, 0), tuple(H - (.04, 0, 0)), .19, .12)]
             + both([((.24, .5, .11), (.24, .03, .11), .06, .038), ((-.36, .5, .11), (-.38, .03, .11), .075, .038)]),
             both([(tuple(H + (-.04, .03, .1)), tuple(H + (-.07, -.02, .25)), .04, .028)]), [((-.62, .66, 0), (-.68, .45, 0), .05, .04)], [(tuple(H), tuple(M), .1, .065)], []]
        return dict(groups=g + [eyes(H + (.06, .02, .078), .017)], k=.06, muzzle=M, box=((-.85, -.04, -.4), (.95, 1.15, .4)), wool=.022)
    if kind == 'chicken':
        H = np.array((.16, .42, 0)); M = H + (.09, -.015, 0)
        g = [[((-.08, .24, 0), (.07, .24, 0), .115, .105, (1, 1.05, .9)), ((.08, .28, 0), tuple(H), .075, .045)], both([((-.12, .27, .09), (.04, .24, .095), .05, .06, (1, 1, .5))]),
             [((-.16, .29, 0), (-.27, .43, 0), .07, .035, (1, 1, .5))], [(tuple(H + (-.01, .05, 0)), tuple(H + (.02, .06, 0)), .022, .02, (1, 1, .5)), (tuple(H + (.04, -.05, 0)), tuple(H + (.035, -.07, 0)), .014, .014)],
             both([((-.01, .15, .045), (0, .02, .045), .013, .011), ((-.02, .012, .045), (.06, .01, .05), .011, .009)]) + [(tuple(H + (.03, 0, 0)), tuple(M), .02, .006)]]
        return dict(groups=g + [eyes(H + (.025, .015, .036), .009)], k=.03, muzzle=M, box=((-.35, -.02, -.17), (.32, .56, .17)))
    if kind == 'turkey':
        H = np.array((.27, .62, 0)); M = H + (.09, -.02, 0)
        fan = [((-.17, .36, 0), (-.17 - .27 * np.sin(a) , .36 + .33 * np.cos(a), .3 * np.sin(b)), .05, .06, (.5, 1, 1)) for a, b in ((.5, -.9), (.45, -.45), (.4, 0), (.45, .45), (.5, .9), (.95, -1.1), (.95, 1.1))]
        g = [[((-.1, .32, 0), (.1, .33, 0), .19, .175, (1, 1.05, .95)), ((.14, .38, 0), (.2, .5, 0), .1, .05)], both([((-.17, .33, .14), (.08, .31, .15), .08, .09, (1, 1, .5))]),
             fan, [((.2, .5, 0), tuple(H), .042, .04), (tuple(H + (.05, -.03, 0)), tuple(H + (.07, -.13, 0)), .018, .014)],
             both([((-.01, .17, .07), (0, .02, .07), .018, .015), ((-.02, .014, .07), (.09, .012, .08), .014, .01)]) + [(tuple(H + (.03, 0, 0)), tuple(M), .022, .007)]]
        return dict(groups=g + [eyes(H + (.02, .012, .036), .009)], k=.035, muzzle=M, box=((-.6, -.02, -.45), (.48, .8, .45)))
    H = np.array((.2, .25, 0)); M = H + (.07, -.02, 0)
    g = [[((-.12, .14, 0), (.06, .13, 0), .12, .09), ((.08, .16, 0), tuple(H), .08, .065), (tuple(H), tuple(M), .062, .042)] + both([((.1, .08, .05), (.13, .02, .05), .035, .022), ((-.12, .08, .08), (-.04, .02, .085), .06, .024)]),
         both([(tuple(H + (-.02, .05, .025)), tuple(H + (-.08, .19, .04)), .024, .015, (1, 1, .6))]), [((-.24, .15, 0), (-.25, .16, 0), .04, .04)], [], []]
    return dict(groups=g + [eyes(H + (.03, .02, .05), .013)], k=.03, muzzle=M, box=((-.33, -.02, -.16), (.33, .52, .16)))

def build(name, m, coat, tris, res):
    lo, hi = map(np.array, m['box']); step = (hi - lo).max() / res
    ax = [np.arange(a, b, step) for a, b in zip(lo, hi)]
    p = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    ds = [blend([limb(p, *x) for x in g], m['k'] if i == 0 else m['k'] * .5) for i, g in enumerate(m['groups']) if g]
    d = ds[0]
    for e in ds[1:]: d = blend([d, e], m['k'] * (.35 if e is not ds[-1] else .08))
    v, f, _, _ = marching_cubes(d, 0); v = v * step + lo
    if m.get('wool'):
        n = noise(v, 38, 9); v = v + np.stack([n] * 3, 1) * (v - [0, .62, 0]) * m['wool'] * 2 * (v[:, 1:2] > .3)
    v, f = fast_simplification.simplify(v.astype('f4'), f.astype('i4'), 1 - tris / len(f))
    t = v[f]; assert np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() > 0, 'inside out'
    part = np.stack([blend([limb(v, *x) for x in g], .02) if g else np.full(len(v), 9.) for g in m['groups']], 1).argmin(1)
    c = np.clip(coat(v, part, m), 0, 1)
    # Bellies and legs catch less sky.
    h = (v[:, 1] - v[:, 1].min()) / np.ptp(v[:, 1]); c = c * (.84 + .16 * np.clip(h * 1.7, 0, 1))[:, None]
    lo, span = v.min(0), np.ptp(v, 0).max()
    q = np.round((v - lo) / span * 65535).astype('<u2')
    b = lambda a: base64.b64encode(a.tobytes()).decode()
    print(name, len(v), 'points', len(f), 'faces')
    return dict(lo=lo.round(4).tolist(), span=round(float(span), 4), p=b(q), c=b((c * 255).astype('u1')), i=b(f.astype('<u2')))

def hide(base, patch=None, amount=0., scale=5., seed=1, muzzle='#3a2f2a', hoof='#2b221c', part={}):
    base, muzzle, hoof = hexc(base), hexc(muzzle), hexc(hoof)
    def f(v, g, m):
        c = np.tile(base, (len(v), 1))
        if patch: c[noise(v * [1, 1, 1.6], scale, seed) > amount] = hexc(patch)
        c *= 1 + noise(v, 22, 3)[:, None] * .1
        for k, h in part.items(): c[g == k] = hexc(h)
        c[g == 5] = hexc('#100b08')
        near = np.linalg.norm(v - m['muzzle'], axis=1); size = np.ptp(v[:, 1])
        c[near < size * .075] = muzzle; c[v[:, 1] < size * .035] = hoof
        return c
    return f

def boer(v, g, m):
    """A white goat with a red-brown head and neck and a white blaze."""
    c = hide('#f6f1e6', part={4: '#8b7a66'})(v, g, m)
    head = (v[:, 0] > .43) & (v[:, 1] > .72) & (g != 4) & (g != 5)
    c[head] = hexc('#7a3a1f'); c[head & (abs(v[:, 2]) < .028) & (v[:, 1] > .9)] = hexc('#f6f1e6')
    return c

HORN = '#e6dcc4'
CLOSE = 5  # The animal page shows one animal large, from its own finer file.
def both_sizes(name, m, coat, tris, res):
    if 'graze' not in name:
        big = build(name + ' close', m, coat, tris * CLOSE, res * 2)
        (dst / f'close-{name}.json').write_text(json.dumps({name: big}, separators=(',', ':')))
    return build(name, m, coat, tris, res)
dst = pathlib.Path(__file__).parent.parent / 'public/farm'
out = {
    'cattle': both_sizes('cattle', cow(), hide('#fffaf0', '#231c18', .02, 4.2, 5, '#d9a79a', part={3: '#e3ab9d', 4: HORN}), 2600, 120),
    'cattle-graze': both_sizes('cattle-graze', cow('down'), hide('#fffaf0', '#231c18', -.03, 4.2, 11, '#d9a79a', part={3: '#e3ab9d', 4: HORN}), 2600, 120),
    'ankole': both_sizes('ankole', cow(horns=.72, hump=.12, slim=.92), hide('#8a4322', part={3: '#a8674c', 4: '#efe6d0'}), 2800, 130),
    'ankole-graze': both_sizes('ankole-graze', cow('down', horns=.62, hump=.12, slim=.92), hide('#7d3b1e', part={3: '#a8674c', 4: '#efe6d0'}), 2800, 130),
    'goat': both_sizes('goat', small('goat'), hide('#c98f5a', '#f0e6d6', .12, 9, 3, part={4: '#8b7a66'}), 1700, 100),
    'boer': both_sizes('boer', small('goat'), boer, 1700, 100),
    'sheep': both_sizes('sheep', small('sheep'), hide('#ebe3d2', part={3: '#4a3f38', 1: '#4a3f38'}), 1900, 100),
    'chicken': both_sizes('chicken', small('chicken'), hide('#a8542c', '#7a3519', .1, 40, 2, '#e0a030', '#d99a2b', part={2: '#2c241f', 3: '#c8281e', 4: '#dfa233'}), 1300, 90),
    'turkey': both_sizes('turkey', small('turkey'), hide('#26221f', '#4a4038', .22, 34, 6, '#c9b9a0', '#8a7a68', part={1: '#3a332d', 2: '#5a4634', 3: '#c23a3a', 4: '#9a8874'}), 1700, 100),
    'rabbit': both_sizes('rabbit', small('rabbit'), hide('#b79f86', '#e9e0d3', .35, 18, 5, '#e9d9cb', '#a58d74', part={1: '#c7a693', 2: '#f4efe6'}), 1000, 90),
}
(dst / 'animals.json').write_text(json.dumps(out, separators=(',', ':')))
