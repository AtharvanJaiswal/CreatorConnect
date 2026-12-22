import 'package:flutter/foundation.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:speech_to_text/speech_recognition_error.dart';
import 'package:speech_to_text/speech_recognition_result.dart';
import 'package:speech_to_text/speech_to_text.dart';

enum VoicePermissionStatus {
  granted,
  denied,
  permanentlyDenied,
}

abstract class VoiceInputService {
  Future<VoicePermissionStatus> checkPermission();
  Future<VoicePermissionStatus> requestPermission();
  Future<bool> initialize({
    void Function(String status)? onStatus,
    void Function(String error)? onError,
  });
  Future<void> startListening({
    required void Function(String transcript, bool isFinal) onResult,
    String localeId = 'en_IN',
  });
  Future<void> stopListening();
  Future<void> cancelListening();
  Future<bool> openSystemSettings();
}

class DeviceVoiceInputService implements VoiceInputService {
  final SpeechToText _speech;
  bool _initialized = false;
  void Function(String status)? _onStatus;
  void Function(String error)? _onError;

  DeviceVoiceInputService({SpeechToText? speech})
      : _speech = speech ?? SpeechToText();

  @override
  Future<VoicePermissionStatus> checkPermission() async {
    final status = await Permission.microphone.status;
    return _mapStatus(status);
  }

  @override
  Future<VoicePermissionStatus> requestPermission() async {
    final status = await Permission.microphone.request();
    return _mapStatus(status);
  }

  VoicePermissionStatus _mapStatus(PermissionStatus status) {
    if (status.isGranted || status.isLimited) {
      return VoicePermissionStatus.granted;
    }
    if (status.isPermanentlyDenied || status.isRestricted) {
      return VoicePermissionStatus.permanentlyDenied;
    }
    return VoicePermissionStatus.denied;
  }

  @override
  Future<bool> initialize({
    void Function(String status)? onStatus,
    void Function(String error)? onError,
  }) async {
    _onStatus = onStatus;
    _onError = onError;
    if (_initialized) return true;
    try {
      _initialized = await _speech.initialize(
        onStatus: (s) => _onStatus?.call(s),
        onError: (SpeechRecognitionError e) => _onError?.call(e.errorMsg),
      );
      return _initialized;
    } catch (e) {
      debugPrint('VoiceInputService.initialize error: $e');
      _onError?.call(e.toString());
      return false;
    }
  }

  @override
  Future<void> startListening({
    required void Function(String transcript, bool isFinal) onResult,
    String localeId = 'en_IN',
  }) async {
    if (!_initialized) {
      final ok = await initialize();
      if (!ok) {
        throw StateError('Speech recognition is unavailable on this device.');
      }
    }
    await _speech.listen(
      localeId: localeId,
      listenOptions: SpeechListenOptions(
        partialResults: true,
        cancelOnError: false,
        listenMode: ListenMode.dictation,
      ),
      onResult: (SpeechRecognitionResult res) {
        onResult(res.recognizedWords, res.finalResult);
      },
    );
  }

  @override
  Future<void> stopListening() async {
    try {
      await _speech.stop();
    } catch (_) {}
  }

  @override
  Future<void> cancelListening() async {
    try {
      await _speech.cancel();
    } catch (_) {}
  }

  @override
  Future<bool> openSystemSettings() {
    return openAppSettings();
  }
}
