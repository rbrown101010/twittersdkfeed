import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

const backendUrl = import.meta.env.VITE_BACKEND_URL;

export const authClient = createAuthClient({
  baseURL: backendUrl,
  plugins: [emailOTPClient()],
  fetchOptions: {
    credentials: "include",
  },
});

export const { useSession, signOut } = authClient;
