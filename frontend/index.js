const { AppRegistry } = require('react-native');
const smsHeadlessTask = require('./src/features/sms-detection/sms-headless-task');

AppRegistry.registerHeadlessTask(smsHeadlessTask.SMS_HEADLESS_TASK_NAME, () => (
  smsHeadlessTask.processIncomingSmsTask
));

require('expo-router/entry');
