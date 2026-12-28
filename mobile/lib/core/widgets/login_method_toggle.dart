import 'package:flutter/material.dart';

import 'slide_toggle.dart';

/// "OTP" / "ID & password" switch shown on every login screen.
class LoginMethodToggle extends StatelessWidget {
  const LoginMethodToggle({super.key, required this.usePassword, required this.onChanged});

  final bool usePassword;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => SlideToggle(
        labels: const ['OTP', 'ID & password'],
        icons: const [Icons.chat_outlined, Icons.lock_outline],
        index: usePassword ? 1 : 0,
        onChanged: (i) => onChanged(i == 1),
      );
}
