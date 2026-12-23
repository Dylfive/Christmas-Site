/* Configuration for the Family Christmas Tree app.
 * Uses ONLY the public Supabase URL and publishable (anon) key.
 * Never put a secret or service_role key in client-side code.
 */
window.TREE_CONFIG = {
  SUPABASE_URL: 'https://trpxqjswuvccitvyjcst.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_kw6ZPOiNb22B3YQco5CkJw_zhO4uVD4',
  STORAGE_BUCKET: 'ornaments',
  TABLE_NAME: 'ornaments',
  MAX_IMAGE_DIMENSION: 800,
  MAX_IMAGE_BYTES: 300 * 1024, // 300 KB (bucket allows up to 1 MB)
  ORNAMENTS_PER_PAGE: 36,
  ALLOWED_SHAPES: ['frame', 'sphere', 'tree', 'gingerbread'],
};
