import 'package:flutter/material.dart';

import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/back_app_bar.dart';
import 'prospect_board.dart';

class AgentProspectsScreen extends StatelessWidget {
  const AgentProspectsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Leads & Invites')),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          Text(
            'Add a name and mobile number. The company sends them messages on a fixed schedule. Messages stop on their own when the person joins or posts their property with the same number. If they used another number, press Mark Joined / Stop Shoot.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: AppSpacing.md),
          const ProspectBoard(),
        ],
      ),
    );
  }
}
