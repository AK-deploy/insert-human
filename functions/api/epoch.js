// GET /api/epoch: what the validator last published.
import { doc } from '../_lib.js';
export const onRequestGet = ({ env }) => doc(env, 'epoch');
