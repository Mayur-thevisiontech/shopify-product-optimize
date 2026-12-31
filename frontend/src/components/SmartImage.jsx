import React, { useState, useEffect } from 'react';
import { ProductArt } from '../utils/productArt.jsx';

function isPlaceholderUrl(url) {
  if (!url) return true;
  return /cdn\.shopify\.com\/demo\//i.test(url);
}

/**
 * Displays a live Shopify CDN image when valid; seamlessly falls back to
 * crisp inline product studio artwork for demo placeholders or failed loads.
 */
export function SmartImage({ url, alt = '', artVariant = 'mug', angle = 0 }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url || failed || isPlaceholderUrl(url)) {
    return <ProductArt variant={artVariant} angle={angle} label={alt} />;
  }

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
