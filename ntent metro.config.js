warning: in the working copy of 'frontend/app.json', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'frontend/package.json', LF will be replaced by CRLF the next time Git touches it
[1mdiff --git a/frontend/app.json b/frontend/app.json[m
[1mindex ad11b8a..af93b2c 100644[m
[1m--- a/frontend/app.json[m
[1m+++ b/frontend/app.json[m
[36m@@ -44,6 +44,17 @@[m
     "experiments": {[m
       "typedRoutes": true,[m
       "reactCompiler": true[m
[31m-    }[m
[32m+[m[32m    },[m
[32m+[m[32m    "extra": {[m
[32m+[m[32m      "router": {[m
[32m+[m[32m        "asyncRoutes": {[m
[32m+[m[32m          "web": true[m
[32m+[m[32m        }[m
[32m+[m[32m      },[m
[32m+[m[32m      "eas": {[m
[32m+[m[32m        "projectId": "c193a465-4da8-4ca4-86a8-9b256790442d"[m
[32m+[m[32m      }[m
[32m+[m[32m    },[m
[32m+[m[32m    "owner": "lokavardhan"[m
   }[m
 }[m
[1mdiff --git a/frontend/index.js b/frontend/index.js[m
[1mindex a9f0e1c..1aba694 100644[m
[1m--- a/frontend/index.js[m
[1m+++ b/frontend/index.js[m
[36m@@ -1,8 +1,11 @@[m
[31m-const { AppRegistry } = require('react-native');[m
[31m-const smsHeadlessTask = require('./src/features/sms-detection/sms-headless-task');[m
[32m+[m[32mconst { AppRegistry, Platform } = require('react-native');[m
 [m
[31m-AppRegistry.registerHeadlessTask(smsHeadlessTask.SMS_HEADLESS_TASK_NAME, () => ([m
[31m-  smsHeadlessTask.processIncomingSmsTask[m
[31m-));[m
[32m+[m[32mif (Platform.OS !== 'web') {[m
[32m+[m[32m  const smsHeadlessTask = require('./src/features/sms-detection/sms-headless-task');[m
[32m+[m
[32m+[m[32m  AppRegistry.registerHeadlessTask(smsHeadlessTask.SMS_HEADLESS_TASK_NAME, () => ([m
[32m+[m[32m    smsHeadlessTask.processIncomingSmsTask[m
[32m+[m[32m  ));[m
[32m+[m[32m}[m
 [m
 require('expo-router/entry');[m
[1mdiff --git a/frontend/package.json b/frontend/package.json[m
[1mindex b503510..5a110b2 100644[m
[1m--- a/frontend/package.json[m
[1m+++ b/frontend/package.json[m
[36m@@ -3,17 +3,17 @@[m
   "version": "1.0.0",[m
   "main": "index.js",[m
   "dependencies": {[m
[31m-    "@expo/ui": "~58.2.0",[m
[31m-    "expo": "~58.1.4",[m
[32m+[m[32m    "@expo/ui": "~58.2.1",[m
[32m+[m[32m    "expo": "~58.1.5",[m
     "expo-clipboard": "~58.0.4",[m
     "expo-constants": "~58.0.16",[m
     "expo-device": "~58.0.5",[m
     "expo-font": "~58.0.12",[m
     "expo-glass-effect": "~58.0.6",[m
     "expo-image": "~58.0.19",[m
[31m-    "expo-linking": "~58.0.17",[m
[31m-    "expo-router": "~58.1.1",[m
[31m-    "expo-splash-screen": "~58.0.15",[m
[32m+[m[32m    "expo-linking": "~58.0.18",[m
[32m+[m[32m    "expo-router": "~58.1.2",[m
[32m+[m[32m    "expo-splash-screen": "~58.0.16",[m
     "expo-sqlite": "~58.0.20",[m
     "expo-status-bar": "~58.0.6",[m
     "expo-symbols": "~58.0.5",[m
