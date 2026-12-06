// Entorno mínimo declarado (mismo criterio del tipos-entorno.d.ts de
// scanner-core): el paquete NO depende de Node. `process` solo se consulta en
// runtime.ts para el guard de desarrollo y SIN `typeof` el TS2591 tumba el
// typecheck — se declara como posible-undefined y el propio guard lo acota.
declare const process: { env: Record<string, string | undefined> } | undefined;
