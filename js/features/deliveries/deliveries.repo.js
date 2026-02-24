import { APP } from "../../config.js";
import { supabase } from "../../services/supabase.js";
import { uid } from "../../utils/uid.js";

function getWorkspaceId() {
  const key = APP.key("workspace");
  let ws = localStorage.getItem(key);
  if (!ws) {
    ws = uid("ws");
    localStorage.setItem(key, ws);
  }
  return ws;
}

function dbToApp(row) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspace_id,

    customer: row.customer ?? "",
    phone: row.phone ?? "",

    street: row.street ?? "",
    number: row.number ?? "",
    neighborhood: row.neighborhood ?? "",
    city: row.city ?? "",
    uf: row.uf ?? "",
    address: row.address ?? "",

    paymentMethod: row.payment_method ?? "CASH",
    status: row.status ?? "PENDING",
    value: Number(row.value ?? 0),
    seller: row.seller ?? "",
    notes: row.notes ?? "",

    createdAt: row.created_at,
    updatedAt: row.updated_at,
    history: Array.isArray(row.history) ? row.history : [],
  };
}

function appToDb(delivery, workspaceId) {
  return {
    id: delivery.id,
    workspace_id: workspaceId,

    customer: delivery.customer ?? "",
    phone: delivery.phone ?? "",

    street: delivery.street ?? "",
    number: delivery.number ?? "",
    neighborhood: delivery.neighborhood ?? "",
    city: delivery.city ?? "",
    uf: delivery.uf ?? "",
    address: delivery.address ?? "",

    payment_method: delivery.paymentMethod ?? "CASH",
    status: delivery.status ?? "PENDING",
    value: Number(delivery.value ?? 0),
    seller: delivery.seller ?? "",
    notes: delivery.notes ?? "",

    created_at: delivery.createdAt,
    updated_at: delivery.updatedAt,
    history: Array.isArray(delivery.history) ? delivery.history : [],
  };
}

export function createDeliveriesRepo() {
  const TABLE = APP.supabaseDeliveriesTable;

  async function list() {
    const ws = getWorkspaceId();

    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("workspace_id", ws)
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Repo.list: ${error.message}`);
    return (data || []).map(dbToApp);
  }

  async function getById(id) {
    if (!id) return null;
    const ws = getWorkspaceId();

    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("workspace_id", ws)
      .eq("id", id)
      .maybeSingle();

    if (error) throw new Error(`Repo.getById: ${error.message}`);
    return dbToApp(data);
  }

  async function upsert(delivery) {
    if (!delivery || !delivery.id) {
      throw new Error("Repo.upsert: delivery inválido (id obrigatório)");
    }

    const ws = getWorkspaceId();
    const payload = appToDb(delivery, ws);

    const { data, error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "id" })
      .select("*")
      .single();

    if (error) throw new Error(`Repo.upsert: ${error.message}`);
    return dbToApp(data);
  }

  async function remove(id) {
    if (!id) return null;
    const ws = getWorkspaceId();

    const { error } = await supabase.from(TABLE).delete().eq("workspace_id", ws).eq("id", id);
    if (error) throw new Error(`Repo.remove: ${error.message}`);

    return id;
  }

  async function clear() {
    const ws = getWorkspaceId();

    const { error } = await supabase.from(TABLE).delete().eq("workspace_id", ws);
    if (error) throw new Error(`Repo.clear: ${error.message}`);

    return [];
  }

  return {
    list,
    getById,
    upsert,
    remove,
    clear,
  };
}