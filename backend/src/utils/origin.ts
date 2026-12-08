import { Request } from 'express';
import { config } from '../config';

/**
 * Frontend origin for links we hand out (reset emails, storefront manifest).
 * FRONTEND_URL can list several origins for CORS: use the caller's own origin when it is one of them,
 * else the kabrakeng.com one.
 */
export function frontendOrigin(req: Request): string {
  const allowed = config.frontendUrl.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  const asked = String(req.query.origin || req.get('Origin') || '').replace(/\/$/, '');
  if (asked && (allowed.includes(asked) || config.nodeEnv === 'development')) return asked;
  return allowed.find((o) => o.includes('kabrakeng.com')) || allowed[0] || '';
}
