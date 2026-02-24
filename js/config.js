const VERSION = "1";

export const APP = {
  name: "Deliveries Manager",
  namespace: "deliveries",
  version: VERSION,

  debug: false,

  storagePrefix: `deliveries:v${VERSION}`,
  storageKey: `deliveries:v${VERSION}`,

  key(name) {
    return `${this.storagePrefix}:${name}`;
  },

  // ===== Supabase =====
  supabaseUrl: "https://yxeqzbekvbkidwzfnhch.supabase.co",
  supabaseAnonKey: "sb_publishable_1wk-aKVTnG-8KuHT31cbvQ_BSTHzlgc",
  supabaseDeliveriesTable: "deliveries",
};