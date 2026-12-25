/* Supabase client wrapper (supabase-js v2, publishable key only).
 * Visitors can:
 *   1. Upload JPEG/WebP files to public bucket "ornaments" (< 1 MB)
 *   2. Insert (image_path, shape, approved: true) into public.ornaments — DO NOT chain .select()
 *   3. Read approved rows (approved = true)
 */
(function () {
  const cfg = window.TREE_CONFIG;
  let client = null;

  function getClient() {
    if (client) return client;
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error('Could not load the photo service. Please check your internet connection and refresh.');
    }
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY);
    return client;
  }

  function getPublicImageUrl(imagePath) {
    const sb = getClient();
    const { data } = sb.storage.from(cfg.STORAGE_BUCKET).getPublicUrl(imagePath);
    return data && data.publicUrl ? data.publicUrl : '';
  }

  async function fetchApprovedOrnaments() {
    const sb = getClient();
    const { data, error } = await sb
      .from(cfg.TABLE_NAME)
      .select('id, image_path, shape, approved, created_at')
      .eq('approved', true)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error('Could not load ornaments right now. Please try again in a moment.');
    }

    return (data || []).map((row) => ({
      ...row,
      publicUrl: getPublicImageUrl(row.image_path),
    }));
  }

  function createUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    // Simple RFC4122-v4-style fallback
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  async function uploadOrnament(blob, shape) {
    if (!cfg.ALLOWED_SHAPES.includes(shape)) {
      throw new Error('Please choose a valid ornament shape.');
    }
    if (!blob || (blob.type !== 'image/jpeg' && blob.type !== 'image/webp')) {
      throw new Error('Only JPEG or WebP photos can be uploaded.');
    }
    if (blob.size > cfg.MAX_IMAGE_BYTES) {
      throw new Error('This photo is still too large after shrinking. Please pick a different photo.');
    }

    const sb = getClient();
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const imagePath = `${createUuid()}.${ext}`;

    // 1. Upload image file to Storage bucket "ornaments"
    const { error: uploadError } = await sb.storage
      .from(cfg.STORAGE_BUCKET)
      .upload(imagePath, blob, {
        contentType: blob.type,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
      throw new Error('Could not upload your photo right now. Please check your internet and try again.');
    }

    // 2. Insert metadata row with approved: true (no .select() needed)
    const { error: insertError } = await sb
      .from(cfg.TABLE_NAME)
      .insert({
        image_path: imagePath,
        shape: shape,
        approved: true,
      });

    if (insertError) {
      console.error('Database insert error:', insertError);
      throw new Error('Your photo uploaded, but we could not finish hanging it. Please ask the family organizer to check the site.');
    }

    return { imagePath, shape };
  }

  async function updateOrnamentShape(id, shape) {
    if (!id) throw new Error('Missing ornament ID.');
    if (!cfg.ALLOWED_SHAPES.includes(shape)) {
      throw new Error('Please choose a valid ornament shape.');
    }

    const sb = getClient();
    const { data, error } = await sb
      .from(cfg.TABLE_NAME)
      .update({ shape })
      .eq('id', id)
      .select('id, shape');

    if (error) {
      console.error('Database update error:', error);
      throw new Error(
        'Editing shapes is currently turned off in Supabase. The tree organizer can enable UPDATE access or change it in the Supabase Dashboard.'
      );
    }
    if (!data || data.length === 0) {
      throw new Error(
        'Could not save the new shape — Supabase permissions do not allow visitors to edit photos yet. Ask the tree organizer to enable UPDATE access or edit it in Supabase.'
      );
    }
    return data[0];
  }

  async function deleteOrnament(id, imagePath) {
    if (!id) throw new Error('Missing ornament ID.');
    const sb = getClient();

    // 1. Delete row from public.ornaments
    const { data, error } = await sb
      .from(cfg.TABLE_NAME)
      .delete()
      .eq('id', id)
      .select('id');

    if (error) {
      console.error('Database delete error:', error);
      throw new Error(
        'Removing photos is currently turned off in Supabase. The tree organizer can enable DELETE access or remove it in the Supabase Dashboard.'
      );
    }
    if (!data || data.length === 0) {
      throw new Error(
        'Could not remove this photo — Supabase permissions do not allow visitors to delete photos yet. Ask the tree organizer to enable DELETE access or remove it in Supabase.'
      );
    }

    // 2. Best-effort delete from Storage bucket "ornaments"
    if (imagePath) {
      const { error: storageError } = await sb.storage
        .from(cfg.STORAGE_BUCKET)
        .remove([imagePath]);
      if (storageError) {
        console.warn('Storage delete warning (row was removed):', storageError);
      }
    }

    return true;
  }

  async function fetchLeaderboard(limit) {
    const sb = getClient();
    const rowLimit = Number(limit) || cfg.LEADERBOARD_LIMIT || 10;
    const { data, error } = await sb
      .from(cfg.LEADERBOARD_TABLE || 'leaderboard')
      .select('initials, score, wave, updated_at')
      .order('score', { ascending: false })
      .order('updated_at', { ascending: true })
      .limit(rowLimit);

    if (error) {
      console.error('Leaderboard fetch error:', error);
      throw new Error('Could not load the leaderboard right now.');
    }
    return data || [];
  }

  async function submitLeaderboardScore(initials, score, wave) {
    const cleanInitials = String(initials || '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 3);
    if (!/^[A-Z]{3}$/.test(cleanInitials)) {
      throw new Error('Please enter exactly 3 letters (A–Z).');
    }

    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const cleanWave = Math.max(1, Math.min(25, Math.floor(Number(wave) || 1)));

    const sb = getClient();
    const { data, error } = await sb.rpc('submit_leaderboard_score', {
      p_initials: cleanInitials,
      p_score: cleanScore,
      p_wave: cleanWave,
    });

    if (error) {
      console.error('Leaderboard submit error:', error);
      throw new Error('Could not save your score right now. Please try again in a moment.');
    }

    return {
      initials: cleanInitials,
      score: cleanScore,
      wave: cleanWave,
      isNewPersonalBest: Boolean(data),
    };
  }

  window.TREE_API = {
    fetchApprovedOrnaments,
    uploadOrnament,
    updateOrnamentShape,
    deleteOrnament,
    getPublicImageUrl,
    fetchLeaderboard,
    submitLeaderboardScore,
  };
})();
