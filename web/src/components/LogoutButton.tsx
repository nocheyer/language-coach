"use client";

export default function LogoutButton({ label }: { label: string }) {
  return (
    <button
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
      className="w-full rounded-xl bg-zinc-900 py-3 text-sm text-zinc-500"
    >
      {label}
    </button>
  );
}
