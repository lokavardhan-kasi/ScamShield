package com.scamshield.sms

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

private const val TASK_NAME = "ScamShieldIncomingSms"
private const val EXTRA_MESSAGE_ID = "messageId"
private const val EXTRA_SENDER = "sender"
private const val EXTRA_BODY = "body"
private const val EXTRA_RECEIVED_AT = "receivedAt"
private const val TASK_TIMEOUT_MS = 15_000L

class SmsHeadlessJsTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras = intent?.extras ?: return null
    val messageId = extras.getString(EXTRA_MESSAGE_ID)?.takeIf { it.isNotBlank() } ?: return null
    val sender = extras.getString(EXTRA_SENDER) ?: return null
    val body = extras.getString(EXTRA_BODY) ?: return null
    val receivedAt = extras.getLong(EXTRA_RECEIVED_AT, -1L)
    if (receivedAt <= 0L) {
      return null
    }

    val taskData = Arguments.createMap().apply {
      putString(EXTRA_MESSAGE_ID, messageId)
      putString(EXTRA_SENDER, sender)
      putString(EXTRA_BODY, body)
      putDouble(EXTRA_RECEIVED_AT, receivedAt.toDouble())
    }
    return HeadlessJsTaskConfig(TASK_NAME, taskData, TASK_TIMEOUT_MS, true)
  }
}
