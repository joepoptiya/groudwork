declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    RENTCAST_ENCRYPTION_KEY?: string;
    BOOTSTRAP_OWNER_EMAIL?: string;
    PASSWORD_PEPPER?: string;
    EPIC0_STAGING_ENABLED?: string;
    GROUNDWORK_LOCAL_CRM_ENABLED?: string;
    GROUNDWORK_LOCAL_DATABASE_URL?: string;
    GROUNDWORK_LOCAL_ENCRYPTION_KEY?: string;
    GROUNDWORK_LOCAL_PROTECTED_CLERK_ORGS?: string;
    APP_ORIGIN?: string;
    CLERK_PUBLISHABLE_KEY?: string;
    CLERK_SECRET_KEY?: string;
    CLERK_JWT_KEY?: string;
    DATABASE_URL?: string;
    EPIC0_DATABASE_ROLE?: string;
  }
}
