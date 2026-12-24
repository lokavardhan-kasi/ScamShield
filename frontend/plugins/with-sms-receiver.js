const fs = require('node:fs');
const path = require('node:path');
const {
  createRunOncePlugin,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');

const PLUGIN_NAME = 'with-sms-receiver';
const RECEIVER_NAME = 'com.scamshield.sms.SmsReceivedReceiver';
const SERVICE_NAME = 'com.scamshield.sms.SmsHeadlessJsTaskService';

function addComponent(components, name, component) {
  if (!components.some((existing) => existing.$?.['android:name'] === name)) {
    components.push(component);
  }
}

function withSmsReceiver(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (!application) {
      throw new Error('Android manifest is missing its application element.');
    }

    const receivers = application.receiver ?? [];
    addComponent(receivers, RECEIVER_NAME, {
      $: {
        'android:name': RECEIVER_NAME,
        'android:enabled': 'true',
        'android:exported': 'true',
        'android:permission': 'android.permission.BROADCAST_SMS',
      },
      'intent-filter': [
        {
          action: [
            {
              $: {
                'android:name': 'android.provider.Telephony.SMS_RECEIVED',
              },
            },
          ],
        },
      ],
    });
    application.receiver = receivers;

    const services = application.service ?? [];
    addComponent(services, SERVICE_NAME, {
      $: {
        'android:name': SERVICE_NAME,
        'android:enabled': 'true',
        'android:exported': 'false',
      },
    });
    application.service = services;

    return modConfig;
  });

  config = withMainApplication(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    const packageImport = 'import com.scamshield.sms.SmsQueuePackage';

    if (!contents.includes(packageImport)) {
      const packageDeclaration = /^(package [^\r\n]+)(\r?\n)/m;
      if (!packageDeclaration.test(contents)) {
        throw new Error('Could not locate the Android application package declaration.');
      }
      contents = contents.replace(packageDeclaration, `$1$2${packageImport}$2`);
    }

    if (!contents.includes('add(SmsQueuePackage())')) {
      const packageList = /(PackageList\(this\)\.packages\.apply\s*\{)/;
      if (!packageList.test(contents)) {
        throw new Error('Could not locate the Android React Native package list.');
      }
      contents = contents.replace(packageList, '$1\n          add(SmsQueuePackage())');
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const sourceDirectory = path.join(
        modConfig.modRequest.projectRoot,
        'plugins',
        'sms-native',
      );
      const destinationDirectory = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'scamshield',
        'sms',
      );

      fs.mkdirSync(destinationDirectory, { recursive: true });
      for (const fileName of [
        'SmsReceivedReceiver.kt',
        'SmsHeadlessJsTaskService.kt',
        'SmsPendingQueueStore.kt',
        'SmsQueueModule.kt',
        'SmsQueuePackage.kt',
        'SmsPermissionStore.kt',
        'SmsNotificationCenter.kt',
      ]) {
        fs.copyFileSync(
          path.join(sourceDirectory, fileName),
          path.join(destinationDirectory, fileName),
        );
      }

      return modConfig;
    },
  ]);
}

module.exports = createRunOncePlugin(withSmsReceiver, PLUGIN_NAME, '1.0.0');
