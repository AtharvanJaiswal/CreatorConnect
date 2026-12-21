import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:video_player/video_player.dart';
import '../../../../core/theme/app_colors.dart';

class ChatVideoPlayerView extends StatefulWidget {
  final String videoUrl;
  final VoidCallback? onRequestRefreshUrl;
  final VoidCallback? onTapSurface;

  const ChatVideoPlayerView({
    super.key,
    required this.videoUrl,
    this.onRequestRefreshUrl,
    this.onTapSurface,
  });

  @override
  State<ChatVideoPlayerView> createState() => _ChatVideoPlayerViewState();
}

class _ChatVideoPlayerViewState extends State<ChatVideoPlayerView> {
  VideoPlayerController? _controller;
  bool _isInitializing = true;
  bool _isFullscreen = false;
  bool _isMuted = false;
  bool _isDraggingSeek = false;
  double _dragPositionMs = 0;
  String? _errorMessage;
  bool _didAutoRefreshOnError = false;

  @override
  void initState() {
    super.initState();
    _initController(widget.videoUrl);
  }

  @override
  void didUpdateWidget(covariant ChatVideoPlayerView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.videoUrl != widget.videoUrl) {
      _didAutoRefreshOnError = false;
      _initController(widget.videoUrl);
    }
  }

  Future<void> _initController(String url) async {
    final prev = _controller;
    _controller = null;
    if (prev != null) {
      prev.removeListener(_onControllerUpdate);
      await prev.dispose();
    }

    if (!mounted) return;
    if (url.trim().isEmpty || !url.trim().startsWith('http')) {
      setState(() {
        _isInitializing = false;
        _errorMessage = 'No authorized playback link available for this video.';
      });
      return;
    }

    setState(() {
      _isInitializing = true;
      _errorMessage = null;
    });

    final ctrl = VideoPlayerController.networkUrl(Uri.parse(url));
    _controller = ctrl;
    ctrl.addListener(_onControllerUpdate);

    try {
      await ctrl.initialize();
      await ctrl.setVolume(_isMuted ? 0.0 : 1.0);
      await ctrl.play();
      if (!mounted) {
        await ctrl.dispose();
        return;
      }
      setState(() {
        _isInitializing = false;
        _errorMessage = null;
      });
    } on MissingPluginException {
      if (!mounted) return;
      setState(() {
        _isInitializing = false;
        _errorMessage = 'Video playback is unavailable on this device. You can still download or open the file externally.';
      });
    } catch (e) {
      if (!mounted) return;
      if (!_didAutoRefreshOnError && widget.onRequestRefreshUrl != null) {
        _didAutoRefreshOnError = true;
        widget.onRequestRefreshUrl!();
        return;
      }
      setState(() {
        _isInitializing = false;
        _errorMessage =
            'Unable to play this video format right now. Tap Retry or save it locally.';
      });
    }
  }

  void _onControllerUpdate() {
    if (!mounted || _controller == null) return;
    final val = _controller!.value;
    if (val.hasError && _errorMessage == null) {
      if (!_didAutoRefreshOnError && widget.onRequestRefreshUrl != null) {
        _didAutoRefreshOnError = true;
        widget.onRequestRefreshUrl!();
        return;
      }
      setState(() {
        _isInitializing = false;
        _errorMessage =
            val.errorDescription ?? 'Playback stopped unexpectedly.';
      });
      return;
    }
    setState(() {});
  }

  @override
  void dispose() {
    final ctrl = _controller;
    _controller = null;
    ctrl?.removeListener(_onControllerUpdate);
    ctrl?.dispose();
    if (_isFullscreen) {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    }
    super.dispose();
  }

  Future<void> _toggleFullscreen() async {
    final next = !_isFullscreen;
    setState(() => _isFullscreen = next);
    try {
      await SystemChrome.setEnabledSystemUIMode(
        next ? SystemUiMode.immersiveSticky : SystemUiMode.edgeToEdge,
      );
    } catch (_) {}
    widget.onTapSurface?.call();
  }

  String _formatDuration(Duration d) {
    final hours = d.inHours;
    final mins = d.inMinutes.remainder(60);
    final secs = d.inSeconds.remainder(60);
    if (hours > 0) {
      return '$hours:${mins.toString().padLeft(2, '0')}:${secs.toString().padLeft(2, '0')}';
    }
    return '$mins:${secs.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    if (_isInitializing) {
      return const Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircularProgressIndicator(color: AppColors.primary),
            SizedBox(height: 14),
            Text(
              'Loading video...',
              style: TextStyle(color: Colors.white70, fontSize: 13),
            ),
          ],
        ),
      );
    }

    if (_errorMessage != null ||
        _controller == null ||
        !_controller!.value.isInitialized) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.videocam_off_rounded,
                size: 46,
                color: Colors.white54,
              ),
              const SizedBox(height: 12),
              Text(
                _errorMessage ?? 'Video could not be loaded.',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: () {
                  if (widget.onRequestRefreshUrl != null) {
                    widget.onRequestRefreshUrl!();
                  } else {
                    _initController(widget.videoUrl);
                  }
                },
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('Retry Playback'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
      );
    }

    final val = _controller!.value;
    final totalMs = val.duration.inMilliseconds.toDouble().clamp(1.0, double.infinity);
    final currentMs = _isDraggingSeek
        ? _dragPositionMs.clamp(0.0, totalMs)
        : val.position.inMilliseconds.toDouble().clamp(0.0, totalMs);

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: widget.onTapSurface,
      child: Stack(
        alignment: Alignment.center,
        children: [
          Center(
            child: AspectRatio(
              aspectRatio: val.aspectRatio > 0 ? val.aspectRatio : 16 / 9,
              child: VideoPlayer(_controller!),
            ),
          ),
          if (val.isBuffering)
            const Center(
              child: CircularProgressIndicator(color: AppColors.primary),
            ),
          if (!val.isPlaying && !val.isBuffering)
            GestureDetector(
              onTap: () => _controller!.play(),
              child: Container(
                width: 68,
                height: 68,
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.65),
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white54, width: 1.5),
                ),
                child: const Icon(
                  Icons.play_arrow_rounded,
                  color: Colors.white,
                  size: 40,
                ),
              ),
            ),
          Positioned(
            left: 12,
            right: 12,
            bottom: 16,
            child: SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.72),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    SliderTheme(
                      data: SliderTheme.of(context).copyWith(
                        trackHeight: 3,
                        thumbShape: const RoundSliderThumbShape(
                          enabledThumbRadius: 6,
                        ),
                      ),
                      child: Slider(
                        value: currentMs,
                        min: 0,
                        max: totalMs,
                        activeColor: AppColors.primary,
                        inactiveColor: Colors.white24,
                        onChangeStart: (_) {
                          setState(() {
                            _isDraggingSeek = true;
                            _dragPositionMs = currentMs;
                          });
                        },
                        onChanged: (v) => setState(() => _dragPositionMs = v),
                        onChangeEnd: (v) async {
                          setState(() => _isDraggingSeek = false);
                          await _controller?.seekTo(
                            Duration(milliseconds: v.round()),
                          );
                        },
                      ),
                    ),
                    Row(
                      children: [
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: () {
                            if (val.isPlaying) {
                              _controller!.pause();
                            } else {
                              if (val.position >= val.duration) {
                                _controller!.seekTo(Duration.zero);
                              }
                              _controller!.play();
                            }
                          },
                          icon: Icon(
                            val.isPlaying
                                ? Icons.pause_rounded
                                : Icons.play_arrow_rounded,
                            color: Colors.white,
                          ),
                        ),
                        Text(
                          '${_formatDuration(val.position)} / ${_formatDuration(val.duration)}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const Spacer(),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: () async {
                            final muted = !_isMuted;
                            setState(() => _isMuted = muted);
                            await _controller?.setVolume(muted ? 0.0 : 1.0);
                          },
                          icon: Icon(
                            _isMuted
                                ? Icons.volume_off_rounded
                                : Icons.volume_up_rounded,
                            color: Colors.white,
                            size: 20,
                          ),
                        ),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: _toggleFullscreen,
                          icon: Icon(
                            _isFullscreen
                                ? Icons.fullscreen_exit_rounded
                                : Icons.fullscreen_rounded,
                            color: Colors.white,
                            size: 22,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
