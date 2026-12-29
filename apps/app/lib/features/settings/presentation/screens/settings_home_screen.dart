import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../auth/application/auth_bootstrap_service.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../../profile/presentation/widgets/studio_components.dart';
import '../controllers/settings_controllers.dart';
import '../dialogs/logout_confirmation_dialog.dart';
import '../widgets/settings_components.dart';

/// N01: Settings Home / Account Hub Screen
class SettingsHomeScreen extends ConsumerWidget {
  const SettingsHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dashState = ref.watch(homeDashboardProvider);
    final blockedAsync = ref.watch(blockedUsersProvider);

    User? user;
    try {
      user = Supabase.instance.client.auth.currentUser;
    } catch (_) {
      user = null;
    }
    final displayName =
        dashState.greeting.isNotEmpty && dashState.greeting.contains(',')
            ? dashState.greeting.split(',').last.replaceAll('👋', '').trim()
            : ((user?.userMetadata?['name'] as String?) ??
                (user?.email?.split('@').first ?? 'Account'));
    final email = user?.email ?? '';
    final avatarUrl = dashState.avatarUrl.trim().isNotEmpty
        ? dashState.avatarUrl.trim()
        : (user?.userMetadata?['avatar_url'] as String?);
    final roleName = dashState.role.isNotEmpty ? dashState.role : 'CREATOR';
    final serverRoles = ProfileRepositoryImpl.instance.authoritativeRoles;
    final secondaryRoles = serverRoles
        .where((r) => r.apiValue != roleName.toUpperCase())
        .toList();

    final blockedTrailing = (blockedAsync.isLoading || blockedAsync.error != null)
        ? null
        : '${blockedAsync.users.length}';

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: StudioColors.bgPrimary,
        body: SafeArea(
          child: Column(
            children: [
              StudioAppBar(
                titleLeading: 'Settings',
                showBack: Navigator.of(context).canPop(),
              ),
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // User Summary Card
                      StudioCard(
                        padding: const EdgeInsets.all(16),
                        child: Row(
                          children: [
                            CreatorAvatarImage(
                              imageUrl: avatarUrl,
                              name: displayName,
                              size: 56,
                              backgroundColor: StudioColors.primary,
                              foregroundColor: StudioColors.ink,
                              borderColor: StudioColors.border,
                              borderWidth: 1.5,
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    displayName,
                                    style: const TextStyle(
                                      fontFamily: 'Archivo',
                                      fontSize: 17,
                                      fontWeight: FontWeight.w800,
                                      color: StudioColors.ink,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  if (email.isNotEmpty) ...[
                                    const SizedBox(height: 2),
                                    Text(
                                      email,
                                      style: const TextStyle(
                                        fontSize: 13,
                                        color: StudioColors.textSecondary,
                                      ),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                  const SizedBox(height: 8),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      StudioPillBadge.yellow(roleName),
                                      for (final extraRole in secondaryRoles)
                                        StudioPillBadge.gray(extraRole.title),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 20),

                      // Group 1: Account
                      SettingsGroupCard(
                        title: 'ACCOUNT',
                        children: [
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.person_outline_rounded,
                            ),
                            title: 'Personal Details',
                            subtitle: 'Email, phone number, password',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/settings/account-details',
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 18),

                      // Group 1.5: Membership, Billing & Payouts (Module L)
                      SettingsGroupCard(
                        title: roleName.toUpperCase() == 'BRAND'
                            ? 'MEMBERSHIP, BILLING & ESCROW'
                            : 'MEMBERSHIP & EARNINGS',
                        children: [
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.workspace_premium_outlined,
                            ),
                            title: 'Membership Plans',
                            subtitle: roleName.toUpperCase() == 'BRAND'
                                ? 'Brand plans, team seats & brief limits'
                                : 'Creator plans, pitch quotas & discounts',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/membership/plans',
                            ),
                          ),
                          const Divider(height: 1, color: StudioColors.divider),
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.verified_user_outlined,
                            ),
                            title: 'My Subscription & Quotas',
                            subtitle: 'Usage limits, renewals & 2 communities',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/membership/subscription',
                            ),
                          ),
                          const Divider(height: 1, color: StudioColors.divider),
                          if (roleName.toUpperCase() == 'BRAND') ...[
                            SettingsNavTile(
                              leading: const StudioIconWell(
                                icon: Icons.apartment_outlined,
                              ),
                              title: 'Brand Billing & GSTIN',
                              subtitle: 'Tax profile, team seats & quotes',
                              onTap: () => Navigator.pushNamed(
                                context,
                                '/membership/billing-profile',
                              ),
                            ),
                            const Divider(
                              height: 1,
                              color: StudioColors.divider,
                            ),
                            SettingsNavTile(
                              leading: const StudioIconWell(
                                icon: Icons.calculate_outlined,
                              ),
                              title: 'Escrow Fee Quote',
                              subtitle: 'Live commission % & GST calculator',
                              onTap: () => Navigator.pushNamed(
                                context,
                                '/escrow/quote',
                              ),
                            ),
                          ] else ...[
                            SettingsNavTile(
                              leading: const StudioIconWell(
                                icon: Icons.account_balance_wallet_outlined,
                              ),
                              title: 'Earnings & Wallet',
                              subtitle: 'Withdrawable funds & escrow holds',
                              onTap: () => Navigator.pushNamed(
                                context,
                                '/membership/wallet',
                              ),
                            ),
                            const Divider(
                              height: 1,
                              color: StudioColors.divider,
                            ),
                            SettingsNavTile(
                              leading: const StudioIconWell(
                                icon: Icons.account_balance_outlined,
                              ),
                              title: 'Bank & UPI Payout Accounts',
                              subtitle: 'KYC verified withdrawal destinations',
                              onTap: () => Navigator.pushNamed(
                                context,
                                '/membership/payout-accounts',
                              ),
                            ),
                            const Divider(
                              height: 1,
                              color: StudioColors.divider,
                            ),
                            SettingsNavTile(
                              leading: const StudioIconWell(
                                icon: Icons.trending_up_rounded,
                              ),
                              title: 'Boost My Profile',
                              subtitle: 'Discovery search boost status',
                              onTap: () => Navigator.pushNamed(
                                context,
                                '/membership/boost',
                              ),
                            ),
                          ],
                          const Divider(height: 1, color: StudioColors.divider),
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.receipt_long_outlined,
                            ),
                            title: 'Payment History & Invoices',
                            subtitle: 'Receipts & refund status tracker',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/membership/history',
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 18),

                      // Group 2: Preferences
                      SettingsGroupCard(
                        title: 'PREFERENCES',
                        children: [
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.notifications_none_rounded,
                            ),
                            title: 'Notifications',
                            subtitle: 'Push, Email, SMS alerts',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/settings/notifications',
                            ),
                          ),
                          const Divider(height: 1, color: StudioColors.divider),
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.block_rounded,
                            ),
                            title: 'Blocked Users',
                            subtitle: 'Manage blocked accounts',
                            trailingText: blockedTrailing,
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/settings/blocked-users',
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 18),

                      // Group 3: Support & Legal
                      SettingsGroupCard(
                        title: 'SUPPORT & LEGAL',
                        children: [
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.help_outline_rounded,
                            ),
                            title: 'Help Centre & FAQ',
                            onTap: () =>
                                Navigator.pushNamed(context, '/settings/help'),
                          ),
                          const Divider(height: 1, color: StudioColors.divider),
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.support_agent_rounded,
                            ),
                            title: 'Contact Support',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/settings/support',
                            ),
                          ),
                          const Divider(height: 1, color: StudioColors.divider),
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.confirmation_number_outlined,
                            ),
                            title: 'My Support Tickets',
                            subtitle: 'Track tickets & replies (SUP-ID)',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/settings/support/tickets',
                            ),
                          ),
                          const Divider(height: 1, color: StudioColors.divider),
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.description_outlined,
                            ),
                            title: 'Legal & Policies',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/settings/legal',
                            ),
                          ),
                          const Divider(height: 1, color: StudioColors.divider),
                          SettingsNavTile(
                            leading: const StudioIconWell(
                              icon: Icons.info_outline_rounded,
                            ),
                            title: 'About CreatorConnect',
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/settings/about',
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 24),

                      // Log Out Button
                      SizedBox(
                        width: double.infinity,
                        height: 50,
                        child: OutlinedButton.icon(
                          onPressed: () async {
                            final confirmed =
                                await LogoutConfirmationDialog.show(context);
                            if (confirmed == true && context.mounted) {
                              await AuthSessionCoordinator.signOutAndRedirect(
                                context,
                              );
                            }
                          },
                          icon: const Icon(
                            Icons.logout_rounded,
                            size: 18,
                            color: StudioColors.error,
                          ),
                          label: const Text(
                            'Log Out of CreatorConnect',
                            style: TextStyle(
                              fontFamily: 'Archivo',
                              fontWeight: FontWeight.w800,
                              fontSize: 14.5,
                              color: StudioColors.error,
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: StudioColors.error,
                            side: const BorderSide(
                              color: StudioColors.error,
                              width: 1.3,
                            ),
                            backgroundColor: StudioColors.errorBg,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(
                                AppRadii.button,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
