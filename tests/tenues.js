// Tenues fixes pour les tests : elles ne changent pas quand la collection change.
import { INITIAL } from '../src/state.js';

const simple = { port: 'libre', coupe: 'droite', tissu: 'uni', galon: 'simple', poche: false, numero: '', nom: '', finition: 'broderie' };
export const CHEMISE = { ...simple, type: 'chemise', port: 'rentre', coupe: 'cintree', galon: 'contraste', poche: true, corps: 'craie', second: 'ciel', manches: 'craie', bas: 'encre', motif: 'uni', zones: ['coeur'] };
export const MAILLOT = { ...simple, type: 'maillot', galon: 'filet', tissu: 'brillant', corps: 'coquelicot', second: 'bouton-dor', manches: 'coquelicot', bas: 'encre', motif: 'echarpe', zones: ['coeur', 'manche'], numero: '10', nom: 'COMÈTE', finition: 'impression' };
/** L'état de départ, habillé de la chemise. */
export const DEPART = { ...INITIAL, design: CHEMISE };
