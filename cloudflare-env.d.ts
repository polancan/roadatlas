declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    ROADATLAS_OWNER_EMAIL?: string;
    ROADATLAS_LOCAL_AUTH?: string;
  }
}
