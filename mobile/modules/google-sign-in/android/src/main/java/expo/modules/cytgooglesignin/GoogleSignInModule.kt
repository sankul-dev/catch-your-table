package expo.modules.cytgooglesignin

import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Google's account picker through Android's Credential Manager. */
class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CytGoogleSignIn")

    /** Resolves to a Google ID token whose audience is [webClientId], for the server to verify. */
    AsyncFunction("signIn") Coroutine { webClientId: String ->
      return@Coroutine signIn(webClientId)
    }

    /** Makes Google ask which account to use next time. */
    AsyncFunction("signOut") Coroutine { ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
    }
  }

  private suspend fun signIn(webClientId: String): String {
    val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
    val request = GetCredentialRequest.Builder()
      .addCredentialOption(GetSignInWithGoogleOption.Builder(webClientId).build())
      .build()
    try {
      val credential = CredentialManager.create(activity).getCredential(activity, request).credential
      if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        throw CodedException("ERR_GOOGLE_FAILED", "Google returned an unexpected credential type", null)
      }
      return GoogleIdTokenCredential.createFrom(credential.data).idToken
    } catch (e: GetCredentialCancellationException) {
      // Google also reports an app it doesn't recognise as a cancellation, so keep the reason in the device log.
      Log.w(TAG, "Sign-in cancelled: ${e.message}")
      throw CodedException("ERR_GOOGLE_CANCELLED", e.message, e)
    } catch (e: NoCredentialException) {
      throw CodedException("ERR_GOOGLE_NO_ACCOUNT", e.message, e)
    } catch (e: GetCredentialException) {
      Log.w(TAG, "Sign-in failed: ${e.type}", e)
      throw CodedException("ERR_GOOGLE_FAILED", e.message, e)
    } catch (e: GoogleIdTokenParsingException) {
      throw CodedException("ERR_GOOGLE_FAILED", e.message, e)
    }
  }

  private companion object {
    const val TAG = "CytGoogleSignIn"
  }
}
