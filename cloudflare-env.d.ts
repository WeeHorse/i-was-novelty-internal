declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BAND_PASSWORD?: string;
    UPLOAD_PASSWORD?: string;
    DEMOS_PLAYLIST?: string;
    BUCKET?: R2Bucket;
  }
}
