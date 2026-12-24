package com.scamshield.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.telephony.SmsMessage
import android.provider.Telephony
import android.util.Log
import com.facebook.react.HeadlessJsTaskService
import java.security.MessageDigest

private const val TAG = "ScamShieldSmsReceiver"
private const val DEDUPE_PREFERENCES = "scamshield_sms_dedupe"
private const val DEDUPE_IDS_KEY = "recent_message_ids"
private const val MAX_DEDUPE_IDS = 256
private const val EXTRA_MESSAGE_ID = "messageId"
private const val EXTRA_SENDER = "sender"
private const val EXTRA_BODY = "body"
private const val EXTRA_RECEIVED_AT = "receivedAt"

private data class IncomingSms(
  val messageId: String,
  val sender: String,
  val body: String,
  val receivedAt: Long,
)

class SmsReceivedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) {
      return
    }

    val sms = try {
      extractSms(intent)
    } catch (error: RuntimeException) {
      Log.w(TAG, "Ignoring malformed SMS_RECEIVED broadcast.", error)
      return
    } ?: run {
      Log.w(TAG, "Ignoring SMS_RECEIVED broadcast with invalid message data.")
      return
    }

    val shouldStartService = try {
      enqueueIfNeeded(context, sms)
    } catch (_: Exception) {
      Log.e(TAG, "Could not persist the received SMS for background processing.")
      return
    }
    if (!shouldStartService) {
      return
    }

    val serviceIntent = Intent(context, SmsHeadlessJsTaskService::class.java).apply {
      putExtra(EXTRA_MESSAGE_ID, sms.messageId)
      putExtra(EXTRA_SENDER, sms.sender)
      putExtra(EXTRA_BODY, sms.body)
      putExtra(EXTRA_RECEIVED_AT, sms.receivedAt)
    }

    try {
      if (context.startService(serviceIntent) == null) {
        forgetMessageSafely(context, sms.messageId)
        Log.e(TAG, "Could not start the SMS background-processing service.")
        return
      }
      HeadlessJsTaskService.acquireWakeLockNow(context)
    } catch (error: IllegalStateException) {
      forgetMessageSafely(context, sms.messageId)
      Log.e(TAG, "Android rejected the SMS background-processing service start.", error)
    } catch (error: SecurityException) {
      forgetMessageSafely(context, sms.messageId)
      Log.e(TAG, "SMS background-processing service start was not permitted.", error)
    }
  }

  private fun extractSms(intent: Intent): IncomingSms? {
    val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return null
    if (messages.isEmpty()) {
      return null
    }

    val sender = messages.first().originatingAddress?.takeIf { it.isNotBlank() } ?: return null
    if (messages.any { it.originatingAddress != sender }) {
      return null
    }

    val bodyParts = messages.mapNotNull(SmsMessage::getMessageBody)
    if (bodyParts.size != messages.size) {
      return null
    }
    val body = bodyParts.joinToString(separator = "")
    val receivedAt = messages.maxOf(SmsMessage::getTimestampMillis)
    if (receivedAt <= 0L) {
      return null
    }

    return IncomingSms(
      messageId = createMessageId(sender, body, receivedAt),
      sender = sender,
      body = body,
      receivedAt = receivedAt,
    )
  }

  private fun createMessageId(sender: String, body: String, receivedAt: Long): String {
    val payload = "$sender\u0000$receivedAt\u0000$body"
    return MessageDigest.getInstance("SHA-256")
      .digest(payload.toByteArray(Charsets.UTF_8))
      .joinToString(separator = "") { byte -> "%02x".format(byte) }
  }

  private fun rememberMessage(context: Context, messageId: String): Boolean =
    synchronized(dedupeLock) {
      val preferences = dedupePreferences(context)
      val recentIds = readRecentIds(preferences)
      if (messageId in recentIds) {
        return@synchronized false
      }

      val updatedIds = (recentIds + messageId).takeLast(MAX_DEDUPE_IDS)
      preferences.edit().putString(DEDUPE_IDS_KEY, updatedIds.joinToString("\n")).apply()
      true
    }

  private fun enqueueIfNeeded(context: Context, sms: IncomingSms): Boolean =
    synchronized(dedupeLock) {
      val recentIds = readRecentIds(dedupePreferences(context))
      if (sms.messageId in recentIds) {
        return@synchronized SmsPendingQueueStore.hasPending(context, sms.messageId)
      }

      SmsPendingQueueStore.enqueue(
        context,
        PendingSms(sms.messageId, sms.sender, sms.body, sms.receivedAt),
      )
      rememberMessage(context, sms.messageId)
      true
    }

  private fun forgetMessage(context: Context, messageId: String) {
    synchronized(dedupeLock) {
      val preferences = dedupePreferences(context)
      val updatedIds = readRecentIds(preferences).filterNot { it == messageId }
      preferences.edit().putString(DEDUPE_IDS_KEY, updatedIds.joinToString("\n")).apply()
    }
  }

  private fun forgetMessageSafely(context: Context, messageId: String) {
    try {
      forgetMessage(context, messageId)
    } catch (_: RuntimeException) {
      Log.e(TAG, "Could not reset SMS duplicate-detection storage.")
    }
  }

  private fun readRecentIds(preferences: SharedPreferences): List<String> =
    preferences.getString(DEDUPE_IDS_KEY, "").orEmpty()
      .lineSequence()
      .filter { it.isNotBlank() }
      .toList()

  private fun dedupePreferences(context: Context): SharedPreferences =
    context.getSharedPreferences(DEDUPE_PREFERENCES, Context.MODE_PRIVATE)

  private companion object {
    val dedupeLock = Any()
  }
}
