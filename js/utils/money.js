const BRL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
});

/**
 * Converte texto para número em BRL
 * Aceita:
 *  "19,90"
 *  "19.90"
 *  "1.234,56"
 *  "R$ 19,90"
 *  "19,90 reais"
 */
export function parseBRL(input) {
  if (input == null) return 0;

  let s = String(input).trim();
  if (!s) return 0;

  // remove símbolo moeda e letras
  s = s.replace(/[^\d.,-]/g, "");

  // se tem vírgula e ponto → assume padrão BR (1.234,56)
  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  }
  // só vírgula → decimal BR
  else if (s.includes(",")) {
    s = s.replace(",", ".");
  }

  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Formata número em moeda brasileira
 */
export function formatBRL(value) {
  const n = Number(value || 0);
  return BRL_FORMATTER.format(n);
}

/**
 * Arredondamento financeiro seguro (2 casas)
 */
export function roundMoney(value) {
  const n = Number(value || 0);
  return Math.round((n + Number.EPSILON) * 100) / 100;
}