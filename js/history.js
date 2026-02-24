import { createStore } from "./state/store.js";
import { $ } from "./utils/dom.js";

import { createDeliveriesRepo } from "./features/deliveries/deliveries.repo.js";
import { createDeliveriesView } from "./features/deliveries/deliveries.view.js";
import { createDeliveriesHistoryController } from "./features/deliveries/deliveries.history.controller.js";

function requireEl(selector) {
  const el = $(selector);
  if (!el) throw new Error(`Elemento obrigatório não encontrado: ${selector}`);
  return el;
}

async function initHistory() {
  const store = createStore({
    deliveries: [],
    filters: { status: "ALL", seller: "ALL", q: "" },
  });

  const els = {
    btnExportCsv: requireEl("#btnExportCsv"),
    btnPrint: requireEl("#btnPrint"),

    dateFrom: requireEl("#dateFrom"),
    dateTo: requireEl("#dateTo"),

    filterStatus: requireEl("#filterStatus"),
    filterSeller: requireEl("#filterSeller"),
    search: requireEl("#search"),

    stats: requireEl("#stats"),
    tbody: requireEl("#deliveriesTbody"),
    empty: requireEl("#emptyState"),
  };

  const repo = createDeliveriesRepo();
  const view = createDeliveriesView({ els });
  const controller = createDeliveriesHistoryController({ store, repo, view, els });

  await controller.init();
}

initHistory().catch((err) => {
  console.error("Falha ao iniciar histórico:", err);
  alert("Erro ao iniciar o histórico. Verifique o console.");
});
