import { getServices } from '../server/firebase.mjs';
import { createAdminHandler } from '../server/admin-api.mjs';

export default createAdminHandler({ getServices });
