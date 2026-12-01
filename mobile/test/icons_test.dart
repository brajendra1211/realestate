import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// The installed Android release (1.0.1+2) shipped a tree-shaken icon font that only contains the icons used
/// when it was built. A patch cannot change that font, so an icon added later renders as a wrong glyph
/// (for example a Japanese character). Until the next full release (built with --no-tree-shake-icons),
/// the UI may only use icons from this list.
void main() {
  test('every Icons.* used in lib/ exists in the released icon font', () {
    final allowed = File('test/released_icons.txt').readAsLinesSync().map((l) => l.trim()).where((l) => l.isNotEmpty).toSet();
    final used = <String, String>{};
    for (final f in Directory('lib').listSync(recursive: true).whereType<File>().where((f) => f.path.endsWith('.dart'))) {
      for (final m in RegExp(r'\bIcons\.([a-zA-Z0-9_]+)').allMatches(f.readAsStringSync())) {
        used.putIfAbsent(m.group(1)!, () => f.path);
      }
    }
    final missing = used.entries.where((e) => !allowed.contains(e.key)).map((e) => '${e.key} (${e.value})').toList()..sort();
    expect(missing, isEmpty, reason: 'These icons are not in the released font and would show as wrong glyphs:\n${missing.join('\n')}');
  });
}
