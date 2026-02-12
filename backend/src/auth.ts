import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { emailOTP } from "better-auth/plugins";
import { createVibecodeSDK } from "@vibecodeapp/backend-sdk";
import { prisma } from "./prisma";
import { env } from "./env";

const vibecode = createVibecodeSDK();

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "sqlite" }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BACKEND_URL,
  trustedOrigins: [
    "http://localhost:*",
    "http://127.0.0.1:*",
    "https://*.dev.vibecode.run",
    "https://*.vibecode.run",
    "https://*.vibecodeapp.com",
    env.BACKEND_URL,
  ],
  plugins: [
    emailOTP({
      async sendVerificationOTP({ email, otp, type }) {
        console.log("[AUTH] sendVerificationOTP called:", { email, type, otp });
        if (type !== "sign-in") {
          console.log("[AUTH] Skipping OTP - type is not sign-in");
          return;
        }
        try {
          console.log("[AUTH] Sending OTP via Vibecode SDK...");
          await vibecode.email.sendOTP({
            to: email,
            code: String(otp),
            fromName: "StreamDeck",
            lang: "en",
          });
          console.log("[AUTH] OTP sent successfully to:", email);
        } catch (error) {
          console.error("[AUTH] Failed to send OTP:", error);
          throw error;
        }
      },
    }),
  ],
  advanced: {
    crossSubDomainCookies: { enabled: true },
    disableCSRFCheck: true,
    defaultCookieAttributes: {
      sameSite: "none",
      secure: true,
      partitioned: true,
    },
  },
});
