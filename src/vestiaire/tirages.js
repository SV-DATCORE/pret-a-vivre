// Les images gardées, le temps qu'on les montre : une adresse par image, rendue quand elle ne sert plus.
export function createPrints() {
  const urls = new Map();
  return {
    /** Adresse d'une image gardée, `null` s'il n'y en a pas ou si elle est abîmée. @param {Blob|null|undefined} file */
    of(file) { if (!(file instanceof Blob)) return null; if (!urls.has(file)) urls.set(file, URL.createObjectURL(file)); return urls.get(file); },
    /** Ne garde que celles-ci. @param {(Blob|null)[]} [files] */
    only(files = []) { const used = new Set(files); [...urls].filter(([file]) => !used.has(file)).forEach(([file, url]) => { URL.revokeObjectURL(url); urls.delete(file); }); },
  };
}
