/// What the app needs before its first request or alert (Firebase, notifications, the saved login). `main()` starts
/// it and the logo page waits for it, so the logo is on the screen while this runs.
Future<void> appStartup = Future<void>.value();
