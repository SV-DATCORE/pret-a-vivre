# Anime le mannequin dans Blender et cuit tous ses mouvements dans un seul fichier.
# blender --background --python fabrique.py -- mouvements.json mouvements.bin [scène.blend]
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from allure import Allure
from captures import Marche
from danse import Danse
from fichier import write
from geste import Geste
from passages import Phrase, leave, turnabout
from poses import Pose
from rig import FPS, Rig

LEAVE = 2.0  # temps au moins pour repartir ; le reste est ajouté pour que la musique retombe sur un temps
SLIP = 0.002  # écart toléré entre un pied et son appui, en mètres


class Atelier:
    def __init__(self, data):
        self.rig = Rig(data['rest'], data['parents'])
        self.walk, self.clips = Marche(), {}
        self.poses = {name: Pose(self.rig, p['q'], p['shift']) for name, p in data['poses'].items()}
        home = self.poses['poser'].feet['L']['spot']
        self.poses = {name: pose.planted(home) for name, pose in self.poses.items()}

    def gesture(self, name, seconds, make, **more):
        g = Geste(self.rig, name, math.ceil(seconds * FPS - 1e-6) + (0 if more.get('loop') else 1))
        make(g)
        clip = g.bake()
        if clip['gap'] > SLIP:
            raise SystemExit(f'{name} : un pied quitte son appui de {clip["gap"] * 1000:.1f} mm')
        self.clips[name] = clip | {'loop': False, 'duration': seconds} | more
        print(f'geste {name} : {seconds:.2f} s, appui à {clip["gap"] * 1000:.2f} mm')

    def pose(self, beat):
        pose = self.poses[beat['pose']]
        return pose.mirrored() if beat.get('mirror') else pose

    def phrase(self, name, trend, allure=None):
        """Les poses d'une tendance, l'une après l'autre. Sur le socle, la dernière revient à la première ; un salut s'arrête sur la sienne."""
        beats, beat, once = trend['beats'], trend['beat'], trend['kind'] == 'salut'
        length = (sum(b['hold'] + b['move'] for b in beats) - (beats[0]['move'] if once else 0)) * beat
        self.gesture(name, length / FPS, lambda g: Phrase(g, beats, beat, [self.pose(b) for b in beats], allure, trend.get('frozen', False), once).write())
        return length

    def dance(self, name, trend):
        beats, beat = trend['beats'], trend['beat']
        length = sum(b['hold'] + b['move'] for b in beats) * beat
        self.gesture(name, length / FPS, lambda g: Danse(g, beats, beat, [self.pose(b) for b in beats], trend['groove']).write())

    def runway(self, name, trend):
        """Une démarche : la marche, l'arrivée et ses poses, la sortie, la volte."""
        a = Allure(self.walk, round(2 * trend['beat']), trend.get('style'))
        self.gesture(name, a.cycle / FPS, a.loop, loop=True)
        self.gesture(name + '_volte', a.cycle / FPS, lambda g: turnabout(g, a))
        if trend.get('nonstop'):
            return
        said = self.phrase(name + '_pose', trend, a) / a.beat
        out = (math.ceil(said + LEAVE - 1e-6) - said) * a.beat
        self.gesture(name + '_sortie', out / FPS, lambda g: leave(g, a, self.pose(trend['beats'][-1]), out))

    def make(self, trends, only=None):
        for name, trend in trends.items():
            if only and name not in only:
                continue
            if trend['kind'] == 'defile':
                self.runway('AN_' + name, trend)
            elif trend['kind'] == 'danse':
                self.dance('AN_' + name, trend)
            else:
                self.phrase('AN_' + name, trend)


def main(source, target, *more):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with open(source, encoding='utf-8') as f:
        data = json.load(f)
    atelier = Atelier(data)
    only = [name for name in os.environ.get('GESTES', '').split(',') if name]  # quelques mouvements seulement, pour un essai
    unknown = [name for name in only if name not in data['trends']]
    if unknown:
        raise SystemExit(f"Mouvement inconnu dans GESTES : {', '.join(unknown)}")
    atelier.make(data['trends'], only)
    write(target, atelier.rig.bones, atelier.clips)
    if more:
        bpy.ops.wm.save_as_mainfile(filepath=more[0])


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
