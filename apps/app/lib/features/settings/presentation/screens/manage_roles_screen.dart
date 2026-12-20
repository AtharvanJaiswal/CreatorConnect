import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../auth/domain/entities/user_role.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../../profile/presentation/dialogs/add_role_dialog.dart';
import '../../../profile/presentation/widgets/studio_components.dart';
import '../dialogs/remove_role_dialog.dart';

/// N06: Multi-Role Management (SCR-052) Screen
class ManageRolesScreen extends ConsumerStatefulWidget {
  const ManageRolesScreen({super.key});

  @override
  ConsumerState<ManageRolesScreen> createState() => _ManageRolesScreenState();
}

class _ManageRolesScreenState extends ConsumerState<ManageRolesScreen> {
  bool _isLoading = false;
  UserRole _activeRole = UserRole.creator;
  List<UserRole> _roles = const [UserRole.creator];

  @override
  void initState() {
    super.initState();
    final authRoles = ProfileRepositoryImpl.instance.authoritativeRoles;
    if (authRoles.isNotEmpty) {
      _roles = authRoles;
      _activeRole = authRoles.first;
    }
    _loadRoles();
  }

  Future<void> _loadRoles() async {
    try {
      final repo = ProfileRepositoryImpl.instance;
      final active = await repo.resolveActiveRole();
      final authRoles = repo.authoritativeRoles;
      if (!mounted) return;
      setState(() {
        _activeRole = active;
        _roles = authRoles.isNotEmpty ? authRoles : [active];
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _isLoading = false);
    }
  }

  String _routeForRole(UserRole role) {
    switch (role) {
      case UserRole.creator:
        return '/profile/creator-details';
      case UserRole.professional:
        return '/profile/professional-details';
      case UserRole.podcaster:
        return '/profile/podcast-details';
      case UserRole.brand:
        return '/profile/company-details';
    }
  }

  Future<void> _switchToRole(UserRole role) async {
    await AuthLocalDataSource().saveSelectedRole(role.apiValue);
    if (!mounted) return;
    setState(() => _activeRole = role);
    ref.read(homeDashboardProvider.notifier).loadDashboard(role.apiValue);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Switched to ${role.title} view')),
    );
  }

  Future<void> _onAddRole() async {
    if (_activeRole == UserRole.brand || _roles.contains(UserRole.brand)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Brand accounts cannot add personal creative roles under the same login.',
          ),
        ),
      );
      return;
    }
    final nextRole = UserRole.values.firstWhere(
      (r) => r != UserRole.brand && !_roles.contains(r),
      orElse: () => UserRole.professional,
    );
    final confirmed = await AddRoleDialog.show(context, role: nextRole);
    if (confirmed == true && mounted) {
      await Navigator.pushNamed(context, '/profile/add-role');
      _loadRoles();
    }
  }

  @override
  Widget build(BuildContext context) {
    final canAddMore = _activeRole != UserRole.brand &&
        !_roles.contains(UserRole.brand) &&
        _roles.length < 3;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: StudioColors.bgPrimary,
        body: SafeArea(
          child: Column(
            children: [
              const StudioAppBar(
                titleLeading: 'Manage',
                titleItalic: 'Roles',
              ),
              Expanded(
                child: _isLoading
                    ? const Center(
                        child: CircularProgressIndicator(
                          color: StudioColors.ink,
                        ),
                      )
                    : RefreshIndicator(
                        color: StudioColors.ink,
                        backgroundColor: StudioColors.primary,
                        onRefresh: _loadRoles,
                        child: ListView(
                          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
                          children: [
                            const Text(
                              'CreatorConnect supports multiple creative profiles under one login. Switch your active workspace or edit role-specific details.',
                              style: TextStyle(
                                fontSize: 13.5,
                                color: StudioColors.textSecondary,
                                height: 1.45,
                              ),
                            ),
                            const SizedBox(height: 18),
                            for (int i = 0; i < _roles.length; i++) ...[
                              _buildRoleCard(_roles[i], isPrimary: i == 0),
                              const SizedBox(height: 12),
                            ],
                            if (canAddMore) ...[
                              const SizedBox(height: 8),
                              StudioPrimaryButton(
                                label: 'Add Another Role',
                                onPressed: _onAddRole,
                              ),
                            ],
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

  Widget _buildRoleCard(UserRole role, {required bool isPrimary}) {
    final isActive = role == _activeRole;
    return StudioCard(
      padding: const EdgeInsets.all(16),
      highlighted: isActive,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (isActive)
                StudioPillBadge.yellow('Active Workspace')
              else
                StudioPillBadge.gray(
                  isPrimary ? 'Primary Role' : 'Secondary Role',
                ),
              const Spacer(),
              if (!isPrimary)
                TextButton(
                  onPressed: () async {
                    final confirmed = await RemoveRoleDialog.show(
                      context,
                      roleTitle: role.title,
                      primaryRoleTitle: _roles.first.title,
                    );
                    if (confirmed == true && mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Role removal requires support assistance and is not yet available self-serve.',
                          ),
                        ),
                      );
                    }
                  },
                  style: TextButton.styleFrom(
                    foregroundColor: StudioColors.error,
                    padding: EdgeInsets.zero,
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: const Text(
                    'Remove',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: StudioColors.error,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            role.title,
            style: const TextStyle(
              fontFamily: 'Archivo',
              fontSize: 18,
              fontWeight: FontWeight.w800,
              color: StudioColors.ink,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            role.description,
            style: const TextStyle(
              fontSize: 13,
              color: StudioColors.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 10,
            runSpacing: 8,
            children: [
              if (!isActive)
                ElevatedButton(
                  onPressed: () => _switchToRole(role),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: StudioColors.primary,
                    foregroundColor: StudioColors.ink,
                    elevation: 0,
                    shape: const StadiumBorder(),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 10,
                    ),
                  ),
                  child: const Text(
                    'Switch to this Role',
                    style: TextStyle(
                      fontFamily: 'Archivo',
                      fontWeight: FontWeight.w800,
                      fontSize: 13,
                    ),
                  ),
                ),
              OutlinedButton(
                onPressed: () =>
                    Navigator.pushNamed(context, _routeForRole(role)),
                style: OutlinedButton.styleFrom(
                  foregroundColor: StudioColors.ink,
                  side: const BorderSide(color: StudioColors.border),
                  shape: const StadiumBorder(),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 10,
                  ),
                ),
                child: const Text(
                  'Edit Profile',
                  style: TextStyle(
                    fontFamily: 'Archivo',
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
