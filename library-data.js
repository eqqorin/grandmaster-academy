// Only static, public datasets are shared. Keep concurrent callers on the
// same promise and allow a later attempt if the network went away.
function once(load) {
  let pending;
  return () => (pending ??= load().catch(error => {
    pending = null;
    throw error;
  }));
}

async function asset(path) {
  const response = await fetch("./assets/" + path);
  if (!response.ok) throw Error("Dataset unavailable");
  return response;
}

export const puzzles = once(async () => (await asset("problems.json")).json());

export const openings = once(async () => {
  const groups = await Promise.all([..."abcde"].map(async letter => {
    const text = await (await asset(letter + ".tsv")).text();
    return text.trim().split(/\r?\n/).slice(1).map(line => {
      const [eco, name, pgn] = line.split("\t");
      return { eco, name, pgn };
    });
  }));
  return groups.flat();
});
