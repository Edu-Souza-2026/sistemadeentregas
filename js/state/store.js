function shallowEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

export function createStore(initialState) {
  let state = structuredClone(initialState);
  const baseState = structuredClone(initialState);
  const listeners = new Set();

  function getState() {
    // clone defensivo evita mutação externa
    return structuredClone(state);
  }

  function notify() {
    for (const fn of listeners) {
      try {
        fn(state);
      } catch (err) {
        console.error("Store listener error:", err);
      }
    }
  }

  function setState(updater) {
    const next =
      typeof updater === "function" ? updater(structuredClone(state)) : updater;

    if (!next || typeof next !== "object") {
      console.warn("Store.setState ignorado: estado inválido");
      return;
    }

    if (shallowEqual(state, next)) return;

    state = next;
    notify();
  }

  // merge parcial (estilo setState do React)
  function patch(partial) {
    if (!partial || typeof partial !== "object") return;
    setState((s) => ({ ...s, ...partial }));
  }

  function reset() {
    state = structuredClone(baseState);
    notify();
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    getState,
    setState,
    patch,
    reset,
    subscribe,
  };
}