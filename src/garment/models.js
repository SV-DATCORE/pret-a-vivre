import { level } from '../body/proportions.js';

// Longueurs dans le repère du patron. La manche est mesurée sur l'axe du bras.
export const MODELS = {
  chemise: { label: 'Chemise', detail: 'Col rabattu, manches longues', hem: .838, curve: .043, cuff: .477, sleeve: .48, collar: true, buttons: 7 },
  tee: { label: 'T-shirt', detail: 'Col rond côtelé, ourlet droit', hem: .842, cuff: .197, sleeve: .14 },
  polo: { label: 'Polo', detail: 'Col rabattu, manches bord-côte', hem: .827, cuff: .183, sleeve: .13, collar: true, buttons: 2 },
  maillot: { label: 'Maillot', detail: 'Col rond, manches de sport', hem: .826, cuff: .177, sleeve: .12 },
  tunique: { label: 'Tunique', detail: 'Col officier, manches trois-quarts', hem: .805, curve: .016, cuff: .348, sleeve: .32, buttons: 7 },
};
export const PORTS = { libre: 'Sorti', rentre: 'Rentré' };
export const bottomsOf = (d) => d.port === 'rentre' ? 'trousers' : d.bottom || (d.type === 'maillot' ? 'shorts' : 'trousers');
export const WAIST = 1.033;
export const hemOf = (d) => {
  const { hem, curve = 0 } = MODELS[d.type];
  // Le pantalon ne doit pas reculer derrière les pans rentrés, même dans
  // la zone de transition de 75 mm du matériau du bas.
  return d.port === 'rentre' ? [WAIST + .10, 0] : [level(hem), level(hem + curve) - level(hem)];
};
export const buttonColor = (d) => d.type === 'polo' ? d.corps : '#caa66b';
