/** Ne fait la chose qu'une fois, et en garde le résultat. Un échec, lui, peut se retenter. @template T @param {() => Promise<T>} make @returns {() => Promise<T>} */
export function once(make) {
  let made = null;
  return () => (made ??= make().catch((e) => { made = null; throw e; }));
}
