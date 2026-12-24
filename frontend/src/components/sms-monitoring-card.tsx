import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { ActionButton, ScamText, SurfaceCard } from '@/components/scamshield-ui';
import { Colors, Spacing } from '@/constants/theme';
import {
  getSmsRuntimePermissionStatus,
  openSmsAppSettings,
  requestSmsRuntimePermissions,
} from '@/features/sms-detection/sms-android';
import type {
  RuntimePermissionState,
  SmsRuntimePermissionStatus,
} from '@/features/sms-detection/sms-android';

function permissionLabel(status: RuntimePermissionState): string {
  switch (status) {
    case 'granted':
      return 'Granted';
    case 'denied':
      return 'Denied';
    case 'permanentlyDenied':
      return 'Permanently denied';
    case 'notRequested':
      return 'Not requested';
  }
}

function canRequestPermission(status: RuntimePermissionState): boolean {
  return status === 'notRequested' || status === 'denied';
}

export function SmsMonitoringCard() {
  const [status, setStatus] = useState<SmsRuntimePermissionStatus>();
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState('');

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await getSmsRuntimePermissionStatus());
      setError('');
    } catch {
      setStatus(undefined);
      setError('Could not check SMS and notification permissions.');
    }
  }, []);

  useEffect(() => {
    void getSmsRuntimePermissionStatus()
      .then((nextStatus) => {
        setStatus(nextStatus);
        setError('');
      })
      .catch(() => {
        setStatus(undefined);
        setError('Could not check SMS and notification permissions.');
      });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshStatus();
      }
    });
    return () => subscription.remove();
  }, [refreshStatus]);

  const requestPermissions = async () => {
    setIsWorking(true);
    setError('');
    try {
      setStatus(await requestSmsRuntimePermissions());
    } catch {
      setStatus(undefined);
      setError('Could not request permissions. Check the Android app settings and try again.');
    } finally {
      setIsWorking(false);
    }
  };

  const openSettings = async () => {
    setIsWorking(true);
    setError('');
    try {
      await openSmsAppSettings();
    } catch {
      setError('Could not open Android app settings.');
    } finally {
      setIsWorking(false);
    }
  };

  const canRequestSms = status !== undefined && canRequestPermission(status.sms);
  const canRequestNotifications =
    status !== undefined && canRequestPermission(status.notifications);
  const hasRequestablePermission = canRequestSms || canRequestNotifications;
  const hasPermanentlyDeniedPermission =
    status?.sms === 'permanentlyDenied' ||
    status?.notifications === 'permanentlyDenied';
  const requestLabel = canRequestSms
    ? 'Enable SMS monitoring'
    : canRequestNotifications
      ? 'Enable notifications'
      : 'Review permissions';

  return (
    <SurfaceCard style={styles.card}>
      <ScamText variant="sectionTitle">SMS protection</ScamText>
      <ScamText tone="secondary">
        SMS access lets ScamShield assess incoming messages on this device. Notifications show
        the sender and risk level after an assessment is saved; they never include the full message.
        Choose Enable to request either permission.
      </ScamText>

      <View style={styles.permissionRows}>
        <View style={styles.permissionRow}>
          <ScamText>SMS access</ScamText>
          <ScamText
            tone={status?.sms === 'granted' ? 'primary' : 'secondary'}
            variant="label">
            {status ? permissionLabel(status.sms) : 'Checking…'}
          </ScamText>
        </View>
        <View style={styles.permissionRow}>
          <ScamText>Notifications</ScamText>
          <ScamText
            tone={status?.notifications === 'granted' ? 'primary' : 'secondary'}
            variant="label">
            {status ? permissionLabel(status.notifications) : 'Checking…'}
          </ScamText>
        </View>
      </View>

      {status?.sms === 'granted' ? (
        <ScamText tone="primary" variant="label">
          SMS monitoring is active.
        </ScamText>
      ) : (
        <ScamText tone="secondary" variant="small">
          SMS monitoring is off until SMS access is granted.
        </ScamText>
      )}

      {error ? (
        <ScamText tone="danger" variant="small">
          {error}
        </ScamText>
      ) : null}

      <ActionButton
        label={requestLabel}
        loading={isWorking}
        loadingLabel="Updating permissions…"
        disabled={!hasRequestablePermission}
        onPress={() => void requestPermissions()}
      />
      {hasPermanentlyDeniedPermission ? (
        <ActionButton
          label="Open app settings"
          variant="secondary"
          loading={isWorking}
          onPress={() => void openSettings()}
        />
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
    borderWidth: 1,
    borderColor: Colors.light.backgroundSelected,
  },
  permissionRows: {
    gap: Spacing.one,
    paddingVertical: Spacing.one,
  },
  permissionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
