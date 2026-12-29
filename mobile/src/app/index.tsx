import { Redirect } from "expo-router";
import { homeFor, useProfile } from "@/lib/session";

export default function Start() {
  const user = useProfile();
  return <Redirect href={user ? homeFor(user.role) : "/login"} />;
}
