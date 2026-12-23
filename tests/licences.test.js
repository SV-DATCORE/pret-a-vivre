// Mentions de tiers : chaque bibliothèque et police livrée doit y figurer, avec le texte de sa licence.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOTICES, writeNotices } from '../scripts/licences.mjs';

describe('licences', () => {
  it('joint le texte de chaque licence de tiers', async () => {
    const text = await writeNotices();
    NOTICES.forEach(({ name }) => expect(text).toContain(`\n${name}\n`));
    ['Permission is hereby granted', 'Mozilla Public License Version 2.0', 'Apache License', 'SIL OPEN FONT LICENSE', 'Syoyo Fujita', 'Industrial Light & Magic'].forEach((words) => expect(text).toContain(words));
    expect(text).toContain('© 2026 SV DATCORE');
  });
  it('n’oublie aucune dépendance livrée avec le site', () => {
    const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')), files = NOTICES.map((n) => n.file).join(' ');
    Object.keys(dependencies).forEach((name) => expect(files).toContain(`node_modules/${name}/`));
  });
  it('échoue si une licence a disparu', async () => { await expect(writeNotices(async () => '')).rejects.toThrow('Licence introuvable'); });
});
