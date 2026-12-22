import { requireOptionalNativeModule } from "expo";

interface GoogleSignInModule {
  signIn(webClientId: string): Promise<string>;
  signOut(): Promise<void>;
}

// Present only in the installed Android app: not in Expo Go, on iPhone or in the web preview.
const native = requireOptionalNativeModule<GoogleSignInModule>("CytGoogleSignIn");

export const googleSignInSupported = native !== null;

/** Opens Google's account picker. Resolves to an ID token, or null when the person closes it. */
export async function getGoogleCredential(webClientId: string): Promise<string | null> {
  if (!native) throw new Error("Google sign-in isn't available on this device.");
  try {
    return await native.signIn(webClientId);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "ERR_GOOGLE_CANCELLED") return null;
    if (code === "ERR_GOOGLE_NO_ACCOUNT") throw new Error("Add a Google account in your phone's settings, then try again.");
    throw new Error("Google sign-in didn't work. Check your connection and try again, or use your email.");
  }
}

export async function forgetGoogleAccount(): Promise<void> {
  await native?.signOut().catch(() => undefined);
}
