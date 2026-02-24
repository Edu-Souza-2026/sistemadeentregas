import { on } from "../../utils/dom.js";

function toDateStart(value) {
  if (!value) return null;
  const d = new Date(value + "T00:00:00");
  return Number.isNaN(d.getTime()) ? null : d;
}

function toDateEnd(value) {
  if (!value) return null;
  const d = new Date(value + "T23:59:59");
  return Number.isNaN(d.getTime()) ? null : d;
}

function inRange(iso, from, to) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export function createDeliveriesHistoryController({ store, repo, view, els }) {
  let bound = false;

  async function init() {
    if (bound) return;
    bound = true;

    const items = await repo.list();
    store.setState((s) => ({ ...s, deliveries: items }));

    store.subscribe(render);

    on(els.filterStatus, "change", setFilters);
    on(els.filterSeller, "change", setFilters);
    on(els.search, "input", setFilters);

    on(els.dateFrom, "change", () => render(store.getState()));
    on(els.dateTo, "change", () => render(store.getState()));

    on(els.btnExportCsv, "click", () => {
      const state = store.getState();
      const filtered = getFiltered(state);
      downloadCsv(filtered);
    });

    on(els.btnPrint, "click", () => {
      const state = store.getState();
      const filtered = getFiltered(state);
      printList(filtered);
    });

    render(store.getState());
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

  function getFiltered(state) {
    const from = toDateStart(els.dateFrom.value);
    const to = toDateEnd(els.dateTo.value);

    const base = state.deliveries.filter((x) => inRange(x.createdAt, from, to));
    return view.applyFilters(base, state.filters);
  }

  function render(state) {
    // seller options sempre com base no dataset completo (melhor UX)
    view.renderSellerFilterOptions(state.deliveries, state.filters.seller);

    const filtered = getFiltered(state);

    view.renderStats(filtered);
    view.renderTable(filtered, { mode: "history" });
  }

  function downloadCsv(items) {
    const csv = "\ufeff" + view.toCsv(items);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `historico_entregas_${new Date().toISOString().slice(0, 10)}.csv`;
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