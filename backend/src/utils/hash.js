import crypto from 'crypto';
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const generateApiKey = () => `rl_live_${crypto.randomBytes(24).toString('hex')}`;
