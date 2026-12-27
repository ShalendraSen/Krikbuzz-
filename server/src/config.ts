export interface AppConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string | undefined;
  usePglite: boolean;
  pgliteDir: string | undefined;
  jwtSecret: string;
  jwtExpiresIn: string;
  adminEmail: string;
  adminPassword: string;
  demoFanEmail: string;
  demoFanPassword: string;
  simIntervalMs: number;
  simEnabled: boolean;
  geminiApiKey: string | undefined;
  geminiModel: string;
  groqApiKey: string | undefined;
  groqModel: string;
  llmDailyLimit: number;
  redisUrl: string | undefined;
  vapidPublicKey: string | undefined;
  vapidPrivateKey: string | undefined;
  vapidSubject: string;
  webPushEnabled: boolean;
  corsOrigins: string[];
}

const DEV_JWT_SECRET = 'dev-only-jwt-secret-change-in-production-32chars';
const DEV_ADMIN_PASSWORD = 'AdminPass123!';
const FORBIDDEN_JWT_SECRETS = new Set([
  DEV_JWT_SECRET,
  'replace-with-a-long-random-secret-at-least-32-chars',
  'local-scale-test-jwt-secret-change-in-prod-32chars',
]);
const FORBIDDEN_ADMIN_PASSWORDS = new Set([
  DEV_ADMIN_PASSWORD,
  'replace-with-strong-admin-password',
  'LocalAdminPassword123!',
]);

const DEV_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const isProd = nodeEnv === 'production';
  const databaseUrl = overrides.databaseUrl ?? (process.env.DATABASE_URL || undefined);
  const usePglite =
    overrides.usePglite ??
    (process.env.USE_PGLITE === 'true' || (!databaseUrl && !isProd));

  const rawJwtSecret = (overrides.jwtSecret ?? process.env.JWT_SECRET ?? '').trim();
  const jwtSecret = isProd ? rawJwtSecret : rawJwtSecret || DEV_JWT_SECRET;
  if (isProd && (!jwtSecret || FORBIDDEN_JWT_SECRETS.has(jwtSecret))) {
    throw new Error('JWT_SECRET must be set to a non-default, non-placeholder secret in production');
  }

  const rawAdminPassword = (overrides.adminPassword ?? process.env.ADMIN_PASSWORD ?? '').trim();
  const adminPassword = isProd ? rawAdminPassword : rawAdminPassword || DEV_ADMIN_PASSWORD;
  if (isProd && (!adminPassword || FORBIDDEN_ADMIN_PASSWORDS.has(adminPassword))) {
    throw new Error('ADMIN_PASSWORD must be set to a non-default, non-placeholder password in production');
  }

  return {
    nodeEnv,
    port: overrides.port ?? Number(process.env.PORT ?? 3000),
    databaseUrl,
    usePglite,
    pgliteDir: overrides.pgliteDir ?? (process.env.PGLITE_DIR || undefined),
    jwtSecret,
    jwtExpiresIn: overrides.jwtExpiresIn ?? process.env.JWT_EXPIRES_IN ?? '7d',
    adminEmail: overrides.adminEmail ?? process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.local',
    adminPassword,
    demoFanEmail: overrides.demoFanEmail ?? process.env.DEMO_FAN_EMAIL ?? 'fan@krikbuzz.local',
    demoFanPassword: overrides.demoFanPassword ?? process.env.DEMO_FAN_PASSWORD ?? 'FanPass123!',
    simIntervalMs: overrides.simIntervalMs ?? Number(process.env.SIM_INTERVAL_MS ?? 6000),
    simEnabled: overrides.simEnabled ?? process.env.SIM_ENABLED !== 'false',
    geminiApiKey: overrides.geminiApiKey ?? (process.env.GEMINI_API_KEY || undefined),
    geminiModel: overrides.geminiModel ?? process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
    groqApiKey: overrides.groqApiKey ?? (process.env.GROQ_API_KEY || undefined),
    groqModel: overrides.groqModel ?? process.env.GROQ_MODEL ?? 'openai/gpt-oss-20b',
    llmDailyLimit: overrides.llmDailyLimit ?? Number(process.env.LLM_DAILY_LIMIT ?? 500),
    redisUrl: overrides.redisUrl ?? (process.env.REDIS_URL || undefined),
    vapidPublicKey: overrides.vapidPublicKey ?? (process.env.VAPID_PUBLIC_KEY || undefined),
    vapidPrivateKey: overrides.vapidPrivateKey ?? (process.env.VAPID_PRIVATE_KEY || undefined),
    vapidSubject: overrides.vapidSubject ?? process.env.VAPID_SUBJECT ?? 'mailto:admin@krikbuzz.local',
    webPushEnabled:
      overrides.webPushEnabled ??
      (process.env.WEB_PUSH_ENABLED === 'true' &&
        Boolean(process.env.VAPID_PUBLIC_KEY) &&
        Boolean(process.env.VAPID_PRIVATE_KEY)),
    corsOrigins:
      overrides.corsOrigins ??
      ((process.env.CORS_ORIGIN ?? '').trim()
        ? (process.env.CORS_ORIGIN ?? '')
            .split(',')
            .map((s) => s.trim().replace(/\/+$/, ''))
            .filter(Boolean)
        : isProd
        ? []
        : DEV_CORS_ORIGINS),
  };
}
