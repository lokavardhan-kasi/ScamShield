package com.scamshield.sms

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.app.NotificationManager

private const val PERMISSION_PREFERENCES = "scamshield_sms_permissions"
private const val SMS_REQUESTED_KEY = "sms_requested"
private const val SMS_PERMANENTLY_DENIED_KEY = "sms_permanently_denied"
private const val NOTIFICATIONS_REQUESTED_KEY = "notifications_requested"
private const val NOTIFICATIONS_PERMANENTLY_DENIED_KEY = "notifications_permanently_denied"

internal data class SmsPermissionStatus(
  val sms: String,
  val notifications: String,
)

internal object SmsPermissionStore {
  private const val GRANTED = "granted"
  private const val DENIED = "denied"
  private const val PERMANENTLY_DENIED = "permanentlyDenied"
  private const val NOT_REQUESTED = "notRequested"

  fun getStatus(context: Context): SmsPermissionStatus {
    val preferences = context.getSharedPreferences(PERMISSION_PREFERENCES, Context.MODE_PRIVATE)
    val sms = runtimePermissionStatus(
      context,
      Manifest.permission.RECEIVE_SMS,
      preferences.getBoolean(SMS_REQUESTED_KEY, false),
      preferences.getBoolean(SMS_PERMANENTLY_DENIED_KEY, false),
    )
    val notifications = notificationStatus(context, preferences)
    return SmsPermissionStatus(sms, notifications)
  }

  fun markRequested(context: Context, sms: Boolean, notifications: Boolean) {
    val editor = context.getSharedPreferences(PERMISSION_PREFERENCES, Context.MODE_PRIVATE).edit()
    if (sms) {
      editor.putBoolean(SMS_REQUESTED_KEY, true)
    }
    if (notifications && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      editor.putBoolean(NOTIFICATIONS_REQUESTED_KEY, true)
    }
    check(editor.commit()) { "Could not record SMS permission request state." }
  }

  fun recordResults(
    context: Context,
    smsRequested: Boolean,
    smsResult: String,
    notificationsRequested: Boolean,
    notificationsResult: String,
  ) {
    val editor = context.getSharedPreferences(PERMISSION_PREFERENCES, Context.MODE_PRIVATE).edit()
    if (smsRequested) {
      require(isRequestResult(smsResult)) { "Invalid SMS permission request result." }
      editor
        .putBoolean(SMS_REQUESTED_KEY, true)
        .putBoolean(SMS_PERMANENTLY_DENIED_KEY, smsResult == "never_ask_again")
    }
    if (notificationsRequested && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      require(isRequestResult(notificationsResult)) {
        "Invalid notification permission request result."
      }
      editor
        .putBoolean(NOTIFICATIONS_REQUESTED_KEY, true)
        .putBoolean(
          NOTIFICATIONS_PERMANENTLY_DENIED_KEY,
          notificationsResult == "never_ask_again",
        )
    }
    check(editor.commit()) { "Could not save SMS permission request results." }
  }

  fun canPostNotifications(context: Context): Boolean =
    notificationStatus(
      context,
      context.getSharedPreferences(PERMISSION_PREFERENCES, Context.MODE_PRIVATE),
    ) == GRANTED

  private fun runtimePermissionStatus(
    context: Context,
    permission: String,
    requested: Boolean,
    permanentlyDenied: Boolean,
  ): String {
    if (context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
      return GRANTED
    }
    if (!requested) {
      return NOT_REQUESTED
    }
    return if (permanentlyDenied) PERMANENTLY_DENIED else DENIED
  }

  private fun notificationStatus(
    context: Context,
    preferences: android.content.SharedPreferences,
  ): String {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val runtimeStatus = runtimePermissionStatus(
        context,
        Manifest.permission.POST_NOTIFICATIONS,
        preferences.getBoolean(NOTIFICATIONS_REQUESTED_KEY, false),
        preferences.getBoolean(NOTIFICATIONS_PERMANENTLY_DENIED_KEY, false),
      )
      if (runtimeStatus != GRANTED) {
        return runtimeStatus
      }
    }

    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    return if (manager != null && manager.areNotificationsEnabled()) {
      GRANTED
    } else {
      PERMANENTLY_DENIED
    }
  }

  private fun isRequestResult(result: String): Boolean =
    result == "granted" || result == "denied" || result == "never_ask_again"
}
