package com.scamshield.sms

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build

private const val NOTIFICATION_PREFERENCES = "scamshield_sms_notifications"
private const val DELIVERED_IDS_KEY = "delivered_assessment_ids"
private const val MAX_DELIVERED_IDS = 512
private const val HIGH_RISK_CHANNEL_ID = "scamshield_sms_high_risk"
private const val STANDARD_CHANNEL_ID = "scamshield_sms_assessments"

internal object SmsNotificationCenter {
  private val notificationLock = Any()

  fun notifyAssessment(
    context: Context,
    assessmentId: String,
    sender: String,
    riskLevel: String,
    deepLink: String,
  ): String =
    synchronized(notificationLock) {
      require(assessmentId.isNotBlank()) { "Assessment ID must not be blank." }
      require(sender.isNotBlank()) { "SMS sender must not be blank." }
      require(riskLevel == "Low" || riskLevel == "Medium" || riskLevel == "High") {
        "Invalid SMS assessment risk level."
      }
      require(isAssessmentDeepLink(deepLink, assessmentId)) {
        "Invalid SMS assessment notification link."
      }

      if (!SmsPermissionStore.canPostNotifications(context)) {
        return@synchronized "permissionDenied"
      }

      val preferences = context.getSharedPreferences(NOTIFICATION_PREFERENCES, Context.MODE_PRIVATE)
      val deliveredIds = preferences.getString(DELIVERED_IDS_KEY, "").orEmpty()
        .lineSequence()
        .filter { it.isNotBlank() }
        .toList()
      if (assessmentId in deliveredIds) {
        return@synchronized "duplicate"
      }

      val manager = context.getSystemService(NotificationManager::class.java)
        ?: error("Android notification service is unavailable.")
      createChannels(manager)
      val channelId = if (riskLevel == "High") HIGH_RISK_CHANNEL_ID else STANDARD_CHANNEL_ID
      val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?: error("Could not create the ScamShield notification destination.")
      launchIntent.action = Intent.ACTION_VIEW
      launchIntent.data = Uri.parse(deepLink)
      launchIntent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)

      val pendingIntent = PendingIntent.getActivity(
        context,
        assessmentId.hashCode(),
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val safeSender = sender.replace(Regex("[\\r\\n]+"), " ").take(64)
      val warning = "From $safeSender. Verify unexpected requests independently."
      val notification = createBuilder(context, channelId)
        .setSmallIcon(
          context.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_dialog_info,
        )
        .setContentTitle("$riskLevel-risk SMS assessment")
        .setContentText(warning)
        .setStyle(Notification.BigTextStyle().bigText(warning))
        .setContentIntent(pendingIntent)
        .setAutoCancel(true)
        .setOnlyAlertOnce(true)
        .setCategory(Notification.CATEGORY_MESSAGE)
        .setVisibility(Notification.VISIBILITY_PRIVATE)
        .setPriority(
          if (riskLevel == "High") Notification.PRIORITY_HIGH else Notification.PRIORITY_DEFAULT,
        )
        .build()

      manager.notify(assessmentId, 0, notification)
      val updatedIds = (deliveredIds + assessmentId).takeLast(MAX_DELIVERED_IDS)
      check(preferences.edit().putString(DELIVERED_IDS_KEY, updatedIds.joinToString("\n")).commit()) {
        "Could not record SMS notification delivery."
      }
      "posted"
    }

  private fun createChannels(manager: NotificationManager) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }
    manager.createNotificationChannel(
      NotificationChannel(
        HIGH_RISK_CHANNEL_ID,
        "High-risk SMS alerts",
        NotificationManager.IMPORTANCE_HIGH,
      ).apply {
        description = "Alerts for saved SMS assessments marked high risk."
      },
    )
    manager.createNotificationChannel(
      NotificationChannel(
        STANDARD_CHANNEL_ID,
        "SMS assessment alerts",
        NotificationManager.IMPORTANCE_DEFAULT,
      ).apply {
        description = "Alerts for saved SMS assessments."
      },
    )
  }

  private fun createBuilder(context: Context, channelId: String): Notification.Builder =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, channelId)
    } else {
      Notification.Builder(context)
    }

  private fun isAssessmentDeepLink(deepLink: String, assessmentId: String): Boolean {
    val uri = Uri.parse(deepLink)
    return !uri.scheme.isNullOrBlank() &&
      uri.host == "result" &&
      uri.getQueryParameter("assessmentId") == assessmentId
  }
}
