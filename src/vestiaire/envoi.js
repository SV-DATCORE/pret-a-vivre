// Envoyer un lien : la feuille de partage du téléphone, sinon le presse-papiers, sinon le lien à copier soi-même.
import { NAME } from '../config.js';

/** @param {string} url @returns {Promise<'envoye'|'copie'|'montre'>} ce qui a marché */
export async function sendLink(url, { phone, device = navigator }) {
  if (phone && device.share) {
    try { await device.share({ title: `Une création ${NAME}`, url }); return 'envoye'; } catch (e) {
      // La personne a refermé la feuille de partage : elle garde le lien sous les yeux.
      if (e.name === 'AbortError') return 'montre';
    }
  }
  try { await device.clipboard.writeText(url); return 'copie'; } catch { return 'montre'; }
}
