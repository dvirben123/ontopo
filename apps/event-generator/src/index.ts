const API_URL = process.env.API_URL || 'http://notification-service:3000';
const INTERVAL_MS = parseInt(process.env.INTERVAL_MS || '3000', 10);

const USER_POOL = ['user1', 'user2', 'user3', 'user4', 'user5'];

const USER_NOTIFICATIONS = [
  { title: 'New Order Received', message: 'Your order #{{id}} has been placed successfully.' },
  { title: 'Reservation Confirmed', message: 'Your table reservation for {{date}} is confirmed.' },
  { title: 'Payment Processed', message: 'Payment of ${{amount}} has been processed.' },
  { title: 'Profile Updated', message: 'Your profile information has been updated.' },
  { title: 'New Message', message: 'You have a new message from support.' },
];

const SYSTEM_ALERTS = [
  { title: 'Scheduled Maintenance', message: 'System maintenance scheduled for tonight at 2 AM.' },
  { title: 'New Feature Available', message: 'Check out our new dashboard features!' },
  { title: 'Security Update', message: 'A security patch has been applied. Please review your settings.' },
  { title: 'Service Restored', message: 'All services are now running normally after brief downtime.' },
  { title: 'Holiday Hours', message: 'Our support team will be unavailable on public holidays.' },
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function getToken(userId: string): Promise<string> {
  const response = await fetch(`${API_URL}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });

  if (!response.ok) {
    throw new Error(`Failed to get token: ${response.statusText}`);
  }

  const data = await response.json() as { access_token: string };
  return data.access_token;
}

async function sendEvent(token: string, event: Record<string, any>): Promise<void> {
  const response = await fetch(`${API_URL}/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(event),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to send event: ${response.status} ${text}`);
  }
}

async function waitForService(): Promise<void> {
  console.log('Waiting for notification-service to be ready...');
  while (true) {
    try {
      const response = await fetch(`${API_URL}/health`);
      if (response.ok) {
        console.log('notification-service is ready!');
        return;
      }
    } catch {
      // not ready yet
    }
    await new Promise((res) => setTimeout(res, 2000));
  }
}

async function main() {
  await waitForService();

  // Get a token for a random user (used for posting events)
  let token: string;
  const tokenUserId = pick(USER_POOL);

  try {
    token = await getToken(tokenUserId);
    console.log(`Got JWT token for ${tokenUserId}`);
  } catch (error) {
    console.error('Failed to get initial token:', error.message);
    process.exit(1);
  }

  console.log(`Event generator started. Sending events every ${INTERVAL_MS}ms`);

  let eventCount = 0;

  setInterval(async () => {
    try {
      // Refresh token every 100 events
      if (eventCount % 100 === 0 && eventCount > 0) {
        token = await getToken(tokenUserId);
      }

      const isUserNotification = Math.random() > 0.35;

      if (isUserNotification) {
        const targetUser = pick(USER_POOL);
        const template = pick(USER_NOTIFICATIONS);
        const title = template.title;
        const message = template.message
          .replace('{{id}}', String(randomInt(1000, 9999)))
          .replace('{{date}}', new Date(Date.now() + 86400000).toLocaleDateString())
          .replace('{{amount}}', String(randomInt(10, 500)));

        await sendEvent(token, {
          type: 'user_notification',
          userId: targetUser,
          title,
          message,
          payload: { source: 'event-generator', eventCount },
        });

        console.log(`[user_notification] → ${targetUser}: "${title}"`);
      } else {
        const template = pick(SYSTEM_ALERTS);

        await sendEvent(token, {
          type: 'system_alert',
          title: template.title,
          message: template.message,
          payload: { source: 'event-generator', broadcast: true, eventCount },
        });

        console.log(`[system_alert] → broadcast: "${template.title}"`);
      }

      eventCount++;
    } catch (error) {
      console.error('Error sending event:', error.message);
      // Try to refresh token on auth errors
      if (error.message.includes('401') || error.message.includes('Unauthorized')) {
        try {
          token = await getToken(tokenUserId);
          console.log('Token refreshed');
        } catch (refreshError) {
          console.error('Failed to refresh token:', refreshError.message);
        }
      }
    }
  }, INTERVAL_MS);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
