"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function Refresh({ every }: { every: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [every, router]);
  return null;
}
