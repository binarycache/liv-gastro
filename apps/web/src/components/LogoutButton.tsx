"use client";

import { signOut } from "next-auth/react";

export default function LogoutButton({
  label = "Log out",
}: {
  label?: string;
}) {
  return (
    <button
      onClick={() => signOut({ callbackUrl: "/" })}
      className="btn-secondary !py-2 !px-3.5"
    >
      {label}
    </button>
  );
}
