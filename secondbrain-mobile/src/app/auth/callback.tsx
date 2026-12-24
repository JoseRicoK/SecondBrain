import { Redirect } from "expo-router";
// The root session gate renders this only after OAuth established the session.
export default function AuthCallback() {
  return <Redirect href="/" />;
}
