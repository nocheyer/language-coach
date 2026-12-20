"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { BookOpen, Headphones, Layers, MessageCircle, Mic } from "lucide-react";
import { strings, type Lang } from "@/lib/i18n";

export default function TabBar({ lang }: { lang: Lang }) {
  const path = usePathname();
  const router = useRouter();
  const t = strings(lang).tabs;
  const tabs = [
    { href: "/", label: t.today, icon: Headphones },
    { href: "/talk", label: t.talk, icon: Mic },
    { href: "/drill", label: t.drill, icon: Layers },
    { href: "/feedback", label: t.feedback, icon: MessageCircle },
    { href: "/learn", label: t.learn, icon: BookOpen },
  ];

  // "Today" follows the phone's timezone, so the server dates sessions where the learner actually is.
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && !document.cookie.includes(`tz=${encodeURIComponent(tz)}`)) {
      document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax; secure`;
      router.refresh();
    }
  }, [router]);

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-zinc-800 bg-[#F5EEE3]/95 backdrop-blur pb-safe">
      <div className="mx-auto flex max-w-lg">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" || path.startsWith("/episodes") : path.startsWith(href);
          return (
            <Link key={href} href={href} className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] ${active ? "text-blue-500" : "text-zinc-500"}`}>
              <Icon size={22} strokeWidth={active ? 2.3 : 1.8} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
