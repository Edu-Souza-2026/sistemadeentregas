let counter = 0;

function randomHex(bytes = 8) {
  // usa crypto seguro se disponível
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return Array.from(arr, b => b.toString(16).padStart(2, "0")).join("");
  }

  // fallback
  return Math.random().toString(16).slice(2);
}

export function uid(prefix = "id") {
  const time = Date.now().toString(36);
  const inc = (counter++ % 1679616).toString(36); // contador base36
  const rand = (typeof crypto !== "undefined" && crypto.randomUUID)
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    : randomHex(6);

  return `${prefix}_${time}_${inc}_${rand}`;
}