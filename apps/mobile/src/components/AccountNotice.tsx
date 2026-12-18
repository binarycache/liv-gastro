import { useState } from "react";
import { useAuth, type AccountNotice } from "../lib/auth";
import { formatClinicDay } from "../lib/slot-format";
import { ConfirmSheet } from "./ConfirmSheet";

/** What each notice says, in plain words. */
function wording(notice: AccountNotice): { title: string; message: string } {
  if (notice.kind === "restored") {
    return {
      title: "Welcome back",
      message: "Your account will not be deleted.",
    };
  }
  const day = formatClinicDay(notice.dueAt);
  return {
    title: "Deletion requested",
    message: day
      ? `Your account will be erased on ${day}. Sign in before then to keep it.`
      : "Your account will be erased in 30 days. Sign in before then to keep it.",
  };
}

/**
 * The one-time message after an account changed: the erase date after a delete
 * request (shown on the signed-out start), or that a sign-in kept the account.
 * It sits at the root so it shows wherever the person lands.
 */
export function AccountNoticeSheet() {
  const { notice, clearNotice } = useAuth();
  // The words stay while the sheet fades out.
  const [shown, setShown] = useState<AccountNotice | null>(notice);
  if (notice && notice !== shown) setShown(notice);
  const text = shown ? wording(shown) : null;

  return (
    <ConfirmSheet
      visible={!!notice}
      icon="checkmark-circle-outline"
      tone="success"
      title={text?.title ?? ""}
      message={text?.message}
      actions={[{ label: "OK", onPress: clearNotice }]}
      onClose={clearNotice}
    />
  );
}
