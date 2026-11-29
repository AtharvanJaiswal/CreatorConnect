import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/portfolio_entities.dart';
import '../controllers/portfolio_controllers.dart';
import '../dialogs/dlg_f02_drive_guidance_sheet.dart';
import '../dialogs/dlg_f04_brand_selector_sheet.dart';

/// F03: Add Cloud Drive Link Screen (SCR-025) matching Module F UI specification.
class F03AddCloudLinkScreen extends ConsumerStatefulWidget {
  const F03AddCloudLinkScreen({super.key});

  @override
  ConsumerState<F03AddCloudLinkScreen> createState() => _F03AddCloudLinkScreenState();
}

class _F03AddCloudLinkScreenState extends ConsumerState<F03AddCloudLinkScreen> {
  final _formKey = GlobalKey<FormState>();
  final _urlController = TextEditingController();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _tagsController = TextEditingController();

  String _selectedProvider = 'Google Drive'; // 'Google Drive', 'Dropbox', 'OneDrive'
  ItemVisibility _visibility = ItemVisibility.public;
  bool _isSubmitting = false;
  String? _submissionError;

  @override
  void initState() {
    super.initState();
    _urlController.addListener(_onUrlChanged);
  }

  @override
  void dispose() {
    _urlController.removeListener(_onUrlChanged);
    _urlController.dispose();
    _titleController.dispose();
    _descriptionController.dispose();
    _tagsController.dispose();
    super.dispose();
  }

  void _onUrlChanged() {
    final text = _urlController.text.trim().toLowerCase();
    if (text.contains('drive.google.com') || text.contains('docs.google.com')) {
      if (_selectedProvider != 'Google Drive') {
        setState(() => _selectedProvider = 'Google Drive');
      }
    } else if (text.contains('dropbox.com')) {
      if (_selectedProvider != 'Dropbox') {
        setState(() => _selectedProvider = 'Dropbox');
      }
    } else if (text.contains('onedrive') || text.contains('1drv.ms') || text.contains('sharepoint.com')) {
      if (_selectedProvider != 'OneDrive') {
        setState(() => _selectedProvider = 'OneDrive');
      }
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    final url = _urlController.text.trim();
    final title = _titleController.text.trim();
    final desc = _descriptionController.text.trim();
    final rawTags = _tagsController.text.trim();

    List<String> tags = [];
    if (rawTags.isNotEmpty) {
      tags = rawTags
          .split(',')
          .map((t) => t.trim())
          .where((t) => t.isNotEmpty)
          .take(20)
          .toList();
    }

    setState(() {
      _isSubmitting = true;
      _submissionError = null;
    });

    try {
      final dto = CreatePortfolioItemDto(
        title: title,
        description: desc.isNotEmpty ? desc : null,
        externalUrl: url,
        visibility: _visibility,
        tags: tags.isNotEmpty ? tags : null,
      );

      await ref.read(ownerPortfolioProvider.notifier).createItem(dto);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Cloud project added to portfolio!'),
            backgroundColor: AppColors.success,
          ),
        );
        Navigator.of(context).pop();
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
          _submissionError = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDrive = _selectedProvider == 'Google Drive';

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.backgroundPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded, color: AppColors.textPrimary),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: const Text(
          'Link Cloud Folder',
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w900,
            color: AppColors.textPrimary,
          ),
        ),
        centerTitle: true,
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Cloud Provider Selector
                      const Text(
                        'Cloud Provider',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          _buildProviderChip('Google Drive'),
                          const SizedBox(width: 8),
                          _buildProviderChip('Dropbox'),
                          const SizedBox(width: 8),
                          _buildProviderChip('OneDrive'),
                        ],
                      ),
                      const SizedBox(height: 16),

                      // Public Folder / File URL
                      Row(
                        children: [
                          const Text(
                            'Public Folder / File URL',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          const SizedBox(width: 4),
                          const Text('*', style: TextStyle(color: AppColors.error)),
                          const Spacer(),
                          if (isDrive)
                            InkWell(
                              onTap: () {
                                showModalBottomSheet(
                                  context: context,
                                  backgroundColor: Colors.transparent,
                                  isScrollControlled: true,
                                  builder: (_) => DlgF02DriveGuidanceSheet(
                                    url: _urlController.text.trim(),
                                    onSaveAnyway: () => Navigator.pop(context),
                                    onChangeUrl: () => Navigator.pop(context),
                                  ),
                                );
                              },
                              child: const Text(
                                'Sharing Guide →',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: Color(0xFF1A73E8),
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _urlController,
                        keyboardType: TextInputType.url,
                        style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                        decoration: InputDecoration(
                          hintText: 'https://drive.google.com/drive/folders/…',
                          hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          prefixIcon: const Icon(Icons.link_rounded, size: 20, color: AppColors.textSecondary),
                          filled: true,
                          fillColor: Colors.white,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.textPrimary, width: 2),
                          ),
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Please enter a cloud folder or file URL';
                          }
                          final v = value.trim().toLowerCase();
                          if (!v.startsWith('https://')) {
                            return 'URL must start with secure https://';
                          }
                          if (value.trim().length > 512) {
                            return 'URL is too long (max 512 characters)';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 6),

                      // Verification Notice (Truthful UI)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFFF8E1),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: const Color(0xFFFFE082)),
                        ),
                        child: const Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(Icons.info_outline_rounded, size: 16, color: AppColors.warning),
                            SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'Verification unavailable — confirm sharing is set to "Anyone with the link"',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: Color(0xFF8A6200),
                                  height: 1.3,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Project Title
                      Row(
                        children: const [
                          Text(
                            'Project Title',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          SizedBox(width: 4),
                          Text('*', style: TextStyle(color: AppColors.error)),
                        ],
                      ),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _titleController,
                        maxLength: 160,
                        style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                        decoration: InputDecoration(
                          hintText: 'e.g. Full Campaign Master Archive',
                          hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          counterText: '',
                          filled: true,
                          fillColor: Colors.white,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.textPrimary, width: 2),
                          ),
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Please enter a project title';
                          }
                          if (value.trim().length > 160) {
                            return 'Title cannot exceed 160 characters';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 16),

                      // Description
                      const Text(
                        'Description (optional)',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _descriptionController,
                        maxLines: 3,
                        maxLength: 5000,
                        style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                        decoration: InputDecoration(
                          hintText: 'Raw footage, colour profiles, and final master renders…',
                          hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          counterText: '',
                          filled: true,
                          fillColor: Colors.white,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.textPrimary, width: 2),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Visibility Selector
                      const Text(
                        'Visibility',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          _buildVisibilityChip(ItemVisibility.public, 'Public'),
                          const SizedBox(width: 8),
                          _buildVisibilityChip(ItemVisibility.unlisted, 'Unlisted'),
                          const SizedBox(width: 8),
                          _buildVisibilityChip(ItemVisibility.private, 'Private'),
                        ],
                      ),
                      const SizedBox(height: 16),

                      // Tags Field
                      const Text(
                        'Tags (comma-separated, up to 20)',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _tagsController,
                        style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                        decoration: InputDecoration(
                          hintText: 'commercials, ott, 4k, post-production',
                          hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          filled: true,
                          fillColor: Colors.white,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.textPrimary, width: 2),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Brand Attribution Row
                      InkWell(
                        onTap: () => DlgF04BrandSelectorSheet.show(context),
                        borderRadius: BorderRadius.circular(14),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFF9E6),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: const Color(0xFFFFE486), width: 1.5),
                          ),
                          child: const Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Verified Brand Partnership',
                                    style: TextStyle(
                                      fontSize: 10,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                  SizedBox(height: 2),
                                  Text(
                                    'Tag a Client / Sponsor (Notice)',
                                    style: TextStyle(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                ],
                              ),
                              Icon(Icons.info_outline_rounded, color: AppColors.warning, size: 20),
                            ],
                          ),
                        ),
                      ),

                      if (_submissionError != null) ...[
                        const SizedBox(height: 14),
                        Text(
                          _submissionError!,
                          style: const TextStyle(fontSize: 12, color: AppColors.error, fontWeight: FontWeight.w600),
                        ),
                      ],

                      const SizedBox(height: 24),
                    ],
                  ),
                ),
              ),
            ),

            // Bottom CTA
            Container(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: AppColors.border, width: 1)),
              ),
              child: SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton(
                  onPressed: _isSubmitting ? null : _submit,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: AppColors.textPrimary,
                    elevation: 0,
                    side: const BorderSide(color: AppColors.textPrimary, width: 2),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: _isSubmitting
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.textPrimary),
                        )
                      : const Text(
                          'Save Cloud Project',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900),
                        ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildProviderChip(String name) {
    final isSelected = _selectedProvider == name;
    return InkWell(
      onTap: () => setState(() => _selectedProvider = name),
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.textPrimary : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: isSelected ? AppColors.textPrimary : AppColors.border,
            width: 1.2,
          ),
        ),
        child: Text(
          name,
          style: TextStyle(
            fontSize: 11,
            fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
            color: isSelected ? Colors.white : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }

  Widget _buildVisibilityChip(ItemVisibility vis, String label) {
    final isSelected = _visibility == vis;
    return InkWell(
      onTap: () => setState(() => _visibility = vis),
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.textPrimary : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: isSelected ? AppColors.textPrimary : AppColors.border,
            width: 1.2,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
            color: isSelected ? Colors.white : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }
}
