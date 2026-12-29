/** Loads the page again at a path. Kept on its own so that a wrapper without real addresses can swap it. */
export const reload = (path: string) => location.assign(path);
