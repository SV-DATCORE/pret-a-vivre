# L'allure : la marche captée, réglée pour chaque démarche. Le corps se règle ici ; les pieds, eux, se posent (appuis.py).
import math

from mathutils import Quaternion

from appuis import level, step
from corps import toward
from rig import axis

WIDTH = 0.072  # demi-écart naturel des pieds
OFF = 0.615  # la pointe quitte le sol à cette phase, comptée depuis la pose du même pied
AHEAD = 0.095  # la pointe se pose un peu plus loin devant que la moitié du pas : la cheville, elle, tombe sous la jambe
OPEN, CHIN = 6, -4  # bras décollés du buste ; port de tête, en degrés
JOIN = 5  # images de marche recopiées après un raccord
EDGE = 4  # images calculées de chaque côté, pour que les courbes entrent et sortent droit


class Allure:
    """`style` : voir src/body/tendances.js. `cycle` : durée de deux pas, en images."""

    def __init__(self, walk, cycle, style=None):
        s = dict(sway=1, line=0, swing=1, lift=0, lean=0, gaze=0, elbows=0, step=0.58, weight=0, pause=0, drag=0.03, hold={})
        s.update(style or {})
        self.walk, self.cycle, self.style, self.length = walk, cycle, s, s['step']
        self.off = OFF + (0.03 if cycle > 44 else 0)
        self.held = {name: Quaternion((q[3], q[0], q[1], q[2])) for name, q in s['hold'].items()}

    @property
    def beat(self):
        return self.cycle / 2

    def phase(self, time):
        """Phase du pas à cet instant, compté en cycles. `pause` : le corps ralentit quand il passe au-dessus de son appui."""
        return time + self.style['pause'] / (4 * math.pi) * math.sin(4 * math.pi * time)

    def advance(self, time):
        return self.phase(time) * 2 * self.length

    def body(self, time, calm=0.0):
        """Le corps à cet instant du pas, sans les jambes. `calm` : part du balancier que l'on retire."""
        s, walk, p = self.style, self.walk, self.phase(time)
        hips = walk.bone('hips', p, (1, (1 + s['sway']) / 2, s['sway']))
        plain = walk.bone('hips', p)
        trunk = plain @ walk.bone('spine', p)
        chest = trunk @ walk.bone('chest', p) @ axis('x', -s['lean'])
        spine = toward(hips, chest, 0.5)
        gaze = axis('y', s['gaze']) @ axis('x', CHIN - s['lean'] * 0.4)
        head = toward(chest @ walk.bone('neck', p) @ walk.bone('head', p), gaze, 0.8)
        neck = toward(chest, head, 0.45)
        out = {'hips': hips, 'spine': hips.inverted() @ spine, 'chest': spine.inverted() @ chest, 'neck': chest.inverted() @ neck, 'head': neck.inverted() @ head}
        out.update(self._arms(p, s['swing'] * (1 - calm)))
        out.update(self.held)
        return out

    def _arms(self, p, swing):
        s, walk, out = self.style, self.walk, {}
        for side, sign in (('L', 1), ('R', -1)):
            wide = s['elbows']
            out['clav' + side] = walk.bone('clav' + side, p, swing)
            out['arm' + side] = axis('z', sign * (OPEN + wide)) @ walk.bone('arm' + side, p, swing)
            # L'avant-bras puis la main traînent un peu derrière le bras.
            out['fore' + side] = axis('z', -sign * wide * 1.5) @ walk.bone('fore' + side, p - s['drag'], swing) @ axis('x', -wide * 0.6)
            out['hand' + side] = axis('z', sign * wide * 0.5) @ walk.bone('hand' + side, p - 2 * s['drag'], 0.6 * swing)
        return out

    def shift(self, time):
        return self.walk.shift(self.phase(time)) * (1 + (self.style['sway'] - 1) * 0.9)

    def print(self, side, strike):
        """Empreinte du pas qui se pose à la phase `strike`, depuis l'origine de la marche."""
        sign = 1 if side == 'L' else -1
        return (sign * WIDTH * (1 - self.style['line']), strike * 2 * self.length + self.length / 2 + AHEAD, sign * 5)

    def time_of(self, phase):
        """Instant où la marche atteint cette phase."""
        t = phase
        for _ in range(12):
            t -= self.phase(t) - phase
        return t

    def stride(self, g, side, strike, clock=None, start=None, end=None, ground=None, **more):
        """Pose les clés du pas qui touche le sol à la phase `strike`. `clock` : image de chaque phase ; `ground` : où tombe une empreinte."""
        s, frame, ground = self.style, clock or (lambda p: self.time_of(p) * self.cycle), ground or (lambda spot: spot)
        long = min(1, self.length / 0.6)
        options = dict(rise=0.028, push=34 + 32 * long, heel=4 + 12 * long, before=self.cycle * 0.3, after=self.cycle * 0.06, bulge=0.035 + 0.085 * min(1.2, max(0, s['line'])), knee=0.17 * s['lift'])
        options.update(more)
        off = options.pop('off', None)
        step(g, side, frame(strike - 1 + self.off) if off is None else off, frame(strike), start or ground(self.print(side, strike - 1)), end or ground(self.print(side, strike)), **options)

    def pose(self, g, frame, time):
        """Écrit le corps et l'avancée à une image."""
        for name, q in self.body(time).items():
            g.turn(name, frame, q)
        g.place('hips', frame, (self.shift(time), 0, 0), (0, 2))
        g.key('racine', 'loc', 2, frame, self.advance(time))

    def follow(self, g, frame, time):
        """À partir de cette image, les talons suivent exactement ceux de la marche, prise à cet instant."""
        for f in range(math.ceil(frame), math.ceil(frame) + JOIN):
            for bone in ('pointeL', 'pointeR', 'talonL', 'talonR'):
                g.key(bone, 'rot', 0, f, self.gait.read(bone, 'rot', 0, time * self.cycle + f - frame))

    def loop(self, g):
        """La marche sur elle-même : la dernière image rejoint la première."""
        for f in range(-EDGE - 12, self.cycle + EDGE + 13):
            self.pose(g, f, f / self.cycle)
        for k in range(-1, 4):
            self.stride(g, 'L', k)
            self.stride(g, 'R', k - 0.5)
        self.gait = g
        level(g, lambda f: -self.style['weight'], cyclic=True)

