import type { SmsAssessmentRecord } from './assessment';

export type RuntimePermissionState =
  | 'notRequested'
  | 'granted'
  | 'denied'
  | 'permanentlyDenied';

export type SmsRuntimePermissionStatus = {
  sms: RuntimePermissionState;
  notifications: RuntimePermissionState;
};

export type SmsNotificationOutcome = 'posted' | 'duplicate' | 'permissionDenied';

type NativePermissionSnapshot = {
  sms: string;
  notifications: string;
};

interface NativeSmsModule {
  getPermissionStatus(): Promise<NativePermissionSnapshot>;
  markPermissionRequest(sms: boolean, notifications: boolean): Promise<void>;
  recordPermissionRequestResults(
    smsRequested: boolean,
    smsResult: string,
    notificationsRequested: boolean,
    notificationsResult: string,
  ): Promise<void>;
  openAppSettings(): Promise<void>;
  notifyAssessment(
    assessmentId: string,
    sender: string,
    riskLevel: string,
    deepLink: string,
  ): Promise<SmsNotificationOutcome>;
}

function isRuntimePermissionState(value: string): value is RuntimePermissionState {
  return (
    value === 'notRequested' ||
    value === 'granted' ||
    value === 'denied' ||
    value === 'permanentlyDenied'
  );
}

export function mapRuntimePermissionStatus(
  snapshot: NativePermissionSnapshot,
): SmsRuntimePermissionStatus {
  if (
    !isRuntimePermissionState(snapshot.sms) ||
    !isRuntimePermissionState(snapshot.notifications)
  ) {
    throw new TypeError('Android returned an invalid SMS permission status.');
  }
  return { sms: snapshot.sms, notifications: snapshot.notifications };
}

export function createAssessmentNotificationLink(
  scheme: string,
  assessmentId: string,
): string {
  if (!/^[A-Za-z][A-Za-z\d+.-]*$/.test(scheme) || !assessmentId.trim()) {
    throw new TypeError('A valid app scheme and assessment ID are required.');
  }
  return `${scheme}://result?assessmentId=${encodeURIComponent(assessmentId)}`;
}

async function getNativeSmsModule(): Promise<NativeSmsModule> {
  const { NativeModules } = await import('react-native');
  const module: NativeSmsModule | undefined = NativeModules.SmsQueue;
  if (!module) {
    throw new Error('The native SMS module is unavailable.');
  }
  return module;
}

export async function getSmsRuntimePermissionStatus(): Promise<SmsRuntimePermissionStatus> {
  const module = await getNativeSmsModule();
  return mapRuntimePermissionStatus(await module.getPermissionStatus());
}

export async function requestSmsRuntimePermissions(): Promise<SmsRuntimePermissionStatus> {
  const { PermissionsAndroid, Platform } = await import('react-native');
  const module = await getNativeSmsModule();
  const currentStatus = mapRuntimePermissionStatus(await module.getPermissionStatus());
  const requestSms =
    currentStatus.sms !== 'granted' && currentStatus.sms !== 'permanentlyDenied';
  const requestNotifications =
    Number(Platform.Version) >= 33 &&
    currentStatus.notifications !== 'granted' &&
    currentStatus.notifications !== 'permanentlyDenied';
  type AndroidPermission =
    (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS];
  const permissions: AndroidPermission[] = [];

  if (requestSms) {
    permissions.push(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
  }
  if (requestNotifications) {
    permissions.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }
  if (permissions.length === 0) {
    return currentStatus;
  }

  await module.markPermissionRequest(requestSms, requestNotifications);
  const results = await PermissionsAndroid.requestMultiple(permissions);
  await module.recordPermissionRequestResults(
    requestSms,
    requestSms ? results[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] : '',
    requestNotifications,
    requestNotifications
      ? results[PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS]
      : '',
  );
  return getSmsRuntimePermissionStatus();
}

export async function openSmsAppSettings(): Promise<void> {
  const module = await getNativeSmsModule();
  await module.openAppSettings();
}

export interface SmsAssessmentNotifier {
  notifyAssessment(record: SmsAssessmentRecord): Promise<SmsNotificationOutcome>;
}

export const smsAssessmentNotifier: SmsAssessmentNotifier = {
  async notifyAssessment(record) {
    if (record.analysis.kind !== 'rule-based') {
      throw new TypeError('SMS notifications require a rule-based risk level.');
    }

    const constants = await import('expo-constants');
    const configuredScheme = constants.default.expoConfig?.scheme;
    const scheme = Array.isArray(configuredScheme)
      ? configuredScheme[0]
      : configuredScheme;
    if (!scheme) {
      throw new Error('The app has no configured deep-link scheme.');
    }

    const module = await getNativeSmsModule();
    return module.notifyAssessment(
      record.assessmentId,
      record.sender,
      record.analysis.analysis.riskLevel,
      createAssessmentNotificationLink(scheme, record.assessmentId),
    );
  },
};
