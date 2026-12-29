import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../escrow/presentation/screens/escrow_quote_screen.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../../profile/domain/entities/profile_entities.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_components.dart';
import '../../widgets/module_l_theme.dart';

/// B09 (Brand): Brand B2B Legal Company Details, GSTIN validation, and Team Seats entitlement status.
class BrandBillingProfileScreen extends ConsumerStatefulWidget {
  const BrandBillingProfileScreen({super.key});

  @override
  ConsumerState<BrandBillingProfileScreen> createState() =>
      _BrandBillingProfileScreenState();
}

class _BrandBillingProfileScreenState
    extends ConsumerState<BrandBillingProfileScreen> {
  final _companyCtrl = TextEditingController();
  final _gstinCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _descCtrl = TextEditingController();

  CompanyDetailsData _loaded = const CompanyDetailsData();
  bool _loading = true;
  bool _saving = false;
  String? _error;

  static final RegExp _gstinRegex = RegExp(
    r'^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$',
  );

  @override
  void initState() {
    super.initState();
    _loadCompany();
  }

  Future<void> _loadCompany() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ProfileRepositoryImpl.instance.getCompanyDetails();
      if (!mounted) return;
      _loaded = data;
      _companyCtrl.text = data.companyName;
      _gstinCtrl.text = (data.gstNumber ?? '').toUpperCase();
      _cityCtrl.text = data.city;
      _descCtrl.text = data.description;
      setState(() => _loading = false);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
      });
    }
  }

  Future<void> _saveBillingProfile() async {
    if (_saving) return;
    final company = _companyCtrl.text.trim();
    final gst = _gstinCtrl.text.trim().toUpperCase();

    if (company.length < 2) {
      setState(() => _error = 'Enter your registered legal company name.');
      return;
    }
    if (gst.isNotEmpty && !_gstinRegex.hasMatch(gst)) {
      setState(
        () => _error = 'Enter a valid 15-character GSTIN (e.g. 29ABCDE1234F1Z5).',
      );
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      final updated = _loaded.copyWith(
        companyName: company,
        gstNumber: gst.isEmpty ? null : gst,
        city: _cityCtrl.text.trim(),
        description: _descCtrl.text.trim(),
      );
      await ProfileRepositoryImpl.instance.updateCompanyDetails(updated);
      _loaded = updated;
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Brand legal & GST billing details saved.'),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  void dispose() {
    _companyCtrl.dispose();
    _gstinCtrl.dispose();
    _cityCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(membershipRoleProvider);
    if (role == MembershipRole.creator) {
      return Scaffold(
        backgroundColor: ModuleLColors.canvas,
        appBar: AppBar(
          backgroundColor: ModuleLColors.canvas,
          title: const Text('Brand Billing Profile'),
        ),
        body: const ModuleLEmptyState(
          icon: Icons.lock_outline_rounded,
          title: 'Brand Workspace Only',
          subtitle: 'B2B GSTIN and team billing profiles are for Brand accounts.',
        ),
      );
    }

    final entAsync = ref.watch(entitlementsProvider);
    final teamSeatsEnt = entAsync.valueOrNull?.features['brand.team_seats_limit'];

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text(
          'Brand Billing & Team',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: _loading
          ? const ModuleLSkeletonList(count: 3)
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                ModuleLCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'B2B Tax & Legal Details',
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _companyCtrl,
                        decoration: InputDecoration(
                          labelText: 'Legal Company Name',
                          isDense: true,
                          filled: true,
                          fillColor: ModuleLColors.canvas,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _gstinCtrl,
                        textCapitalization: TextCapitalization.characters,
                        decoration: InputDecoration(
                          labelText: 'GSTIN (15-character tax ID)',
                          hintText: 'e.g. 29ABCDE1234F1Z5',
                          isDense: true,
                          filled: true,
                          fillColor: ModuleLColors.canvas,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _cityCtrl,
                        decoration: InputDecoration(
                          labelText: 'Billing City',
                          isDense: true,
                          filled: true,
                          fillColor: ModuleLColors.canvas,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _descCtrl,
                        maxLines: 2,
                        decoration: InputDecoration(
                          labelText: 'Company / Billing Address Note',
                          isDense: true,
                          filled: true,
                          fillColor: ModuleLColors.canvas,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 10),
                        Text(
                          _error!,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: ModuleLColors.error,
                          ),
                        ),
                      ],
                      const SizedBox(height: 14),
                      ModuleLPrimaryButton(
                        label: 'Save Billing Profile',
                        isLoading: _saving,
                        onPressed: _saving ? null : _saveBillingProfile,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                ModuleLCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Team Seats & Workspace Cap',
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (teamSeatsEnt != null)
                        QuotaProgressBar(feature: teamSeatsEnt)
                      else
                        const Text(
                          'Team seat allowance syncs from your active Brand membership tier.',
                          style: TextStyle(
                            fontSize: 12.2,
                            color: ModuleLColors.textSecondary,
                          ),
                        ),
                      const Text(
                        'Multi-user team member invitations require backend team-invite APIs before additional seats can be provisioned.',
                        style: TextStyle(
                          fontSize: 11.5,
                          color: ModuleLColors.textMuted,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                ModuleLCard(
                  color: const Color(0xFFFFFCF3),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const EscrowQuoteScreen(),
                    ),
                  ),
                  child: const Row(
                    children: [
                      Icon(
                        Icons.calculate_outlined,
                        color: ModuleLColors.ink,
                        size: 20,
                      ),
                      SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Project Escrow Fee & GST Quote (B08)',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            Text(
                              'Check live commission %, GST, and plan discount before funding',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: ModuleLColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Icon(Icons.chevron_right_rounded),
                    ],
                  ),
                ),
              ],
            ),
    );
  }
}
