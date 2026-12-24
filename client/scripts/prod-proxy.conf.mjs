// proxyConfig of `ng serve --configuration prod-data` (S11.14), see prod-proxy.mjs
import { buildProxyConfig } from './prod-proxy.mjs';

export default buildProxyConfig(process.env);
