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
            'Add a name and mobile number. It goes to our team, who will contact them and write the status here. If the person joined or posted their property with another number, press Mark joined.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: AppSpacing.md),
          const ProspectBoard(),
        ],
      ),
    );
  }
}
