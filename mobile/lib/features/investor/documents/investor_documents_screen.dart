import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../models/investor_document.dart';
import '../../../services/investor_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';

class InvestorDocumentsScreen extends StatefulWidget {
  const InvestorDocumentsScreen({super.key});

  @override
  State<InvestorDocumentsScreen> createState() => _InvestorDocumentsScreenState();
}

class _InvestorDocumentsScreenState extends State<InvestorDocumentsScreen> {
  late final InvestorService _service;
  late Future<InvestorDocuments> _future;

  @override
  void initState() {
    super.initState();
    _service = InvestorService(ApiClient.instance.dio);
    _future = _service.getDocuments();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Document Vault')),
      body: FutureBuilder<InvestorDocuments>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const BrandLoader();
          }
          if (snapshot.hasError) {
            final message = snapshot.error is ApiException
                ? errorMessageFor(snapshot.error as ApiException)
                : 'Something went wrong.';
            return ErrorView(
              message: message,
              onRetry: () => setState(() { _future = _service.getDocuments(); }),
            );
          }

          final data = snapshot.data!;
          if (data.documents.isEmpty && data.agreements.isEmpty) {
            return const EmptyState(
              message: 'No documents on file yet.',
              icon: Icons.folder_outlined,
            );
          }

          return ListView(
            padding: const EdgeInsets.all(AppSpacing.screenH),
            children: [
              if (data.documents.isNotEmpty) ...[
                Text('Documents', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: AppSpacing.sm),
                ...data.documents.map((doc) => InfoCard(
                        icon: Icons.picture_as_pdf_outlined,
                        color: AppColors.errorDark,
                        title: doc.title,
                        facts: [(null, doc.type.replaceAll('_', ' '))],
                      )),
              ],
              if (data.agreements.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.lg),
                Text('Agreements', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: AppSpacing.sm),
                ...data.agreements.map((a) => InfoCard(
                        icon: Icons.description_outlined,
                        title: a.customerName,
                        facts: [
                          (Icons.event_outlined, Formatters.date(a.agreementDate)),
                          (Icons.home_outlined, a.flatUnitNumber),
                          if (a.paymentAmount != null) (Icons.payments_outlined, Formatters.price(a.paymentAmount!)),
                        ],
                      )),
              ],
            ],
          );
        },
      ),
    );
  }
}
