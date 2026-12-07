// Hub-side service registry: core routing resolves plugin feature services by
// id instead of importing their implementation modules directly.
const services = new Map();

export function registerHubService(id, api) {
  if (!id || !api) throw new Error("registerHubService needs id and api");
  services.set(String(id), api);
  return api;
}

export function getHubService(id) {
  const service = services.get(String(id));
  if (!service) throw new Error("hub service not registered: " + id);
  return service;
}
