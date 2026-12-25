import * as Notifications from 'expo-notifications';
import type { RecurringRule, RecurringTemplateTx } from '@/core/models';
import { formatRupiah, parseIsoDateTime } from '@/core/utils/format';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const settings = await Notifications.getPermissionsAsync();
    if (settings.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function scheduleRecurringNotifications(rules: RecurringRule[]): Promise<void> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return;

    await Notifications.cancelAllScheduledNotificationsAsync();
    const now = new Date();

    for (const rule of rules) {
      if (rule.is_active !== 1) continue;
      let tpl: RecurringTemplateTx;
      try {
        tpl = JSON.parse(rule.template_tx) as RecurringTemplateTx;
      } catch {
        continue;
      }

      const targetDate = parseIsoDateTime(rule.next_run_date);
      const body = `${tpl.note || 'Transaksi rutin'} sebesar ${formatRupiah(tpl.amount)} jatuh tempo.`;

      if (targetDate <= now) {
        // Trigger a gentle immediate local alert if already due
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Tagihan Rutin Jatuh Tempo',
            body,
            data: { ruleId: rule.id },
          },
          trigger: null,
        });
      } else {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Pengingat Tagihan Rutin',
            body,
            data: { ruleId: rule.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: targetDate,
          },
        });
      }
    }
  } catch {
    // Notification scheduling may be limited in some emulator/Expo Go states
  }
}
