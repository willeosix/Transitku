import * as Notifications from 'expo-notifications';
import { reminderDelaySec } from '../logic/reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type ReminderResult = { scheduled: true; delaySec: number } | { scheduled: false };

/**
 * Asks for notification permission at the moment of need (the user tapped the reminder button)
 * and schedules one local notification before the estimated arrival.
 */
export async function scheduleArrivalReminder(
  etaMinutes: number,
  content: { title: string; body: string }
): Promise<ReminderResult> {
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return { scheduled: false };
    const delaySec = reminderDelaySec(etaMinutes);
    await Notifications.scheduleNotificationAsync({
      content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaySec },
    });
    return { scheduled: true, delaySec };
  } catch {
    return { scheduled: false };
  }
}
