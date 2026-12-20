import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Scoped Module G design tokens matching the Module G HTML specification.
abstract final class ModuleGColors {
  static const Color bgPrimary = Color(0xFFFAF6EF);
  static const Color bgSecondary = Color(0xFFF2ECE1);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color primary = Color(0xFFFFD64A);
  static const Color primaryPress = Color(0xFFF0C52F);
  static const Color ink = Color(0xFF14110F);
  static const Color textSecondary = Color(0xFF6F675E);
  static const Color textMuted = Color(0xFF9E958A);
  static const Color border = Color(0xFFE7E0D5);
  static const Color divider = Color(0xFFEFE9DF);
  static const Color disabled = Color(0xFFD8D1C6);
  static const Color success = Color(0xFF2E9E6B);
  static const Color successBg = Color(0xFFE8F5EE);
  static const Color warning = Color(0xFFB97A12);
  static const Color warningBg = Color(0xFFFBF2DE);
  static const Color warningBorder = Color(0xFFEBD09B);
  static const Color error = Color(0xFFD8483C);
  static const Color errorBg = Color(0xFFFBEAE8);
  static const Color dangerBorder = Color(0xFFF2C4BF);
  static const Color tintWarm = Color(0xFFF8F3EA);
  static const Color tintYellow = Color(0xFFFFF8DF);
  static const Color highlightBorder = Color(0xFFE7C854);
  static const Color highlightTop = Color(0xFFFFFDF5);
  static const Color yellowChipBorder = Color(0xFFF2D874);
  static const Color yellowText = Color(0xFF7C5804);
  static const Color checkedRowBg = Color(0xFFFAFEFB);
  static const Color checkedRowBorder = Color(0xFFC7E8D6);
}

/// Scoped Module G typography using Archivo, Instrument Serif, and JetBrains Mono.
abstract final class ModuleGTypography {
  static TextStyle appTitle({Color color = ModuleGColors.ink}) {
    return GoogleFonts.archivo(
      fontSize: 22,
      fontWeight: FontWeight.w900,
      letterSpacing: -0.55,
      height: 1.12,
      color: color,
    );
  }

  static TextStyle editorialAccent({
    Color color = const Color(0xFF9C7108),
    double fontSize = 25,
  }) {
    return GoogleFonts.instrumentSerif(
      fontSize: fontSize,
      fontStyle: FontStyle.italic,
      fontWeight: FontWeight.w400,
      height: 1.08,
      color: color,
    );
  }

  static TextStyle sectionLabel({Color color = ModuleGColors.textMuted}) {
    return GoogleFonts.archivo(
      fontSize: 11.5,
      fontWeight: FontWeight.w800,
      letterSpacing: 1.0,
      color: color,
    );
  }

  static TextStyle cardTitle({Color color = ModuleGColors.ink}) {
    return GoogleFonts.archivo(
      fontSize: 16,
      fontWeight: FontWeight.w900,
      letterSpacing: -0.25,
      height: 1.25,
      color: color,
    );
  }

  static TextStyle body({Color color = ModuleGColors.textSecondary}) {
    return GoogleFonts.archivo(
      fontSize: 14.5,
      fontWeight: FontWeight.w500,
      height: 1.48,
      color: color,
    );
  }

  static TextStyle metadata({Color color = ModuleGColors.textMuted}) {
    return GoogleFonts.archivo(
      fontSize: 12.5,
      fontWeight: FontWeight.w600,
      height: 1.35,
      color: color,
    );
  }

  static TextStyle fieldLabel({Color color = ModuleGColors.ink}) {
    return GoogleFonts.archivo(
      fontSize: 13,
      fontWeight: FontWeight.w800,
      color: color,
    );
  }

  static TextStyle mono({
    Color color = ModuleGColors.textSecondary,
    double fontSize = 11.5,
    FontWeight fontWeight = FontWeight.w600,
  }) {
    return GoogleFonts.jetBrainsMono(
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
    );
  }
}

/// Authoritative minor-unit currency conversion and INR/ISO formatting helpers.
/// All backend monetary amounts (`budgetMin`, `budgetMax`, `proposedRate`,
/// `totalAmount`, `amount`) are stored as integer minor units (e.g. paise for INR:
/// ₹1,000 = 100000 paise).
abstract final class ModuleGMoney {
  static const int minorUnitsPerMajor = 100;

  static int rupeesToMinorUnits(int majorUnits) {
    return majorUnits * minorUnitsPerMajor;
  }

  static double minorUnitsToMajor(int minorUnits) {
    return minorUnits / minorUnitsPerMajor;
  }

  static int minorUnitsToWholeMajor(int minorUnits) {
    return minorUnits ~/ minorUnitsPerMajor;
  }

  static int minorUnitsToRupeesInt(int minorUnits) =>
      minorUnitsToWholeMajor(minorUnits);

  static String currencySymbol(String currencyCode) {
    switch (currencyCode.trim().toUpperCase()) {
      case 'INR':
      case '₹':
        return '₹';
      case 'USD':
      case r'$':
        return r'$';
      case 'EUR':
        return '€';
      case 'GBP':
        return '£';
      default:
        return '${currencyCode.trim().toUpperCase()} ';
    }
  }

  /// Formats integer minor units (e.g. 1250000 -> ₹12,500; 125050 -> ₹1,250.50).
  static String formatMinorUnits(
    int minorUnits, {
    String currency = 'INR',
  }) {
    final isNeg = minorUnits < 0;
    final absMinor = minorUnits.abs();
    final major = absMinor ~/ minorUnitsPerMajor;
    final remainder = absMinor % minorUnitsPerMajor;
    final majorFormatted = formatWholeIndianGrouping(major);
    final symbol = currencySymbol(currency);
    final sign = isNeg ? '-' : '';
    if (remainder == 0) {
      return '$sign$symbol$majorFormatted';
    }
    final minorStr = remainder.toString().padLeft(2, '0');
    return '$sign$symbol$majorFormatted.$minorStr';
  }

  /// Formats a budget range or fixed rate from minor units.
  static String formatBudget({
    required int minMinor,
    required int maxMinor,
    required String budgetType,
    String currency = 'INR',
  }) {
    final typeUpper = budgetType.trim().toUpperCase();
    final minStr = formatMinorUnits(minMinor, currency: currency);
    if (typeUpper == 'HOURLY') {
      if (minMinor == maxMinor || maxMinor <= 0) {
        return '$minStr / hr';
      }
      final maxStr = formatMinorUnits(maxMinor, currency: currency);
      return '$minStr – $maxStr / hr';
    }
    if (typeUpper == 'FIXED' || minMinor == maxMinor || maxMinor <= minMinor) {
      return minStr;
    }
    final maxStr = formatMinorUnits(maxMinor, currency: currency);
    return '$minStr – $maxStr';
  }

  static String formatWholeIndianGrouping(int wholeAmount) {
    final digits = wholeAmount.abs().toString();
    if (digits.length <= 3) return digits;
    final lastThree = digits.substring(digits.length - 3);
    final rest = digits.substring(0, digits.length - 3);
    final buffer = StringBuffer();
    for (var i = 0; i < rest.length; i++) {
      final remaining = rest.length - i;
      buffer.write(rest[i]);
      if (remaining > 1 && remaining.isOdd) {
        buffer.write(',');
      }
    }
    return '$buffer,$lastThree';
  }
}

/// Timezone-aware date & deadline formatting helpers.
abstract final class ModuleGDates {
  static const List<String> _months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  static String formatShortDate(DateTime dt) {
    final local = dt.toLocal();
    return '${local.day} ${_months[local.month - 1]} ${local.year}';
  }

  static String formatDateTime(DateTime dt) {
    final local = dt.toLocal();
    final hour12 = local.hour % 12 == 0 ? 12 : local.hour % 12;
    final minute = local.minute.toString().padLeft(2, '0');
    final amPm = local.hour >= 12 ? 'PM' : 'AM';
    return '${local.day} ${_months[local.month - 1]}, $hour12:$minute $amPm';
  }

  static ({String label, bool isUrgent, bool isExpired}) deadlineBadge(
    DateTime deadline, {
    DateTime? now,
  }) {
    final reference = (now ?? DateTime.now()).toUtc();
    final diff = deadline.toUtc().difference(reference);
    if (diff.isNegative || diff.inMinutes <= 0) {
      return (label: 'Expired', isUrgent: true, isExpired: true);
    }
    if (diff.inHours < 24) {
      final hrs = diff.inHours.clamp(1, 23);
      return (label: '${hrs}h left', isUrgent: true, isExpired: false);
    }
    final days = diff.inDays;
    if (days <= 3) {
      return (
        label: days == 1 ? '1 day left' : '$days days left',
        isUrgent: true,
        isExpired: false,
      );
    }
    if (days <= 14) {
      return (label: '$days days left', isUrgent: false, isExpired: false);
    }
    return (
      label: 'Due ${formatShortDate(deadline)}',
      isUrgent: false,
      isExpired: false,
    );
  }
}
