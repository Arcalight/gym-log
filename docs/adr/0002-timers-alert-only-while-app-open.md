# Timers alert only while the app is open

The Hold timer and the optional Rest timer show a countdown on screen and, when it ends, flash the screen, play a sound and try to vibrate. They do not alert if the phone is locked or the app is closed: a background alert would need a notification server, which conflicts with ADR 0001 (no server, all data on the phone). The countdown is computed from its end time, so it is still correct when the person returns. This also reverses the v1 "no rest timer" scope decision; the Rest timer is optional and off by default.

Rejected: push notifications through a small server (more to run and secure, and it needs a notification permission flow on iPhone). Revisit only if the proxy from ADR 0001 is ever built.

Consequences: iPhone Safari is believed not to support web-page vibration at all, and the ringer switch may mute sounds; both are unverified until tried on a real phone.
