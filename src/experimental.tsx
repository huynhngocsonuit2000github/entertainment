import { useState } from 'react';
import type { ReactNode } from 'react';

export function useExperimentalFeature(feature: string) {
  const key = `entertainment:experimental:${feature}`;
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  });
  const [saved, setSaved] = useState(true);

  function update(value: boolean) {
    setEnabled(value);
    try {
      localStorage.setItem(key, String(value));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }

  return { enabled, update, saved };
}

export function ExperimentalFeatures({ children }: { children: ReactNode }) {
  return (
    <section className="panel">
      <h2>Experimental features</h2>
      {children}
    </section>
  );
}
