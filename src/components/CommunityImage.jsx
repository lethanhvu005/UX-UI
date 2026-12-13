import React, { useEffect, useState } from 'react';
import { View } from '../primitives';
import { Img } from '../ui';

// Image bytes are kept behind the authenticated API. Never put bearer tokens
// in a public image URL. Cache only a small, session-scoped set in memory.
const cache = new Map();
const MAX_ITEMS = 60;
export function CommunityImage({ social, imageId, version = 0, style, mode = 'cover' }) {
  const scopedId = (social?.scopeKey || 'guest') + ':' + imageId + ':' + version;
  const [uri, setUri] = useState(() => cache.get(scopedId) || null);
  useEffect(() => {
    let live = true;
    if (!imageId || social?.status !== 'ready') { setUri(null); return () => { live = false; }; }
    const existing = cache.get(scopedId);
    if (existing) { setUri(existing); return () => { live = false; }; }
    setUri(null);
    social.loadPostImage(imageId).then(value => {
      if (!live) return;
      cache.set(scopedId,value);
      if (cache.size > MAX_ITEMS) cache.delete(cache.keys().next().value);
      setUri(value);
    }).catch(() => { if (live) setUri(null); });
    return () => { live = false; };
  }, [scopedId, social?.status]);
  if (!uri) return <View style={[style, { backgroundColor: '#e5f1e3' }]} />;
  return <Img name={uri} mode={mode} style={style} />;
}
