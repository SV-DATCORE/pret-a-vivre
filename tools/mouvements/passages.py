# Les passages entre deux marches : l'arrivée en pose, l'enchaînement des poses, la sortie en demi-tour et la volte sans arrêt.
# Chaque passage commence et finit exactement dans la marche : l'application les met bout à bout sans rien fondre.
import math


from appuis import level, pivot, plant, rested, step
from corps import BREATH, LATEST, blended, breathing, clamp, flung, settle, smooth, turned
from ecart import beside
from poses import SWAP, around
from rig import FPS, ROOT, SIDES

NEUTRAL = {'L': (0.1, 0.0, 6), 'R': (-0.1, 0.0, -6)}  # pieds d'un corps debout, pendant un tour : il tourne autour de ses pointes
TRAIL, SPOT = 2.5, 7  # retard du buste puis de la tête dans un tour, en images
RAISED = 4  # au-delà, le talon est déjà levé, en degrés
CATCH = 9  # images avant la fin d'un passage où la tête rattrape le corps
LIMIT = 62  # une tête ne se retourne pas davantage, en degrés
SWIRL = 0.9  # bras ouverts par degré et par image de rotation


def mixed(keys):
    """Une valeur qui glisse d'une clé à l'autre : [(image, valeur), …]."""
    def at(f):
        before = [k for k in keys if k[0] <= f]
        after = [k for k in keys if k[0] > f]
        if not before or not after:
            return (before[-1] if before else after[0])[1]
        (a, u), (b, v) = before[-1], after[0]
        return u + (v - u) * smooth((f - a) / (b - a))
    return at


class Passage:
    """Un geste écrit en deux fois : les pieds, la racine et le bassin d'abord, puis le corps, image par image."""

    def __init__(self, g):
        self.g, self.heights, self.moves = g, [], []

    def body(self, make, end=math.inf):
        """`make(image)` : le corps, sans les retards d'un tour. `end` : image où la marche reprend, la tête droite."""
        g = self.g
        g.refresh()
        yaw = lambda f: math.degrees(g.read(ROOT, 'rot', 1, f))
        for f in range(-3, g.frames + 4):
            late = smooth((end - f) / CATCH)
            trunk = (yaw(f - TRAIL) - yaw(f)) * late
            head = max(-LIMIT, min(LIMIT, yaw(f - SPOT) - yaw(f) - trunk)) * late
            swirl = min(16, abs(yaw(f + 1) - yaw(f - 1)) / 2 * SWIRL)
            for name, q in flung(turned(make(f), trunk, head), swirl).items():
                g.turn(name, f, q)

    def root(self, frame, x, z):
        self.g.place(ROOT, frame, (x, 0, z), (0, 2))

    def yaw(self, frame, degrees):
        self.g.key(ROOT, 'rot', 1, frame, math.radians(degrees))

    def finish(self):
        wish = mixed(self.heights) if self.heights else lambda f: 0
        level(self.g, lambda f: wish(f) - self.dip(f))

    def dip(self, frame):
        """De combien les genoux plient en plus, en mètres."""
        return 0


def landing(length):
    """Durée d'un geste dont même les mains sont arrivées après `length` images."""
    return length - LATEST * min(1, length / 18)


class Phrase(Passage):
    """Les poses d'une tendance. `beat` : durée d'un temps, en images ; `poses` : celles des temps, dans l'ordre."""

    def __init__(self, g, beats, beat, poses, allure=None, frozen=False, once=False):
        super().__init__(g)
        self.beats, self.beat, self.allure, self.frozen, self.once = beats, beat, allure, frozen, once
        self.centre, self.turned = (0.0, 0.0), 0.0
        self.poses = poses

    def spot(self, pose, s):
        return around(pose.feet[s]['spot'], self.centre, self.turned)

    def hips(self, frame, pose):
        self.g.place('hips', frame, pose.hips, (0, 2))
        self.heights.append((frame, pose.hips.y))

    def arrive(self, length):
        """De la marche à la première pose : le pied gauche prend le poids, le droit vient se placer."""
        g, a, pose, beat = self.g, self.allure, self.poses[0], self.beat
        clock = lambda p: (a.time_of(p) - a.time_of(0.5)) * a.cycle
        base = -a.advance(a.time_of(0.5))
        ground = lambda spot: (spot[0], spot[1] + base, spot[2])
        a.stride(g, 'L', 0, clock, ground=ground)
        a.stride(g, 'R', 0.5, clock, ground=ground)
        last = ground(a.print('R', 0.5))
        x, z, yaw = pose.feet['L']['spot']
        self.centre = (0.0, last[1] + 0.5 * a.length - z)
        a.stride(g, 'L', 1, clock, ground=ground, end=self.spot(pose, 'L'), heel=6, knee=0.1 * a.style['lift'])
        free = pose.feet['R']
        step(g, 'R', 1.2 * beat, min(length, 2.1 * beat) - 0.1 * beat, last, self.spot(pose, 'R'), rise=0.03, push=30, heel=0, before=beat * 0.55, bulge=0.03, tip=free['tip'])
        for f in range(-6, 3):
            t = a.time_of(0.5) + f / a.cycle
            g.place('hips', f, (a.shift(t), 0, 0), (0, 2))
            self.root(f, 0, a.advance(t) + base)
        self.root(1.65 * beat, *self.centre)
        g.key('hips', 'loc', 0, 1.35 * beat, pose.hips.x + 0.014)
        self.heights.append((0, -a.style['weight']))
        self.hips(length, pose)
        self.moves.append((0.6 * beat, length - 0.6 * beat, None, settle))
        return lambda f: a.body(a.time_of(0.5) + min(f, 1.3 * beat) / a.cycle, calm=0.5 * smooth(f / beat))

    def place(self, i, start, end, by=(0, 0)):
        """D'une pose à la suivante : un pied qui change de place fait un pas, il ne glisse pas. `by` : place gagnée par le corps."""
        g, a, b, length = self.g, self.poses[i - 1], self.poses[i], end - start
        here = {s: self.spot(a, s) for s in SIDES}
        if any(by):
            self.root(start + 0.06 * length, *self.centre)
            x, z, _ = around((*by, 0), (0, 0), self.turned)
            self.centre = (self.centre[0] + x, self.centre[1] + z)
            self.root(start + 0.74 * length, *self.centre)
        there = {s: self.spot(b, s) for s in SIDES}
        moved = {s: math.hypot(there[s][0] - here[s][0], there[s][1] - here[s][1]) for s in SIDES}
        # Le pied libre part d'abord, l'autre le rejoint une fois le poids passé.
        order = [s for s in (SWAP[a.support], a.support) if self.steps(moved[s], abs(a.feet[s]['tip'] - b.feet[s]['tip']))]
        for s in SIDES:
            rested(g, s, start, here[s], a.feet[s]['tip'])
            if s not in order:
                rested(g, s, end, there[s], b.feet[s]['tip'])
        for s, (off, on) in zip(order, self.slots(length, len(order))):
            step(g, s, start + off * length, start + on * length, here[s], there[s], rise=0.018 + 0.05 * min(1, moved[s] / 0.25), push=max(a.feet[s]['tip'], 24), heel=0, before=None if a.feet[s]['tip'] > RAISED else min(5, 0.1 * length + off * length * 0.5), tip=b.feet[s]['tip'], stance=lambda f, o=SWAP[s]: here[o])
            self.carry(start + off * length, start + on * length, a, b, here[SWAP[s]], [(here[s][k] + there[s][k]) / 2 for k in (0, 1)], len(order))
            here[s] = there[s]
        self.hips(start, a)
        self.hips(end, b)
        # La boucle se referme : même les mains, parties en dernier, sont arrivées à la dernière image.
        self.moves.append((start, landing(length), b, smooth) if i == len(self.beats) else self.reach(start, length, b))

    def steps(self, moved, tilt):
        """Un pied fait-il un pas ? `moved` : son chemin, en mètres ; `tilt` : ce dont son talon change, en degrés."""
        return moved > 0.012 or tilt > 4

    def carry(self, off, on, a, b, still, free, count):
        """Où va le bassin pendant qu'un pied est en l'air. Une pose lente le laisse aller droit de l'une à l'autre."""

    def slots(self, length, count):
        """Quand chaque pied part et se pose, en part du passage."""
        return [(0.16, clamp(0.95 * self.beat / length, 0.4, 0.78))] if count < 2 else [(0.1, 0.5), (0.54, 0.94)]

    def reach(self, start, length, pose):
        return start, length, pose, settle

    def spin(self, i, halves, start, end):
        """Un tour sur place, à vrais pas : chaque pied se pose, pivote sur sa pointe, puis repart."""
        g, a, b, length = self.g, self.poses[i - 1], self.poses[i], end - start
        count, turn = 2 * halves + 1, 180 * halves
        slot = 0.9 * length / count
        at, tips = {s: self.spot(a, s) for s in SIDES}, {s: a.feet[s]['tip'] for s in SIDES}
        self.yaw(start + 0.02 * length, self.turned)
        self.yaw(end - 0.1 * length, self.turned + turn)
        for s in SIDES:
            rested(g, s, start, at[s], tips[s])
        since = {s: start + 0.05 * length for s in SIDES}
        self.hips(start, a)
        off = lambda k: start + 0.05 * length + k * slot
        yaw = lambda k: self.turned + (turn if k >= count - 2 else 90 * (k + 1))
        # Ce dont un pied pivote avant de repartir au pas `k`.
        due = lambda k, s: min(70, 0.8 * (yaw(k) + (b.feet[s]['spot'] if k >= count - 2 else NEUTRAL[s])[2] - at[s][2])) if k < count else 0
        for k in range(count):
            s, final = 'RL'[k % 2], k >= count - 2
            o, on = SWAP[s], off(k) + 0.94 * slot
            other, wait, twist = at[o], since[o], due(k + 1, o)
            stance = lambda f: (other[0], other[1], other[2] + twist * clamp((f - wait) / max(1e-6, off(k + 1) - wait)))
            goal = around(b.feet[s]['spot'] if final else NEUTRAL[s], self.centre, yaw(k))
            if not final:
                goal = beside(goal, stance(on))
            turning = off(k) - since[s] > 2
            if turning:
                at[s] = pivot(g, s, since[s], off(k), at[s], due(k, s))
            step(g, s, off(k), on, at[s], goal, rise=0.035, push=max(28, tips[s]), heel=0, before=None if turning or tips[s] > RAISED else min(3, 0.3 * slot), soft=turning, tip=b.feet[s]['tip'] if final else 0, stance=stance)
            at[s], tips[s], since[s] = goal, 0, on
            g.place('hips', (off(k) + on) / 2, ((0.04 if s == 'R' else -0.03), 0, 0.02), (0, 2))
        self.turned += turn
        self.hips(end, b)
        self.moves.append((start + 0.08 * length, 0.86 * length, b, settle))

    def write(self):
        g, beat, now = self.g, self.beat, 0.0
        first = self.beats[0]
        opening = None
        if self.allure:
            now = first['move'] * beat
            opening = self.arrive(now)
        else:
            for s in SIDES:
                rested(g, s, 0, self.spot(self.poses[0], s), self.poses[0].feet[s]['tip'])
            self.hips(0, self.poses[0])
        now += first['hold'] * beat
        follow = list(enumerate(self.beats))[1:]
        if not self.allure and not self.once:
            follow.append((len(self.beats), {**first, 'hold': 0}))
            self.poses = [*self.poses, self.poses[0]]
        for i, b in follow:
            start, end = now, now + b['move'] * beat
            if b.get('spin'):
                self.spin(i, b['spin'], start, end)
            else:
                self.place(i, start, end, b.get('by', (0, 0)))
            now = end + b['hold'] * beat
        # Un nombre entier de respirations : la boucle se referme.
        self.breath = 0 if self.frozen else max(1, round(now / FPS / BREATH)) / now
        self.body(lambda f: self._body(f, opening))
        self.finish()

    def _body(self, f, opening):
        body = opening(f) if opening else self.poses[0].body
        for start, length, pose, ease in self.moves:
            if f >= start:
                body = blended(body, (pose or self.poses[0]).body, start, length, f, late=min(1, length / 18), ease=ease)
        calm = min((1 - smooth(1 - abs(f - (start + length / 2)) / (length / 2 + 4)) for start, length, _, _ in self.moves), default=1) if self.moves else 1
        return breathing(body, f * self.breath, calm)


def spinning(spot, start, end, degrees):
    """L'appui, image par image, d'un pied posé qui tourne sur sa pointe."""
    return lambda f: (spot[0], spot[1], spot[2] + degrees * clamp((f - start) / (end - start)))


def leave(g, allure, pose, length):
    """De la dernière pose à la marche, dans l'autre sens. Finit quand le talon gauche se pose."""
    p, a, beat = Passage(g), allure, allure.beat
    clock = lambda phase: length + a.time_of(phase) * a.cycle
    feet = {s: pose.feet[s]['spot'] for s in SIDES}
    back = a.print('R', -0.5)
    cross = (0.13, feet['L'][1] + 0.1, 180 + back[2])  # le pied droit passe devant le gauche
    end = (cross[0] + back[0], cross[1] + back[1])
    ground = lambda spot: around(spot, end, 180)
    first = max(0.95 * beat, length - 1.15 * beat)
    for s in SIDES:
        rested(g, s, 0, feet[s], pose.feet[s]['tip'])
    step(g, 'R', 0.28 * beat, first, feet['R'], (cross[0], cross[1], 98), rise=0.045, push=28, heel=0, before=0.2 * beat, stance=spinning(feet['L'], 0.35 * beat, length - 0.78 * beat - 1, 88 - feet['L'][2]))
    a.stride(g, 'L', 0, clock, start=(feet['L'][0], feet['L'][1], 88), ground=ground, off=length - 0.78 * beat, before=None, soft=True, stance=spinning((cross[0], cross[1], 98), first + 0.5, length - 0.3 * beat, cross[2] - 98))
    pivot(g, 'L', 0.35 * beat, length - 0.78 * beat - 1, feet['L'], 88 - feet['L'][2])
    a.stride(g, 'R', 0.5, clock, ground=ground, before=None)
    pivot(g, 'R', first + 0.5, length - 0.3 * beat, (cross[0], cross[1], 98), cross[2] - 98)
    a.follow(g, length, 0)
    a.stride(g, 'L', 1, clock, ground=ground)
    p.yaw(0.2 * beat, 0)
    p.yaw(length - 0.22 * beat, 180)
    p.root(0.15 * beat, 0, 0)
    g.place('hips', 0, pose.hips, (0, 2))
    g.place('hips', 0.5 * beat, (pose.hips.x + 0.02, 0, pose.hips.z), (0, 2))
    for f in range(math.ceil(length) - 3, math.ceil(length) + 7):
        t = (f - length) / a.cycle
        p.root(f, *ground((0, a.advance(t), 0))[:2])
        g.place('hips', f, (a.shift(t), 0, 0), (0, 2))
    p.root(first, cross[0] * 0.75, feet['L'][1] * 0.55)
    p.heights = [(0, pose.hips.y), (length, -a.style['weight'])]
    walk = lambda f: a.body((f - length) / a.cycle, calm=0.6 * (1 - smooth((f - 0.8 * beat) / (length - 0.8 * beat - 1))))
    p.body(lambda f: blended(pose.body, walk(f), 0.3 * beat, length - 0.3 * beat - 6, f, ease=smooth), length)
    p.finish()


def turnabout(g, allure):
    """La volte sans arrêt : un grand pas de côté, le pied arrière pivote sur sa pointe, et la marche repart dans l'autre sens."""
    p, a, beat, cycle = Passage(g), allure, allure.beat, allure.cycle
    half = a.time_of(0.5)
    clock = lambda phase: (a.time_of(phase) - half) * cycle
    base = -a.advance(half)
    ground = lambda spot: (spot[0], spot[1] + base, spot[2])
    for side, strike in (('R', -0.5), ('L', 0), ('R', 0.5)):
        a.stride(g, side, strike, clock, ground=ground)
    right, left = ground(a.print('R', 0.5)), ground(a.print('L', 0))
    wide = (left[0] + 0.12 + 0.2 * a.length, right[1] + 0.42 * a.length, 72)
    front, rear = a.print('R', 0.5), a.print('L', 0)
    end = (wide[0] + rear[0], wide[1] + rear[1] + base)
    after = lambda spot: around((spot[0], spot[1] + base, spot[2]), end, 180)
    later = lambda phase: cycle + clock(phase)
    off = 1.24 * beat
    a.stride(g, 'L', 1, clock, start=left, end=wide, heel=5, knee=0.08 * a.style['lift'], stance=spinning(right, 0.55 * beat, off, 74))
    # Le pied arrière pivote sur sa pointe pendant que le poids passe à gauche.
    plant(g, 'R', 0.55 * beat, right)
    a.stride(g, 'R', 0.5, later, start=(right[0], right[1], right[2] + 74), end=after(front), off=off, before=0.7 * beat, stance=spinning(wide, beat + 1.5, cycle - 0.16 * beat, 180 + rear[2] - wide[2]))
    pivot(g, 'L', beat + 1.5, cycle - 0.16 * beat, wide, 180 + rear[2] - wide[2])
    a.stride(g, 'L', 1, later, start=(wide[0], wide[1], 180 + rear[2]), ground=after, before=None)
    a.stride(g, 'R', 1.5, later, ground=after)
    a.follow(g, cycle, half)
    p.yaw(0.3 * beat, 0)
    p.yaw(cycle - 0.14 * beat, 180)
    for f in range(-6, 3):
        t = half + f / cycle
        p.root(f, 0, a.advance(t) + base)
        g.place('hips', f, (a.shift(t), 0, 0), (0, 2))
    g.key(ROOT, 'loc', 0, 1.3 * beat, wide[0] - 0.03)
    g.key(ROOT, 'loc', 2, 1.12 * beat, wide[1] - 0.16)
    for f in range(cycle - 3, cycle + 7):
        t = half + (f - cycle) / cycle
        x, z, _ = around((0, a.advance(t) + base, 0), end, 180)
        p.root(f, x, z)
        g.place('hips', f, (a.shift(t), 0, 0), (0, 2))
    p.heights = [(0, -a.style['weight'])]
    p.body(lambda f: a.body(half + f / cycle, calm=0.45 * math.sin(math.pi * clamp(f / cycle)) ** 2), cycle)
    p.finish()
