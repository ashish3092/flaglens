/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FLAGSMITH_API_URL?: string;
  readonly VITE_FLAGSMITH_ENV_KEY?: string;
  readonly VITE_FLAGSMITH_STAGING_KEY?: string;
  readonly VITE_FLAGSMITH_PROD_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
