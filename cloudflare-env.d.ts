declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    ROADATLAS_OWNER_EMAIL?: string;
  }
}
