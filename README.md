# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Set up Supabase Authentication

   Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env`
   to your Supabase project URL and publishable (or legacy anon) key. These
   values are public client credentials; never put a service-role key in the app.

   Enable Email authentication in the Supabase project. If email confirmation is
   enabled, sign-up requires confirming the link sent to the supplied email
   before signing in.

3. Start the app

   ```bash
   npx expo start --clear
   ```

Authentication state is shared through `AuthProvider` and synchronized with
Supabase using `onAuthStateChange`. The activity feed remains public; opening
an activity detail requires a signed-in session and redirects signed-out users
to **Akun Activin**. That screen also remains available to signed-in users for
account and sign-out actions.

New accounts receive the `user` role. The sign-in screen offers **User** and
**Admin** choices, but checks the account's stored role; choosing Admin does not
grant administrator access. To promote an account, first create it through
Activin, then run this in the Supabase SQL Editor using the account's email:

```sql
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users where email = 'YOUR_ADMIN_EMAIL'
);
```

The role and activity-moderation migrations must be applied before sign-in and
moderation work. Admins can review pending submissions in **Akun Activin →
Buka Panel Admin**.

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

Authentication session tokens use Expo SecureStore on iOS and Android and persist
across app restarts. Web builds use browser `localStorage`; it is not equivalent
to native secure storage. Restart Expo after changing `.env` values.

To test authentication, open **Akun Activin**, create an account, confirm the
email if required, sign in, close and reopen the app, then open the account page
to verify the session is restored. Use **Keluar** to sign out.

## Push notifications for new activities

After a successful sign-in, the app requests notification permission and
registers an Expo Push Token for that Supabase user on supported mobile devices.
Declining permission does not block sign-in. New activity submissions remain
pending until an admin approves them. The `notify-new-activity` Edge Function
notifies registered admin devices about submissions, broadcasts approved
activities to registered user devices, and sends rejection/deletion updates to
the activity creator.

Deploy the database migration and Edge Function to the same Supabase project
configured in `.env`:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
npx supabase functions deploy notify-new-activity
```

In the app, sign in and allow notifications when prompted. The token is
registered automatically; the **Lab Perangkat → Daftarkan perangkat** screen
remains available for manual checks. Create an activity as a user, then sign in
as an admin and open **Akun Activin → Buka Panel Admin** to approve, reject, or
delete it. Approved activities are shown in the public feed and trigger a push
notification to registered user devices.

Use a physical device. Expo Go does not support remote push notifications on
Android; use an Android development build there. iOS push delivery also depends
on valid push credentials being configured for the app's Expo project. The
number reported by the app means Expo accepted the push tickets, not that every
device has displayed the notification.

On an activity detail page, **Pengingat** schedules a local notification one
hour before its start time; tapping it again cancels that reminder. The
**Kalender** action saves the event to a writable device calendar after calendar
permission is granted. `expo-calendar` is not available in Expo Go for this
project's SDK version, so calendar integration requires a development build.
Local reminder notifications can still be tested in Expo Go.

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
