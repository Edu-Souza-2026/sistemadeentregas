import { formatDateTime, normalizeText, parseSmartQuery } from "../../utils/format.js";
import { formatBRL } from "../../utils/money.js";

const STATUS = {
  PENDING: { label: "Pendente", color: "var(--warning)", order: 0, badge: "badge-warning" },
  IN_TRANSIT: { label: "Em rota", color: "var(--primary)", order: 1, badge: "badge-primary" },
  DELIVERED: { label: "Entregue", color: "var(--ok)", order: 2, badge: "badge-ok" },
  CANCELED: { label: "Cancelada", color: "var(--danger)", order: 3, badge: "badge-danger" },
};

const PAYMENT = {
  CASH: "Dinheiro",
  PIX: "Pix",
  CARD: "Cartão",
  TRANSFER: "Transferência",
  OTHER: "Outro",
};

function buildAddress(x) {
  // Não cacheia no objeto para evitar mutações silenciosas no estado
  if (x.address) return String(x.address || "");

  const street = String(x.street || "").trim();
  const number = String(x.number || "").trim();
  const neighborhood = String(x.neighborhood || "").trim();
  const city = String(x.city || "").trim();
  const uf = String(x.uf || "").trim();

  const ok = street && number && neighborhood && city && uf;
  return ok ? `${street}, ${number} - ${neighborhood} - ${city}/${uf}` : "";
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

export function createDeliveriesView({ els }) {
  function renderStats(items) {
    let total = 0, pending = 0, inTransit = 0, delivered = 0;

    for (const x of items) {
      total++;
      if (x.status === "PENDING") pending++;
      else if (x.status === "IN_TRANSIT") inTransit++;
      else if (x.status === "DELIVERED") delivered++;
    }

    els.stats.innerHTML = `
      <div class="stat"><div class="k">Total</div><div class="v">${total}</div></div>
      <div class="stat"><div class="k">Pendentes</div><div class="v">${pending}</div></div>
      <div class="stat"><div class="k">Em rota</div><div class="v">${inTransit}</div></div>
      <div class="stat"><div class="k">Entregues</div><div class="v">${delivered}</div></div>
    `;
  }

  function sortItems(items) {
    return [...items].sort((a, b) => {
      const sa = STATUS[a.status]?.order ?? 99;
      const sb = STATUS[b.status]?.order ?? 99;
      if (sa !== sb) return sa - sb;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }

  function renderTable(items, { mode = "home" } = {}) {
    const ordered = sortItems(items);
    els.tbody.innerHTML = ordered.map((x) => rowHTML(x, mode)).join("");
    els.empty.classList.toggle("hidden", ordered.length > 0);
  }

  function rowHTML(x, mode) {
    const address = buildAddress(x);
    const paymentLabel = PAYMENT[x.paymentMethod] ?? x.paymentMethod ?? "—";
    const value = formatBRL(Number(x.value || 0));

    const meta = STATUS[x.status] ?? { label: x.status, color: "var(--muted)", badge: "badge-neutral" };

    const actionsCell =
      mode === "home"
        ? `
        <td class="right">
          <button class="btn btn-sm menu-btn"
            type="button"
            data-action="menuToggle"
            aria-haspopup="dialog"
            aria-expanded="false"
            aria-label="Ações">⋯</button>
        </td>
      `
        : "";

    return `
      <tr data-id="${escapeAttr(x.id)}" class="row-status-${String(x.status || "").toLowerCase()}">
        <td>${customerCell(x)}</td>
        <td>${addressCell(x, address)}</td>
        <td>${statusCell(x, meta, mode)}</td>
        <td class="nowrap"><strong>${value}</strong></td>
        <td class="nowrap">${escapeHtml(paymentLabel)}</td>
        <td class="muted nowrap">${formatDateTime(x.createdAt)}</td>
        ${actionsCell}
      </tr>
    `;
  }

  function customerCell(x) {
    const phone = x.phone ? escapeHtml(x.phone) : "—";
    const notes = x.notes ? escapeHtml(x.notes) : "";
    const preview = notes ? ` • ${truncate(notes, 42)}` : "";

    return `
      <div class="cell">
        <div class="cell-title">${escapeHtml(x.customer || "—")}</div>
        <div class="cell-sub">tel: ${phone}${preview}</div>
      </div>
    `;
  }

  function addressCell(x, address) {
    const neigh = escapeHtml(x.neighborhood || "");
    const cityUf = x.city ? `${escapeHtml(x.city)}/${escapeHtml((x.uf || "").toUpperCase())}` : "";

    return `
      <div class="cell">
        <div class="addr-title">${escapeHtml(address || "—")}</div>
        <div class="addr-sub">${neigh}${neigh && cityUf ? " • " : ""}${cityUf}</div>
      </div>
    `;
  }

  function statusCell(x, meta, mode) {
    const label = escapeHtml(meta.label || x.status || "—");
    const badge = `<span class="badge ${meta.badge}">${label}</span>`;

    if (mode === "history") {
      return `
        <div class="status-cell">
          <span class="dot" style="background:${meta.color}"></span>
          ${badge}
        </div>
      `;
    }

    const options = Object.keys(STATUS)
      .map((k) => `<option value="${k}">${escapeHtml(STATUS[k].label)}</option>`)
      .join("");

    return `
      <div class="status-cell">
        <span class="dot" style="background:${meta.color}"></span>
        <select class="input input-sm status-select"
          data-action="statusSelect"
          data-prev="${escapeAttr(x.status)}">
          ${options}
        </select>
      </div>
    `;
  }

  function applyFilters(items, filters) {
    let next = items;

    if (filters.status && filters.status !== "ALL") {
      next = next.filter((x) => x.status === filters.status);
    }

    if (filters.seller && filters.seller !== "ALL") {
      const want = normalizeText(filters.seller);
      next = next.filter((x) => normalizeText(x.seller || "") === want);
    }

    const { free, tagged } = parseSmartQuery(filters.q || "");

    // 1) filtros por tag (bairro:centro tel:6799 vendedor:edu etc.)
    const taggedEntries = Object.entries(tagged || {}).filter(([, v]) => String(v || "").trim());
    if (taggedEntries.length > 0) {
      next = next.filter((x) => {
        const address = buildAddress(x);

        const fields = {
          customer: x.customer,
          phone: x.phone,
          seller: x.seller,
          notes: x.notes,
          street: x.street,
          number: x.number,
          neighborhood: x.neighborhood,
          city: x.city,
          uf: x.uf,
          address,
        };

        return taggedEntries.every(([key, raw]) => {
          const hay = normalizeText(fields[key] ?? "");
          const terms = String(raw)
            .split(/\s+/)
            .map((t) => t.trim())
            .filter(Boolean);

          return terms.every((t) => hay.includes(normalizeText(t)));
        });
      });
    }

    // 2) termos livres (busca geral)
    const hasSearch = Array.isArray(free) && free.length > 0;
    if (hasSearch) {
      next = next.filter((x) => {
        const address = buildAddress(x);
        const haystack = normalizeText(
          [
            x.customer,
            x.phone,
            x.seller,
            x.notes,
            x.street,
            x.number,
            x.neighborhood,
            x.city,
            x.uf,
            address,
          ]
            .filter(Boolean)
            .join(" ")
        );

        return free.every((t) => haystack.includes(normalizeText(t)));
      });
    }

    return next;
  }

  function openModal({ title }) {
    els.modalTitle.textContent = title;
    els.backdrop.classList.remove("hidden");
    els.backdrop.setAttribute("aria-hidden", "false");
  }

  function closeModal() {
    els.backdrop.classList.add("hidden");
    els.backdrop.setAttribute("aria-hidden", "true");
    els.form.reset();
    if (els.historyBox) els.historyBox.textContent = "—";
  }

  function fillForm(delivery) {
    const set = (name, value) => {
      const el = els.form.elements.namedItem(name);
      if (el) el.value = value ?? "";
    };

    set("id", delivery?.id);
    set("customer", delivery?.customer);
    set("phone", delivery?.phone);
    set("value", delivery?.value);
    set("seller", delivery?.seller);

    set("street", delivery?.street);
    set("number", delivery?.number);
    set("neighborhood", delivery?.neighborhood);
    set("city", delivery?.city);
    set("uf", (delivery?.uf || "").toUpperCase());

    set("paymentMethod", delivery?.paymentMethod || "CASH");
    set("status", delivery?.status || "PENDING");
    set("notes", delivery?.notes);

    if (els.historyBox) {
      els.historyBox.textContent = formatHistory(delivery?.history || []);
    }
  }

  function formatHistory(history) {
    if (!history || history.length === 0) return "—";
    return history
      .map((h) => {
        const from = h.from ? STATUS[h.from]?.label || h.from : "—";
        const to = STATUS[h.to]?.label || h.to;
        return `${formatDateTime(h.at)} • ${from} → ${to}`;
      })
      .join("\n");
  }

  function getPrintableHtml(items) {
    const rows = items
      .map(
        (x) => `
      <tr>
        <td>${escapeHtml(x.customer)}</td>
        <td>${escapeHtml(x.phone || "")}</td>
        <td>${escapeHtml(buildAddress(x))}</td>
        <td>${escapeHtml(STATUS[x.status]?.label || x.status)}</td>
        <td>${escapeHtml(PAYMENT[x.paymentMethod] || x.paymentMethod || "")}</td>
        <td>${escapeHtml(x.seller || "")}</td>
        <td>${escapeHtml(formatBRL(Number(x.value || 0)))}</td>
        <td>${escapeHtml(formatDateTime(x.createdAt))}</td>
      </tr>
    `
      )
      .join("");

    return `
      <html lang="pt-br">
        <head>
          <meta charset="utf-8" />
          <title>Impressão - Entregas</title>
          <style>
            body{font-family: Arial; padding:18px}
            table{width:100%; border-collapse:collapse}
            th,td{border:1px solid #ddd; padding:8px; font-size:12px}
            th{background:#f5f5f5}
          </style>
        </head>
        <body>
          <h1>Entregas</h1>
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Telefone</th>
                <th>Endereço</th>
                <th>Status</th>
                <th>Pagamento</th>
                <th>Resp. venda</th>
                <th>Pedido</th>
                <th>Criada em</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </body>
      </html>
    `;
  }

  function toCsv(items) {
    const header = [
      "id","cliente","telefone","rua","numero","bairro","cidade","uf",
      "endereco_formatado","status","pagamento","responsavel_venda",
      "valor_pedido","criada_em","observacoes",
    ];

    const lines = [header.join(",")];

    for (const x of items) {
      const row = [
        x.id,
        x.customer,
        x.phone || "",
        x.street || "",
        x.number || "",
        x.neighborhood || "",
        x.city || "",
        (x.uf || "").toUpperCase(),
        buildAddress(x),
        x.status,
        PAYMENT[x.paymentMethod] ?? x.paymentMethod ?? "",
        x.seller || "",
        Number(x.value || 0),
        x.createdAt,
        x.notes || "",
      ].map(csvCell);

      lines.push(row.join(","));
    }

    return lines.join("\n");
  }

  function csvCell(v) {
    let s = String(v ?? "");
    // Mitiga "CSV/Excel formula injection"
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return `"${s.replaceAll('"', '""').replace(/\r?\n/g, " ")}"`;
  }

  function truncate(s, max) {
    const t = String(s);
    return t.length > max ? t.slice(0, max - 1) + "…" : t;
  }

  return {
    renderStats,
    renderTable,
    applyFilters,
    openModal,
    closeModal,
    fillForm,
    formatHistory,
    getPrintableHtml,
    toCsv,
    renderSellerFilterOptions(items, current = "ALL") {
      const sellers = [...new Set(items.map((x) => String(x.seller || "").trim()).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "pt-BR")
      );

      if (els.filterSeller) {
        els.filterSeller.innerHTML =
          `<option value="ALL">Todos responsáveis</option>` +
          sellers.map((s) => `<option value="${escapeAttr(s)}">${escapeHtml(s)}</option>`).join("");
        els.filterSeller.value = current;
      }
    },
  };
}