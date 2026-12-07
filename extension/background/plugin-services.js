// Background-side service registry: core routing resolves feature services by
// id instead of importing their implementation modules directly.
const services = new Map();

export function registerService(id, api) {
  if (!id || !api) throw new Error('registerService needs id and api');
  services.set(String(id), api);
  return api;
}

export function getService(id) {
  const service = services.get(String(id));
  if (!service) throw new Error('background service not registered: ' + id);
  return service;
}

export function hasService(id) {
  return services.has(String(id));
}

export function listServices() {
  return [...services.entries()];
}
