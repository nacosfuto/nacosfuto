import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { resolveWebsiteSeo, applySeoMetadata } from '@nacos/config/seo';

export default function SEOHandler() {
  const location = useLocation();

  useEffect(() => {
    const seo = resolveWebsiteSeo(location.pathname);
    applySeoMetadata(seo);
  }, [location.pathname]);

  return null;
}
