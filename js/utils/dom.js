export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * Versão segura do querySelector
 * Lança erro amigável se não encontrar.
 */
export function get(sel, root = document) {
  const el = root.querySelector(sel);
  if (!el) {
    throw new Error(`Elemento não encontrado: ${sel}`);
  }
  return el;
}

/**
 * addEventListener seguro com cleanup
 */
export function on(el, event, handler, options) {
  if (!el) {
    console.warn("on(): elemento inválido", event);
    return () => {};
  }

  el.addEventListener(event, handler, options);
  return () => el.removeEventListener(event, handler, options);
}

/**
 * Delegação com cleanup
 */
export function delegate(root, event, selector, handler) {
  if (!root) {
    console.warn("delegate(): root inválido", selector);
    return () => {};
  }

  const listener = (e) => {
    const target = e.target.closest(selector);
    if (target && root.contains(target)) {
      handler(e, target);
    }
  };

  root.addEventListener(event, listener);
  return () => root.removeEventListener(event, listener);
}

/**
 * Cria elemento com atributos e filhos
 */
export function createEl(tag, { className, attrs = {}, html, text } = {}) {
  const el = document.createElement(tag);

  if (className) el.className = className;
  if (html !== undefined) el.innerHTML = html;
  if (text !== undefined) el.textContent = text;

  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      el.setAttribute(k, v);
    }
  }

  return el;
}

/**
 * Retorna elemento mais próximo ou ele mesmo se já corresponder
 */
export function closestOrSelf(el, selector) {
  if (!el) return null;
  return el.matches(selector) ? el : el.closest(selector);
}