import 'package:flutter/material.dart';

/// The outline of a house front, a gable over straight walls, with every corner rounded.
class HouseBorder extends ShapeBorder {
  const HouseBorder({required this.gable, required this.radius});

  /// How far the top of the walls lies below the ridge.
  final double gable;
  final double radius;

  @override
  EdgeInsetsGeometry get dimensions => EdgeInsets.zero;

  @override
  Path getOuterPath(Rect rect, {TextDirection? textDirection}) {
    final corners = [
      Offset(rect.left, rect.top + gable),
      rect.topCenter,
      Offset(rect.right, rect.top + gable),
      rect.bottomRight,
      rect.bottomLeft,
    ];
    final path = Path();
    for (var i = 0; i < corners.length; i++) {
      final at = corners[i];
      Offset toward(Offset other) => at + (other - at) / (other - at).distance * radius;
      final from = toward(corners[(i - 1) % corners.length]), to = toward(corners[(i + 1) % corners.length]);
      i == 0 ? path.moveTo(from.dx, from.dy) : path.lineTo(from.dx, from.dy);
      path.quadraticBezierTo(at.dx, at.dy, to.dx, to.dy);
    }
    return path..close();
  }

  @override
  Path getInnerPath(Rect rect, {TextDirection? textDirection}) => getOuterPath(rect);

  @override
  void paint(Canvas canvas, Rect rect, {TextDirection? textDirection}) {}

  @override
  ShapeBorder scale(double t) => HouseBorder(gable: gable * t, radius: radius * t);
}
