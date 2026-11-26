import { createAdminHandler } from '../server/admin-api.mjs';

const handle = createAdminHandler({
  getServices: async () => {
    const { getServices } = await import('../server/firebase.mjs');
    return getServices();
  },
});

export default async function handler(req, res) {
  return handle(req, res);
}
