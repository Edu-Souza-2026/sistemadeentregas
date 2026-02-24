function safeParse(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (err) {
    console.warn("Storage parse error:", err);
    return fallback;
  }
}

export const storage = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return safeParse(raw, fallback);
    } catch (err) {
      console.warn("Storage get error:", err);
      return fallback;
    }
  },

  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.error("Storage set failed (quota cheia ou bloqueada):", err);
      return false;
    }
  },

  remove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (err) {
      console.warn("Storage remove error:", err);
      return false;
    }
  },

  clearNamespace(prefix) {
    try {
      for (const k in localStorage) {
        if (k.startsWith(prefix)) {
          localStorage.removeItem(k);
        }
      }
      return true;
    } catch (err) {
      console.warn("Storage clearNamespace error:", err);
      return false;
    }
  },
};