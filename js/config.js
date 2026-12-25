/* Configuration for the Family Christmas Tree app.
 * Uses ONLY the public Supabase URL and publishable (anon) key.
 * Never put a secret or service_role key in client-side code.
 */
window.TREE_CONFIG = {
  SUPABASE_URL: 'https://trpxqjswuvccitvyjcst.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_kw6ZPOiNb22B3YQco5CkJw_zhO4uVD4',
  STORAGE_BUCKET: 'ornaments',
  TABLE_NAME: 'ornaments',
  LEADERBOARD_TABLE: 'leaderboard',
  LEADERBOARD_LIMIT: 10,
  MAX_IMAGE_DIMENSION: 800,
  MAX_IMAGE_BYTES: 300 * 1024, // 300 KB (bucket allows up to 1 MB)
  MAX_ORNAMENTS: 50,
  ORNAMENTS_PER_PAGE: 50,
  ALLOWED_SHAPES: ['frame', 'sphere', 'tree', 'gingerbread'],
  TREE_STAGES: [
    {
      id: 'tiny',
      name: 'Charlie Brown Sapling',
      shortName: 'Tiny',
      icon: '🌱',
      min: 0,
      max: 5,
      rangeLabel: '0–5',
    },
    {
      id: 'small',
      name: 'Cozy Young Spruce',
      shortName: 'Small',
      icon: '🌲',
      min: 6,
      max: 12,
      rangeLabel: '6–12',
    },
    {
      id: 'medium',
      name: 'Classic Family Pine',
      shortName: 'Medium',
      icon: '🎄',
      min: 13,
      max: 30,
      rangeLabel: '13–30',
    },
    {
      id: 'large',
      name: 'Grand Evergreen',
      shortName: 'Large',
      icon: '🌟',
      min: 31,
      max: 50,
      rangeLabel: '31–50',
    },
  ],
  getStageForCount(count) {
    const n = Math.max(0, Math.min(50, Number(count) || 0));
    if (n <= 5) return this.TREE_STAGES[0];
    if (n <= 12) return this.TREE_STAGES[1];
    if (n <= 30) return this.TREE_STAGES[2];
    return this.TREE_STAGES[3];
  },
  getStageById(id) {
    return this.TREE_STAGES.find((s) => s.id === id) || this.TREE_STAGES[0];
  },
};
