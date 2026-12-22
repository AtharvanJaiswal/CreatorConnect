import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../data/services/voice_input_service.dart';
import '../controllers/matchmaking_controller.dart';

enum _VoiceUiStage {
  checkingPermission,
  permissionRationale,
  listening,
  processing,
  transcriptReady,
  permissionDenied,
  noSpeech,
}

class Ai02VoiceInputSheet extends ConsumerStatefulWidget {
  const Ai02VoiceInputSheet({super.key});

  static Future<String?> show(BuildContext context) {
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const Ai02VoiceInputSheet(),
    );
  }

  @override
  ConsumerState<Ai02VoiceInputSheet> createState() =>
      _Ai02VoiceInputSheetState();
}

class _Ai02VoiceInputSheetState extends ConsumerState<Ai02VoiceInputSheet>
    with SingleTickerProviderStateMixin {
  _VoiceUiStage _stage = _VoiceUiStage.checkingPermission;
  final TextEditingController _transcriptCtrl = TextEditingController();
  Timer? _elapsedTimer;
  int _elapsedSeconds = 0;
  String? _statusMessage;
  bool _permanentlyDenied = false;
  late final AnimationController _pulseCtrl;
  late final VoiceInputService _voiceService;

  @override
  void initState() {
    super.initState();
    _voiceService = ref.read(voiceInputServiceProvider);
    _pulseCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    );
    _checkInitialPermission();
  }

  @override
  void dispose() {
    _elapsedTimer?.cancel();
    _pulseCtrl.dispose();
    _transcriptCtrl.dispose();
    _voiceService.cancelListening();
    super.dispose();
  }

  Future<void> _checkInitialPermission() async {
    final service = ref.read(voiceInputServiceProvider);
    final status = await service.checkPermission();
    if (!mounted) return;
    if (status == VoicePermissionStatus.granted) {
      await _startListening();
    } else if (status == VoicePermissionStatus.permanentlyDenied) {
      setState(() {
        _permanentlyDenied = true;
        _stage = _VoiceUiStage.permissionDenied;
      });
    } else {
      setState(() {
        _stage = _VoiceUiStage.permissionRationale;
      });
    }
  }

  Future<void> _requestPermissionAndListen() async {
    final service = ref.read(voiceInputServiceProvider);
    final status = await service.requestPermission();
    if (!mounted) return;
    if (status == VoicePermissionStatus.granted) {
      await _startListening();
    } else {
      setState(() {
        _permanentlyDenied = status == VoicePermissionStatus.permanentlyDenied;
        _stage = _VoiceUiStage.permissionDenied;
      });
    }
  }

  Future<void> _startListening() async {
    final service = ref.read(voiceInputServiceProvider);
    _elapsedTimer?.cancel();
    if (mounted && !MediaQuery.disableAnimationsOf(context)) {
      _pulseCtrl.repeat(reverse: true);
    }
    setState(() {
      _stage = _VoiceUiStage.listening;
      _elapsedSeconds = 0;
      _statusMessage = null;
      _transcriptCtrl.clear();
    });

    final ok = await service.initialize(
      onStatus: (status) {
        if (!mounted) return;
        if (status == 'done' || status == 'notListening') {
          if (_stage == _VoiceUiStage.listening) {
            _finishListening();
          }
        }
      },
      onError: (err) {
        if (!mounted) return;
        setState(() {
          _statusMessage = err;
          if (_transcriptCtrl.text.trim().isEmpty) {
            _stage = _VoiceUiStage.noSpeech;
          } else {
            _stage = _VoiceUiStage.transcriptReady;
          }
        });
      },
    );

    if (!mounted) return;
    if (!ok) {
      _pulseCtrl.stop();
      setState(() {
        _stage = _VoiceUiStage.noSpeech;
        _statusMessage = 'Speech recognition is unavailable on this device.';
      });
      return;
    }

    _elapsedTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() => _elapsedSeconds++);
    });

    try {
      await service.startListening(
        onResult: (transcript, isFinal) {
          if (!mounted) return;
          setState(() {
            _transcriptCtrl.text = transcript;
          });
          if (isFinal && transcript.trim().isNotEmpty) {
            _finishListening();
          }
        },
      );
    } catch (e) {
      if (!mounted) return;
      _elapsedTimer?.cancel();
      _pulseCtrl.stop();
      setState(() {
        _stage = _VoiceUiStage.noSpeech;
        _statusMessage = 'Could not start speech recognition.';
      });
    }
  }

  Future<void> _stopPressed() async {
    final service = ref.read(voiceInputServiceProvider);
    _elapsedTimer?.cancel();
    _pulseCtrl.stop();
    setState(() => _stage = _VoiceUiStage.processing);
    await service.stopListening();
    if (!mounted) return;
    _finishListening();
  }

  void _finishListening() {
    _elapsedTimer?.cancel();
    _pulseCtrl.stop();
    if (!mounted) return;
    if (_transcriptCtrl.text.trim().isEmpty) {
      setState(() => _stage = _VoiceUiStage.noSpeech);
    } else {
      setState(() => _stage = _VoiceUiStage.transcriptReady);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    final mm = (_elapsedSeconds ~/ 60).toString().padLeft(2, '0');
    final ss = (_elapsedSeconds % 60).toString().padLeft(2, '0');

    return SafeArea(
      top: false,
      child: Padding(
        padding: EdgeInsets.only(bottom: bottomInset),
        child: Container(
          decoration: const BoxDecoration(
            color: AppColors.backgroundPrimary,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 42,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Speak your requirements',
                          style: AppTypography.headingMedium().copyWith(
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          'Describe the creators you are looking for.',
                          style: AppTypography.caption().copyWith(
                            color: AppColors.textSecondary,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () {
                      ref.read(voiceInputServiceProvider).cancelListening();
                      Navigator.pop(context);
                    },
                    icon: const Icon(Icons.close_rounded),
                    tooltip: 'Cancel voice input',
                  ),
                ],
              ),
              const SizedBox(height: 16),

              if (_stage == _VoiceUiStage.checkingPermission ||
                  _stage == _VoiceUiStage.processing) ...[
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 26),
                  child: Column(
                    children: [
                      CircularProgressIndicator(color: AppColors.textPrimary),
                      SizedBox(height: 12),
                      Text(
                        'Preparing speech recognition...',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
              ] else if (_stage == _VoiceUiStage.permissionRationale) ...[
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      Container(
                        width: 52,
                        height: 52,
                        decoration: BoxDecoration(
                          color: AppColors.tintSun,
                          shape: BoxShape.circle,
                          border: Border.all(color: AppColors.primaryDark),
                        ),
                        child: const Icon(
                          Icons.mic_none_rounded,
                          color: AppColors.textPrimary,
                          size: 26,
                        ),
                      ),
                      const SizedBox(height: 10),
                      const Text(
                        'Allow microphone access?',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Microphone access is needed for voice search. Speech is converted to editable text; raw audio is not saved.',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: AppColors.textSecondary,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              onPressed: () => Navigator.pop(context),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size(0, 44),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text('Type instead'),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            flex: 2,
                            child: ElevatedButton(
                              onPressed: _requestPermissionAndListen,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 0,
                                minimumSize: const Size(0, 44),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text(
                                'Allow & Speak',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ] else if (_stage == _VoiceUiStage.listening) ...[
                Center(
                  child: AnimatedBuilder(
                    animation: _pulseCtrl,
                    builder: (context, _) {
                      final scale = reducedMotion
                          ? 1.0
                          : 1.0 + (_pulseCtrl.value * 0.14);
                      return Transform.scale(
                        scale: scale,
                        child: Container(
                          width: 78,
                          height: 78,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: AppColors.primary,
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primary.withValues(alpha: 0.45),
                                blurRadius: 22,
                                spreadRadius: 4,
                              ),
                            ],
                          ),
                          child: const Icon(
                            Icons.mic_rounded,
                            size: 32,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Listening...',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '$mm:$ss',
                  textAlign: TextAlign.center,
                  style: AppTypography.monoLabel(
                    fontSize: 13,
                    color: AppColors.textSecondary,
                  ),
                ),
                if (_transcriptCtrl.text.trim().isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Text(
                      _transcriptCtrl.text,
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () {
                          ref.read(voiceInputServiceProvider).cancelListening();
                          Navigator.pop(context);
                        },
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 44),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text('Cancel'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      flex: 2,
                      child: ElevatedButton(
                        onPressed: _stopPressed,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(0, 44),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Stop',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                  ],
                ),
              ] else if (_stage == _VoiceUiStage.transcriptReady) ...[
                const Text(
                  'Transcript ready — edit before applying',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: AppColors.success,
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _transcriptCtrl,
                  maxLines: 4,
                  minLines: 2,
                  decoration: InputDecoration(
                    filled: true,
                    fillColor: AppColors.surface,
                    hintText: 'Edit recognized speech...',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(16),
                      borderSide: const BorderSide(color: AppColors.border),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    OutlinedButton(
                      onPressed: _startListening,
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(0, 44),
                        shape: const StadiumBorder(),
                      ),
                      child: const Text('Retry'),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ElevatedButton(
                        onPressed: () {
                          final text = _transcriptCtrl.text.trim();
                          Navigator.pop(context, text);
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(0, 44),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Use transcript',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                  ],
                ),
              ] else if (_stage == _VoiceUiStage.noSpeech) ...[
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      const Icon(
                        Icons.hearing_disabled_rounded,
                        size: 32,
                        color: AppColors.textSecondary,
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Did not catch clear speech',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 15,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        _statusMessage ??
                            'Try speaking clearly near your microphone or type your requirement.',
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppColors.textSecondary,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              onPressed: () => Navigator.pop(context),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size(0, 44),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text('Type instead'),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: ElevatedButton(
                              onPressed: _startListening,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 0,
                                minimumSize: const Size(0, 44),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text(
                                'Try again',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ] else ...[
                // Permission Denied
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      const Icon(
                        Icons.mic_off_rounded,
                        size: 34,
                        color: AppColors.error,
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Microphone access is off',
                        style: TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 5),
                      const Text(
                        'You can type your requirement or enable microphone access in Settings.',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: AppColors.textSecondary,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: ElevatedButton(
                              onPressed: () => Navigator.pop(context),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 0,
                                minimumSize: const Size(0, 44),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text(
                                'Type instead',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ),
                          if (_permanentlyDenied) ...[
                            const SizedBox(width: 8),
                            Expanded(
                              child: OutlinedButton(
                                onPressed: () {
                                  ref
                                      .read(voiceInputServiceProvider)
                                      .openSystemSettings();
                                },
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(0, 44),
                                  shape: const StadiumBorder(),
                                ),
                                child: const Text('Open Settings'),
                              ),
                            ),
                          ] else ...[
                            const SizedBox(width: 8),
                            Expanded(
                              child: OutlinedButton(
                                onPressed: _requestPermissionAndListen,
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(0, 44),
                                  shape: const StadiumBorder(),
                                ),
                                child: const Text('Allow'),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
