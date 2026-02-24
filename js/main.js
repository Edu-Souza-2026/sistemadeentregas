import { createStore } from "./state/store.js";
import { $ } from "./utils/dom.js";
import { APP } from "./config.js";

import { createDeliveriesRepo } from "./features/deliveries/deliveries.repo.js";
import { createDeliveriesView } from "./features/deliveries/deliveries.view.js";
import { createDeliveriesController } from "./features/deliveries/deliveries.controller.js";

function requireEl(selector) {
  const el = $(selector);
  if (!el) {
    throw new Error(`Elemento obrigatório não encontrado: ${selector}`);
  }
  return el;
}

async function initApp() {
  if (APP.debug) console.log("Inicializando app:", APP.name);

  // Estado inicial limpo
  const store = createStore({
    deliveries: [],
    filters: { status: "ALL", seller: "ALL", q: "" },
    ui: {},
  });

  // Captura segura dos elementos
  const els = {
    btnNew: requireEl("#btnNew"),
    btnExportCsv: requireEl("#btnExportCsv"),
    btnPrint: requireEl("#btnPrint"),

    filterStatus: requireEl("#filterStatus"),
    filterSeller: requireEl("#filterSeller"),
    search: requireEl("#search"),

    stats: requireEl("#stats"),
    tbody: requireEl("#deliveriesTbody"),
    empty: requireEl("#emptyState"),

    backdrop: requireEl("#modalBackdrop"),
    modalTitle: requireEl("#modalTitle"),
    btnCloseModal: requireEl("#btnCloseModal"),
    btnCancel: requireEl("#btnCancel"),
    form: requireEl("#deliveryForm"),
    historyBox: $("#historyBox"), // opcional
  };

  const repo = createDeliveriesRepo();
  const view = createDeliveriesView({ els });
  const controller = createDeliveriesController({ store, repo, view, els });

  await controller.init();

  if (APP.debug) {
    console.log("App inicializado com sucesso");
    window.__APP__ = { store, repo, view, controller };
  }
}

try {
  initApp();
} catch (err) {
  console.error("Falha ao iniciar aplicação:", err);
  alert("Erro ao iniciar o sistema. Verifique o console.");
}