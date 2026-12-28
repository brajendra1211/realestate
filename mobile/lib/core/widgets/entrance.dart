import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter_animate/flutter_animate.dart';

/// Fades and lifts its child into place the first time it is shown. Everything that appears in the same
/// frame comes in one after the other from the top, so a whole screen arrives as one short wave.
class Entrance extends StatefulWidget {
  const Entrance({super.key, required this.child});

  final Widget child;

  @override
  State<Entrance> createState() => _EntranceState();
}

class _EntranceState extends State<Entrance> {
  static Duration _frame = Duration.zero;
  static int _inFrame = 0;

  late final Duration _delay;

  @override
  void initState() {
    super.initState();
    final now = SchedulerBinding.instance.currentSystemFrameTimeStamp;
    if (now != _frame) {
      _frame = now;
      _inFrame = 0;
    }
    _delay = (45 * (_inFrame++).clamp(0, 9)).ms;
  }

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return widget.child;
    return widget.child
        .animate()
        .fadeIn(delay: _delay, duration: 320.ms, curve: Curves.easeOut)
        .moveY(delay: _delay, duration: 420.ms, begin: 18, end: 0, curve: Curves.easeOutCubic);
  }
}
