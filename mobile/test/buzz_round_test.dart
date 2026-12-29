import 'package:bayaestate_app/services/agent_work_service.dart';
import 'package:flutter_test/flutter_test.dart';

// A partner who skips a request must not get it again as the buzzer widens, only when it is rung afresh.
void main() {
  test('round stays the same while the buzzer widens and changes when it starts again', () {
    OwnerBuzz owner(int count, String start) => OwnerBuzz({'id': 'x', 'purpose': 'SELL', 'buzzCount': count, 'searchStartedAt': start});
    BuyerBuzz buyer(int count, String start) => BuyerBuzz({'id': 'x', 'buzzCount': count, 'cycleStartedAt': start});

    expect(owner(2, 't1').round, owner(1, 't1').round);
    expect(owner(2, 't2').round, isNot(owner(1, 't1').round));
    expect(buyer(2, 't1').round, buyer(1, 't1').round);
    expect(buyer(2, 't2').round, isNot(buyer(1, 't1').round));
  });
}
