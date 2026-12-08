package com.example.pantrychef

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

/**
 * Hosts the Tauri WebView and exposes a small native bridge as
 * `window.PantryNative` for the few things a WebView cannot do itself:
 * keeping the screen on, system bar colours, opening settings screens,
 * Do Not Disturb and battery-optimisation checks, vibration, and saving
 * the export file through the system "Save as" picker.
 */
class MainActivity : TauriActivity() {
  private var webView: WebView? = null
  private var pendingExport: String? = null
  private lateinit var createDocument: ActivityResultLauncher<String>

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    createDocument = registerForActivityResult(
      ActivityResultContracts.CreateDocument("application/json")
    ) { uri -> onExportPicked(uri) }

    // Old WebViews report env(safe-area-inset-*) as 0, so pad the content
    // view by the system bars (and the keyboard) on every Android version.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { v, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
      v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
      WindowInsetsCompat.CONSUMED
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    this.webView = webView
    webView.addJavascriptInterface(Bridge(), "PantryNative")
  }

  private fun callJs(script: String) {
    runOnUiThread { webView?.evaluateJavascript(script, null) }
  }

  private fun onExportPicked(uri: Uri?) {
    val data = pendingExport
    pendingExport = null
    if (uri == null || data == null) {
      callJs("window.PantryNativeCallbacks && window.PantryNativeCallbacks.onExport(false)")
      return
    }
    val ok = try {
      contentResolver.openOutputStream(uri, "wt")?.use { it.write(data.toByteArray(Charsets.UTF_8)) }
      true
    } catch (e: Exception) {
      false
    }
    callJs("window.PantryNativeCallbacks && window.PantryNativeCallbacks.onExport($ok)")
  }

  private fun startSettings(intent: Intent) {
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      startActivity(intent)
    } catch (e: Exception) {
      val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
      fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { startActivity(fallback) } catch (ignored: Exception) { }
    }
  }

  inner class Bridge {
    @JavascriptInterface
    fun sdkInt(): Int = android.os.Build.VERSION.SDK_INT

    @JavascriptInterface
    fun keepScreenOn(on: Boolean) {
      runOnUiThread {
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }

    @JavascriptInterface
    fun setSystemBars(color: String, darkIcons: Boolean) {
      runOnUiThread {
        try {
          findViewById<View>(android.R.id.content).setBackgroundColor(Color.parseColor(color))
        } catch (ignored: IllegalArgumentException) { }
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = darkIcons
        controller.isAppearanceLightNavigationBars = darkIcons
      }
    }

    @JavascriptInterface
    fun notificationsEnabled(): Boolean =
      NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()

    @JavascriptInterface
    fun isDoNotDisturb(): Boolean {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val filter = nm.currentInterruptionFilter
      return filter != NotificationManager.INTERRUPTION_FILTER_ALL &&
        filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
    }

    @JavascriptInterface
    fun isIgnoringBatteryOptimizations(): Boolean {
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      return pm.isIgnoringBatteryOptimizations(packageName)
    }

    @JavascriptInterface
    fun openNotificationSettings() {
      val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
      intent.putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
      startSettings(intent)
    }

    @JavascriptInterface
    fun openAppSettings() {
      startSettings(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
    }

    @JavascriptInterface
    fun openBatterySettings() {
      startSettings(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    }

    @JavascriptInterface
    fun vibrate(pattern: String) {
      val timings = pattern.split(",").mapNotNull { it.trim().toLongOrNull() }.toLongArray()
      if (timings.isEmpty()) return
      @Suppress("DEPRECATION")
      val vibrator = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
      if (!vibrator.hasVibrator()) return
      vibrator.vibrate(VibrationEffect.createWaveform(timings, -1))
    }

    @JavascriptInterface
    fun exportFile(fileName: String, content: String) {
      pendingExport = content
      runOnUiThread { createDocument.launch(fileName) }
    }
  }
}
