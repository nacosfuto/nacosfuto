import { useEffect } from 'react';
import { ensureGsapRegistered } from '@nacos/animations';

export default function GSAPWrapper({ children }) {
  useEffect(() => {
    ensureGsapRegistered();
  }, []);

  return <>{children}</>;
}