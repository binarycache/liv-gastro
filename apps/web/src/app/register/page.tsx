import { isGoogleAuthEnabled } from "@/lib/auth";
import RegisterForm from "./RegisterForm";

export default function RegisterPage() {
  return <RegisterForm googleEnabled={isGoogleAuthEnabled()} />;
}
