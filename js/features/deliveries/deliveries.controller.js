import { uid } from "../../utils/uid.js";
import { parseBRL } from "../../utils/money.js";
import { delegate, on } from "../../utils/dom.js";

const ALLOWED_STATUS = new Set(["PENDING", "IN_TRANSIT", "DELIVERED", "CANCELED"]);
const ALLOWED_PAYMENT = new Set(["CASH", "PIX", "CARD", "TRANSFER", "OTHER"]);

function nowIso() {
  return new Date().toISOString();
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function isToday(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return startOfDay(d).getTime() === startOfDay(new Date()).getTime();
}

function pushHistory(delivery, { from, to, at = nowIso() }) {
  const history = Array.isArray(delivery.history) ? delivery.history : [];
  return [...history, { at, from: from ?? null, to }];
}

function formatAddress({ street, number, neighborhood, city, uf }) {
  const s = String(street || "").trim();
  const n = String(number || "").trim();
  const b = String(neighborhood || "").trim();
  const c = String(city || "").trim();
  const u = String(uf || "").trim().toUpperCase();
  if (!s || !n || !b || !c || !u) return "";
  return `${s}, ${n} - ${b} - ${c}/${u}`;
}

function tryParseLegacyAddress(address) {
  const raw = String(address || "").trim();
  if (!raw) return null;

  const m = raw.match(/^(.*?),\s*([^-]+)\s*-\s*(.*?)\s*-\s*(.*?)\s*\/\s*([A-Za-z]{2})\s*$/);
  if (!m) return null;

  const [, street, number, neighborhood, city, uf] = m;
  return {
    street: street?.trim() || "",
    number: number?.trim() || "",
    neighborhood: neighborhood?.trim() || "",
    city: city?.trim() || "",
    uf: (uf || "").trim().toUpperCase(),
  };
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


function escapeAttr(s) {
  return String(s).replaceAll('"', "&quot;");
}

export function createDeliveriesController({ store, repo, view, els }) {
  let actionsPopover = null; // {backdrop, panel, id, anchorBtn, _cleanup}
  let historyModalEls = null; // lazy query
  let bound = false;

  async function init() {
    if (bound) return;
    bound = true;

    const items = await repo.list();
    store.setState((s) => ({ ...s, deliveries: normalizeExisting(items) }));
    store.subscribe(render);

    // ESC fecha popover e histórico
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeActionsPopover();
        closeHistoryModal();
      }
    });

    // CTA do empty state
    const btnEmptyNew = document.getElementById("btnEmptyNew");
    on(btnEmptyNew, "click", () => els.btnNew.click());

    // modal principal
    on(els.btnNew, "click", () => {
      view.openModal({ title: "Nova entrega" });
      view.fillForm(null);
      els.form.elements.namedItem("customer")?.focus?.();
    });

    on(els.btnCloseModal, "click", view.closeModal);
    on(els.btnCancel, "click", view.closeModal);
    on(els.backdrop, "click", (e) => {
      if (e.target === els.backdrop) view.closeModal();
    });

    // CSV / print (HOME = somente HOJE)
    on(els.btnExportCsv, "click", () => {
      const state = store.getState();
      const todays = getTodays(state.deliveries);
      const filtered = view.applyFilters(todays, state.filters);
      downloadCsv(filtered);
    });

    on(els.btnPrint, "click", () => {
      const state = store.getState();
      const todays = getTodays(state.deliveries);
      const filtered = view.applyFilters(todays, state.filters);
      printList(filtered);
    });

    // submit do modal principal
    on(els.form, "submit", async (e) => {
      e.preventDefault();

      const fd = new FormData(els.form);
      const formId = String(fd.get("id") || "").trim();
      const isEdit = Boolean(formId);

      const state = store.getState();
      const itemsNow = state.deliveries;
      const existing = isEdit ? itemsNow.find((x) => x.id === formId) : null;

      const statusRaw = String(fd.get("status") || "PENDING").trim();
      const status = ALLOWED_STATUS.has(statusRaw) ? statusRaw : "PENDING";

      const paymentRaw = String(fd.get("paymentMethod") || "CASH").trim();
      const paymentMethod = ALLOWED_PAYMENT.has(paymentRaw) ? paymentRaw : "CASH";

      const base =
        existing ??
        {
          id: uid("del"),
          createdAt: nowIso(),
          history: [],
        };

      const street = String(fd.get("street") || "").trim();
      const number = String(fd.get("number") || "").trim();
      const neighborhood = String(fd.get("neighborhood") || "").trim();
      const city = String(fd.get("city") || "").trim();
      const uf = String(fd.get("uf") || "").trim().toUpperCase();

      const address = formatAddress({ street, number, neighborhood, city, uf });

      const delivery = {
        ...base,
        customer: String(fd.get("customer") || "").trim(),
        phone: String(fd.get("phone") || "").trim(),

        street,
        number,
        neighborhood,
        city,
        uf,
        address,

        paymentMethod,
        status,

        value: parseBRL(fd.get("value")),
        seller: String(fd.get("seller") || "").trim(),

        notes: String(fd.get("notes") || "").trim(),
        updatedAt: nowIso(),
      };

      // validação com feedback
      const firstMissing = findFirstMissingField({
        customer: delivery.customer,
        street,
        number,
        neighborhood,
        city,
        uf,
      });

      if (firstMissing) {
        alert("Preencha os campos obrigatórios antes de salvar.");
        els.form.elements.namedItem(firstMissing)?.focus?.();
        return;
      }
      if (!delivery.address) {
        alert("Endereço inválido. Confira Rua, Número, Bairro, Cidade e UF.");
        els.form.elements.namedItem("street")?.focus?.();
        return;
      }

      // histórico
      if (!existing) {
        delivery.history = pushHistory(delivery, {
          from: null,
          to: delivery.status,
          at: delivery.createdAt,
        });
      } else if (existing.status !== delivery.status) {
        delivery.history = pushHistory(delivery, { from: existing.status, to: delivery.status });
      } else {
        delivery.history = Array.isArray(existing.history) ? existing.history : [];
      }

      try {
        const saved = await repo.upsert(delivery);
        const normalized = normalizeOne(saved);
        store.setState((s) => ({ ...s, deliveries: upsertIntoState(s.deliveries, normalized) }));
        view.closeModal();
      } catch (err) {
        console.error(err);
        alert("Não foi possível salvar. Verifique o console.");
      }
    });

    // filtros
    on(els.filterStatus, "change", setFilters);
    on(els.filterSeller, "change", setFilters);
    on(els.search, "input", setFilters);

    // ações ⋯ abre popover
    delegate(els.tbody, "click", '[data-action="menuToggle"]', (e, btn) => {
      e.stopPropagation();
      const tr = btn.closest("tr");
      const id = tr?.dataset?.id;
      if (!id) return;

      if (actionsPopover && actionsPopover.id === id) {
        closeActionsPopover();
        return;
      }

      openActionsPopover({ id, anchorBtn: btn });
    });

    // handler global de clique (ações e backdrop)
    document.addEventListener("click", async (e) => {
      const popItem = e.target.closest("[data-pop-action]");
      if (popItem) {
        const action = popItem.dataset.popAction;
        const id = popItem.dataset.id;
        if (!action || !id) return;

        closeActionsPopover();

        const st = store.getState();
        const found = st.deliveries.find((x) => x.id === id);
        if (!found) return;

        if (action === "edit") {
          view.openModal({ title: "Editar entrega" });
          view.fillForm(found);
          els.form.elements.namedItem("customer")?.focus?.();
          return;
        }

        if (action === "history") {
          openHistoryModal(found);
          return;
        }

        if (action === "remove") {
          const ok = confirm("Excluir esta entrega?");
          if (!ok) return;
          try {
            const removedId = await repo.remove(id);
            store.setState((s) => ({ ...s, deliveries: removeFromState(s.deliveries, removedId) }));
          } catch (err) {
            console.error(err);
            alert("Não foi possível excluir. Verifique o console.");
          }
          return;
        }

        return;
      }

      if (e.target?.classList?.contains("actions-popover-backdrop")) {
        closeActionsPopover();
      }
    });

    // status select na linha
    els.tbody.addEventListener("change", async (e) => {
      const sel = e.target.closest('[data-action="statusSelect"]');
      if (!sel) return;

      const tr = sel.closest("tr");
      const id = tr?.dataset?.id;
      if (!id) return;

      const st = store.getState();
      const found = st.deliveries.find((x) => x.id === id);
      if (!found) return;

      const toRaw = String(sel.value || "PENDING");
      const to = ALLOWED_STATUS.has(toRaw) ? toRaw : "PENDING";
      const from = found.status;

      if (to === from) return;

      const updated = {
        ...found,
        status: to,
        history: pushHistory(found, { from, to }),
        updatedAt: nowIso(),
      };

      try {
        const saved = await repo.upsert(updated);
        const normalized = normalizeOne(saved);
        store.setState((s) => ({ ...s, deliveries: upsertIntoState(s.deliveries, normalized) }));
      } catch (err) {
        console.error(err);
        alert("Não foi possível atualizar o status. Verifique o console.");
        render(store.getState());
      }
    });

    bindHistoryModalOnce();
    render(store.getState());
  }

  function getTodays(items) {
    return (items || []).filter((x) => isToday(x.createdAt));
  }

  function findFirstMissingField(fields) {
    const order = ["customer", "street", "number", "neighborhood", "city", "uf"];
    for (const k of order) {
      if (!String(fields[k] || "").trim()) return k;
    }
    return null;
  }

  function bindHistoryModalOnce() {
    const hb = document.getElementById("historyBackdrop");
    if (!hb) return;

    historyModalEls = {
      backdrop: hb,
      title: document.getElementById("historyTitle"),
      meta: document.getElementById("historyMeta"),
      content: document.getElementById("historyContent"),
      btnClose: document.getElementById("btnCloseHistory"),
      btnOk: document.getElementById("btnOkHistory"),
    };

    historyModalEls.btnClose?.addEventListener("click", closeHistoryModal);
    historyModalEls.btnOk?.addEventListener("click", closeHistoryModal);

    historyModalEls.backdrop.addEventListener("click", (e) => {
      if (e.target === historyModalEls.backdrop) closeHistoryModal();
    });
  }

  function openHistoryModal(delivery) {
    if (!historyModalEls) bindHistoryModalOnce();
    if (!historyModalEls) return;

    const customer = delivery?.customer || "Histórico";
    historyModalEls.title.textContent = `Histórico • ${customer}`;

    const metaParts = [];
    if (delivery?.phone) metaParts.push(`Tel: ${delivery.phone}`);
    if (delivery?.seller) metaParts.push(`Resp: ${delivery.seller}`);
    if (delivery?.address) metaParts.push(delivery.address);
    historyModalEls.meta.textContent = metaParts.join(" • ");

    const history = Array.isArray(delivery?.history) ? delivery.history : [];

    if (history.length === 0) {
      historyModalEls.content.innerHTML = `<div class="history-empty">— sem histórico —</div>`;
    } else {
      const lines = view.formatHistory(history).split("\n").filter(Boolean);

      historyModalEls.content.innerHTML = lines
        .map((line) => {
          const parts = line.split(" • ");
          const when = parts[0] || "";
          const what = parts.slice(1).join(" • ");
          return `
            <div class="history-item">
              <div class="when">${escapeHtml(when)}</div>
              <div class="what">${escapeHtml(what)}</div>
            </div>
          `;
        })
        .join("");
    }

    historyModalEls.backdrop.classList.remove("hidden");
    historyModalEls.backdrop.setAttribute("aria-hidden", "false");
  }

  function closeHistoryModal() {
    if (!historyModalEls) return;
    historyModalEls.backdrop.classList.add("hidden");
    historyModalEls.backdrop.setAttribute("aria-hidden", "true");
    if (historyModalEls.content) historyModalEls.content.innerHTML = "";
    if (historyModalEls.meta) historyModalEls.meta.textContent = "";
  }

  function setFilters() {
    store.setState((s) => ({
      ...s,
      filters: {
        status: els.filterStatus.value,
        seller: els.filterSeller.value,
        q: els.search.value,
      },
    }));
  }

  function render(state) {
    const todays = getTodays(state.deliveries);

    view.renderSellerFilterOptions(todays, state.filters.seller);

    const filtered = view.applyFilters(todays, state.filters);
    view.renderStats(todays);
    view.renderTable(filtered, { mode: "home" });

    const byId = new Map(todays.map((x) => [x.id, x]));
    for (const tr of els.tbody.querySelectorAll("tr[data-id]")) {
      const item = byId.get(tr.dataset.id);
      const sel = tr.querySelector('[data-action="statusSelect"]');
      if (item && sel) sel.value = item.status;
    }

    closeActionsPopover();
  }

  function normalizeExisting(items) {
    return (items || []).map((x) => {
      const base = {
        phone: "",
        paymentMethod: "CASH",
        notes: "",
        seller: "",
        history: Array.isArray(x.history) ? x.history : [],
        street: "",
        number: "",
        neighborhood: "",
        city: "",
        uf: "",
      };

      const merged = { ...base, ...x };

      if ("fee" in merged) delete merged.fee;

      if (
        merged.address &&
        (!merged.street || !merged.number || !merged.neighborhood || !merged.city || !merged.uf)
      ) {
        const parsed = tryParseLegacyAddress(merged.address);
        if (parsed) {
          merged.street = merged.street || parsed.street;
          merged.number = merged.number || parsed.number;
          merged.neighborhood = merged.neighborhood || parsed.neighborhood;
          merged.city = merged.city || parsed.city;
          merged.uf = merged.uf || parsed.uf;
        }
      }

      const formatted = formatAddress(merged);
      if (!merged.address && formatted) merged.address = formatted;

      if (!ALLOWED_STATUS.has(String(merged.status || ""))) merged.status = "PENDING";
      if (!ALLOWED_PAYMENT.has(String(merged.paymentMethod || ""))) merged.paymentMethod = "CASH";

      return merged;
    });
  }


  function normalizeOne(item) {
    return normalizeExisting([item])[0];
  }

  function upsertIntoState(items, saved) {
    const list = Array.isArray(items) ? items : [];
    if (!saved || !saved.id) return list;

    const idx = list.findIndex((x) => x.id === saved.id);
    if (idx >= 0) {
      const next = list.slice();
      next[idx] = saved;
      return next;
    }

    // novo item: coloca no topo (a lista já é ordenada por createdAt desc no repo)
    return [saved, ...list];
  }

  function removeFromState(items, id) {
    const list = Array.isArray(items) ? items : [];
    if (!id) return list;
    return list.filter((x) => x.id !== id);
  }
  // ===== Popover de ações =====
  function openActionsPopover({ id, anchorBtn }) {
    closeActionsPopover();

    const backdrop = document.createElement("div");
    backdrop.className = "actions-popover-backdrop";
    backdrop.addEventListener("click", closeActionsPopover);

    const panel = document.createElement("div");
    panel.className = "actions-popover";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Ações");
    panel.innerHTML = `
      <button class="actions-popover-item" type="button" data-pop-action="edit" data-id="${escapeAttr(id)}">Editar</button>
      <button class="actions-popover-item" type="button" data-pop-action="history" data-id="${escapeAttr(id)}">Histórico</button>
      <div class="actions-popover-sep"></div>
      <button class="actions-popover-item danger" type="button" data-pop-action="remove" data-id="${escapeAttr(id)}">Excluir</button>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    positionPopover(panel, anchorBtn);
    anchorBtn.setAttribute("aria-expanded", "true");

    const onScrollResize = () => {
      if (!actionsPopover) return;
      positionPopover(actionsPopover.panel, actionsPopover.anchorBtn);
    };

    window.addEventListener("scroll", onScrollResize, true);
    window.addEventListener("resize", onScrollResize);

    actionsPopover = {
      backdrop,
      panel,
      id,
      anchorBtn,
      _cleanup: () => {
        window.removeEventListener("scroll", onScrollResize, true);
        window.removeEventListener("resize", onScrollResize);
      },
    };
  }

  function positionPopover(panel, anchorBtn) {
    const r = anchorBtn.getBoundingClientRect();
    const margin = 10;

    panel.style.left = "0px";
    panel.style.top = "0px";
    panel.style.transform = "translate(-9999px, -9999px)";

    const pr = panel.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = r.bottom + margin;
    if (top + pr.height > vh - margin) top = Math.max(margin, r.top - pr.height - margin);

    let left = r.right - pr.width;
    left = Math.min(left, vw - pr.width - margin);
    left = Math.max(margin, left);

    panel.style.transform = "translate(0,0)";
    panel.style.left = `${left + window.scrollX}px`;
    panel.style.top = `${top + window.scrollY}px`;
  }

  function closeActionsPopover() {
    if (!actionsPopover) return;
    actionsPopover.anchorBtn?.setAttribute?.("aria-expanded", "false");
    actionsPopover._cleanup?.();
    actionsPopover.panel?.remove();
    actionsPopover.backdrop?.remove();
    actionsPopover = null;
  }

  function downloadCsv(items) {
    const csv = "\ufeff" + view.toCsv(items);

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `entregas_hoje_${nowIso().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    URL.revokeObjectURL(url);
  }

  function printList(items) {
    const html = view.getPrintableHtml(items);
    const w = window.open("", "_blank");
    if (!w) {
      alert("Não foi possível abrir a janela de impressão (bloqueio de pop-up).");
      return;
    }

    w.document.open();
    w.document.write(html);
    w.document.close();

    w.focus();
    w.print();
  }

  return { init };
}