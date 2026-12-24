package com.scamshield.sms

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

private const val QUEUE_TAG = "ScamShieldSmsQueue"
private const val QUEUE_PREFERENCES = "scamshield_sms_pending_queue"
private const val QUEUE_KEY = "pending_messages"
private const val MAX_PENDING_MESSAGES = 100
private const val CLAIM_LEASE_MS = 60_000L

internal data class PendingSms(
  val messageId: String,
  val sender: String,
  val body: String,
  val receivedAt: Long,
  val leaseUntil: Long = 0L,
)

internal object SmsPendingQueueStore {
  private val queueLock = Any()

  fun enqueue(context: Context, sms: PendingSms) {
    require(sms.messageId.isNotBlank()) { "SMS message ID must not be blank." }
    require(sms.sender.isNotBlank()) { "SMS sender must not be blank." }
    require(sms.receivedAt > 0L) { "SMS receive time must be positive." }

    synchronized(queueLock) {
      val preferences = queuePreferences(context)
      val entries = readQueue(preferences)
      if (entries.any { it.messageId == sms.messageId }) {
        return
      }
      check(entries.size < MAX_PENDING_MESSAGES) { "Pending SMS queue is full." }
      writeQueue(preferences, entries + sms.copy(leaseUntil = 0L))
    }
  }

  fun claimPending(context: Context): List<PendingSms> =
    synchronized(queueLock) {
      val preferences = queuePreferences(context)
      val entries = readQueue(preferences)
      val now = System.currentTimeMillis()
      val claimed = entries.filter { it.leaseUntil <= now }
      if (claimed.isNotEmpty()) {
        val claimedIds = claimed.mapTo(HashSet()) { it.messageId }
        writeQueue(
          preferences,
          entries.map { entry ->
            if (entry.messageId in claimedIds) {
              entry.copy(leaseUntil = now + CLAIM_LEASE_MS)
            } else {
              entry
            }
          },
        )
      }
      claimed
    }

  fun acknowledge(context: Context, messageId: String) {
    synchronized(queueLock) {
      val preferences = queuePreferences(context)
      val entries = readQueue(preferences)
      val updated = entries.filterNot { it.messageId == messageId }
      if (updated.size != entries.size) {
        writeQueue(preferences, updated)
      }
    }
  }

  fun retry(context: Context, messageId: String) {
    synchronized(queueLock) {
      val preferences = queuePreferences(context)
      val entries = readQueue(preferences)
      val updated = entries.map { entry ->
        if (entry.messageId == messageId) entry.copy(leaseUntil = 0L) else entry
      }
      if (updated != entries) {
        writeQueue(preferences, updated)
      }
    }
  }

  fun hasPending(context: Context, messageId: String): Boolean =
    synchronized(queueLock) {
      readQueue(queuePreferences(context)).any { it.messageId == messageId }
    }

  private fun readQueue(preferences: SharedPreferences): List<PendingSms> {
    val serialized = preferences.getString(QUEUE_KEY, null) ?: return emptyList()
    val array = try {
      JSONArray(serialized)
    } catch (_: JSONException) {
      Log.w(QUEUE_TAG, "Discarding malformed pending SMS queue data.")
      writeQueue(preferences, emptyList())
      return emptyList()
    }

    val messages = ArrayList<PendingSms>(array.length())
    val messageIds = HashSet<String>()
    var discardedMalformedEntry = false
    for (index in 0 until array.length()) {
      val message = try {
        array.getJSONObject(index).toPendingSms()
      } catch (_: JSONException) {
        null
      }
      if (
        message == null ||
        messages.size >= MAX_PENDING_MESSAGES ||
        !messageIds.add(message.messageId)
      ) {
        discardedMalformedEntry = true
      } else {
        messages.add(message)
      }
    }

    if (discardedMalformedEntry) {
      Log.w(QUEUE_TAG, "Discarding malformed, duplicate, or excess pending SMS queue entries.")
      writeQueue(preferences, messages)
    }
    return messages
  }

  private fun JSONObject.toPendingSms(): PendingSms? {
    val messageId = opt("messageId") as? String ?: return null
    val sender = opt("sender") as? String ?: return null
    val body = opt("body") as? String ?: return null
    val receivedAtValue = opt("receivedAt") as? Number ?: return null
    val leaseUntilValue = opt("leaseUntil") as? Number ?: return null
    val receivedAt = receivedAtValue.toLong()
    val leaseUntil = leaseUntilValue.toLong()
    if (
      messageId.isBlank() ||
      sender.isBlank() ||
      receivedAt <= 0L ||
      receivedAtValue.toDouble() != receivedAt.toDouble() ||
      leaseUntil < 0L ||
      leaseUntilValue.toDouble() != leaseUntil.toDouble()
    ) {
      return null
    }

    return PendingSms(messageId, sender, body, receivedAt, leaseUntil)
  }

  private fun writeQueue(preferences: SharedPreferences, messages: List<PendingSms>) {
    val array = JSONArray()
    messages.forEach { message ->
      array.put(
        JSONObject()
          .put("messageId", message.messageId)
          .put("sender", message.sender)
          .put("body", message.body)
          .put("receivedAt", message.receivedAt)
          .put("leaseUntil", message.leaseUntil),
      )
    }
    check(preferences.edit().putString(QUEUE_KEY, array.toString()).commit()) {
      "Could not persist the pending SMS queue."
    }
  }

  private fun queuePreferences(context: Context): SharedPreferences =
    context.getSharedPreferences(QUEUE_PREFERENCES, Context.MODE_PRIVATE)
}
