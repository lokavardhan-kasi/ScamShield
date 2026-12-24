package com.scamshield.sms

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class SmsQueueModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "SmsQueue"

  @ReactMethod
  fun getPermissionStatus(promise: Promise) {
    runQueueOperation(promise, "SMS_PERMISSION_STATUS_FAILED") {
      val status = SmsPermissionStore.getStatus(reactContext)
      promise.resolve(
        Arguments.createMap().apply {
          putString("sms", status.sms)
          putString("notifications", status.notifications)
        },
      )
    }
  }

  @ReactMethod
  fun markPermissionRequest(sms: Boolean, notifications: Boolean, promise: Promise) {
    runQueueOperation(promise, "SMS_PERMISSION_STATUS_FAILED") {
      SmsPermissionStore.markRequested(reactContext, sms, notifications)
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun recordPermissionRequestResults(
    smsRequested: Boolean,
    smsResult: String,
    notificationsRequested: Boolean,
    notificationsResult: String,
    promise: Promise,
  ) {
    runQueueOperation(promise, "SMS_PERMISSION_STATUS_FAILED") {
      SmsPermissionStore.recordResults(
        reactContext,
        smsRequested,
        smsResult,
        notificationsRequested,
        notificationsResult,
      )
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun openAppSettings(promise: Promise) {
    runQueueOperation(promise, "SMS_SETTINGS_OPEN_FAILED") {
      reactContext.startActivity(
        Intent(
          Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
          Uri.fromParts("package", reactContext.packageName, null),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun notifyAssessment(
    assessmentId: String,
    sender: String,
    riskLevel: String,
    deepLink: String,
    promise: Promise,
  ) {
    runQueueOperation(promise, "SMS_NOTIFICATION_FAILED") {
      promise.resolve(
        SmsNotificationCenter.notifyAssessment(
          reactContext,
          assessmentId,
          sender,
          riskLevel,
          deepLink,
        ),
      )
    }
  }

  @ReactMethod
  fun enqueue(
    messageId: String,
    sender: String,
    body: String,
    receivedAt: Double,
    promise: Promise,
  ) {
    runQueueOperation(promise, "SMS_QUEUE_ENQUEUE_FAILED") {
      require(receivedAt.isFinite() && receivedAt > 0 && receivedAt % 1.0 == 0.0) {
        "SMS receive time must be a positive integer."
      }
      SmsPendingQueueStore.enqueue(
        reactContext,
        PendingSms(messageId, sender, body, receivedAt.toLong()),
      )
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun listPending(promise: Promise) {
    runQueueOperation(promise, "SMS_QUEUE_READ_FAILED") {
      val messages = SmsPendingQueueStore.claimPending(reactContext)
      val result = Arguments.createArray()
      messages.forEach { message ->
        result.pushMap(
          Arguments.createMap().apply {
            putString("messageId", message.messageId)
            putString("sender", message.sender)
            putString("body", message.body)
            putDouble("receivedAt", message.receivedAt.toDouble())
          },
        )
      }
      promise.resolve(result)
    }
  }

  @ReactMethod
  fun acknowledge(messageId: String, promise: Promise) {
    runQueueOperation(promise, "SMS_QUEUE_ACKNOWLEDGE_FAILED") {
      SmsPendingQueueStore.acknowledge(reactContext, messageId)
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun retry(messageId: String, promise: Promise) {
    runQueueOperation(promise, "SMS_QUEUE_RETRY_FAILED") {
      SmsPendingQueueStore.retry(reactContext, messageId)
      promise.resolve(null)
    }
  }

  private inline fun runQueueOperation(
    promise: Promise,
    errorCode: String,
    operation: () -> Unit,
  ) {
    try {
      operation()
    } catch (error: Exception) {
      promise.reject(errorCode, "Could not complete the pending SMS queue operation.", error)
    }
  }
}
