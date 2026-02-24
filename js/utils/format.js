export function formatDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

/**
 * Remove acentos e normaliza texto
 */
export function normalizeText(s = "") {
  const str = String(s).toLowerCase();

  // remove acentos (com fallback)
  const normalized = str.normalize("NFD");
  return normalized.replace(/[\u0300-\u036f]/g, "");
}

/**
 * Mapeia aliases de busca para chaves padrão
 */
const TAG_ALIASES = {
  tel: "phone",
  telefone: "phone",
  vend: "seller",
  vendedor: "seller",
  responsavel: "seller",
  bairro: "neighborhood",
  cidade: "city",
  uf: "uf",
  cliente: "customer",
};

/**
 * Divide string respeitando aspas
 */
function tokenize(input) {
  const tokens = [];
  let buffer = "";
  let inQuotes = false;

  for (const ch of input) {
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (!inQuotes && /\s/.test(ch)) {
      if (buffer) tokens.push(buffer);
      buffer = "";
      continue;
    }

    buffer += ch;
  }

  if (buffer) tokens.push(buffer);
  return tokens;
}

/**
 * Busca inteligente:
 * - termos livres: joao centro 6799
 * - frases: "joao silva"
 * - tags: bairro:centro tel:6799 vendedor:edu
 */
export function parseSmartQuery(input = "") {
  const raw = normalizeText(input)
    .replace(/[.,;]+/g, " ")
    .trim();

  if (!raw) return { free: [], tagged: {} };

  const parts = tokenize(raw);

  const tagged = {};
  const free = [];

  for (const p of parts) {
    const idx = p.indexOf(":");

    if (idx > 0) {
      const keyRaw = p.slice(0, idx).trim();
      const val = p.slice(idx + 1).trim();

      if (!val) {
        free.push(p);
        continue;
      }

      const key = TAG_ALIASES[keyRaw] || keyRaw;
      tagged[key] = tagged[key]
        ? tagged[key] + " " + val
        : val;
    } else {
      free.push(p);
    }
  }

  return { free, tagged };
}