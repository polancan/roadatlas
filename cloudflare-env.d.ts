declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    ROADATLAS_OWNER_EMAIL?: string;
    ROADATLAS_LOCAL_AUTH?: string;
    ROADATLAS_AI_URL?: string;
    ROADATLAS_AI_MODEL?: string;
    ROADATLAS_AI_FETCH?: {fetch(input: string, init?: RequestInit): Promise<Response>};
  }
}
