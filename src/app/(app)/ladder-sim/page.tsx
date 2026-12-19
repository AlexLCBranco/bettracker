'use client';

// BT-139: the sim's old address, with or without a ladder in it: the Ladders page's Sim tab now. The browser goes
// there itself (the menu has that page loaded already), so the server answers no redirect.

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function OldLadderSimPage() {
  const router = useRouter();
  useEffect(() => {
    const ladder = new URLSearchParams(window.location.search).get('ladder');
    router.replace(`/ladders?tab=sim${ladder ? `&ladder=${encodeURIComponent(ladder)}` : ''}`);
  }, [router]);
  return null;
}
