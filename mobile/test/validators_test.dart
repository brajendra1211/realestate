import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/utils/validators.dart';

void main() {
  test('emails the server accepts are accepted here', () {
    for (final ok in ['a@b.com', 'ravi@firm.co.in', 'ravi+home@mail.com', ' ravi@mail.com ']) {
      expect(Validators.phoneOrEmail(ok), isNull, reason: ok);
    }
    for (final bad in ['ravi@mail', '@mail.com', 'ra vi@mail.com', 'a@b@c.com']) {
      expect(Validators.phoneOrEmail(bad), 'Enter a valid email', reason: bad);
    }
  });
}
