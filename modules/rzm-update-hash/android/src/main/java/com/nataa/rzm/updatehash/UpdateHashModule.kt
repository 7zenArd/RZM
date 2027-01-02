package com.nataa.rzm.updatehash

import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest

class UpdateHashModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RzmUpdateHash")

    AsyncFunction("sha256Async") { fileUri: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val uri = Uri.parse(fileUri)
      require(uri.scheme == "file" && uri.path != null) { "Invalid update file" }
      val file = File(requireNotNull(uri.path)).canonicalFile
      val cache = context.cacheDir.canonicalFile
      require(file.parentFile == cache && file.name.matches(Regex("rzm-update-[0-9]+\\.[0-9]+\\.[0-9]+\\.apk"))) { "Invalid update path" }
      val digest = MessageDigest.getInstance("SHA-256")
      file.inputStream().buffered().use { input ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
          val count = input.read(buffer)
          if (count < 0) break
          digest.update(buffer, 0, count)
        }
      }
      digest.digest().joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }
  }
}
