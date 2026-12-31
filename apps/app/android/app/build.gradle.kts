import java.io.FileInputStream
import java.util.Base64
import java.util.Properties
import java.util.concurrent.TimeUnit

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.creatorconnect.creatorconnect"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_11.toString()
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.creatorconnect.creatorconnect"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = maxOf(flutter.minSdkVersion, 21)
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        manifestPlaceholders["usesCleartextTraffic"] = "false"
        manifestPlaceholders["networkSecurityConfig"] = "@xml/network_security_config_strict"
    }

    buildTypes {
        debug {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            manifestPlaceholders["networkSecurityConfig"] = "@xml/network_security_config_staging"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val isSplitPerAbi =
                (project.findProperty("split-per-abi") as? String)
                    ?.equals("true", ignoreCase = true) == true
            if (!isSplitPerAbi && !splits.abi.isEnable) {
                ndk {
                    abiFilters += listOf("arm64-v8a", "armeabi-v7a")
                }
            }

            // Permit staging HTTP ALB only when explicitly built with --dart-define=ENV=staging
            val rawDefines = project.findProperty("dart-defines") as? String ?: ""
            val decodedDefines = rawDefines
                .split(",")
                .filter { it.isNotBlank() }
                .mapNotNull { encoded ->
                    try {
                        String(Base64.getDecoder().decode(encoded), Charsets.UTF_8)
                    } catch (_: Exception) {
                        null
                    }
                }
            val isStagingBuild = decodedDefines.any {
                it.equals("ENV=staging", ignoreCase = true) ||
                    it.equals("APP_ENV=staging", ignoreCase = true)
            }
            manifestPlaceholders["usesCleartextTraffic"] = if (isStagingBuild) "true" else "false"
            manifestPlaceholders["networkSecurityConfig"] =
                if (isStagingBuild) "@xml/network_security_config_staging"
                else "@xml/network_security_config_strict"
            // TODO: Add your own signing config for the release build.
            // Signing with the debug keys for now, so `flutter run --release` works.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}

flutter {
    source = "../.."
}

if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}

// Automatically maps backend ports (API 3000 & Realtime 3001) over USB whenever
// running a debug build from Android Studio or CLI, on any attached phone.
val setupDevAdbReverse by tasks.registering {
    doLast {
        try {
            val props = Properties()
            val localPropsFile = rootProject.file("local.properties")
            if (localPropsFile.exists()) {
                FileInputStream(localPropsFile).use { props.load(it) }
            }
            val sdkDir = props.getProperty("sdk.dir") ?: return@doLast
            val isWindows = System.getProperty("os.name").lowercase().contains("win")
            val adbFile = File(sdkDir, "platform-tools/${if (isWindows) "adb.exe" else "adb"}")
            if (!adbFile.exists()) return@doLast

            val listProc = ProcessBuilder(adbFile.absolutePath, "devices")
                .redirectErrorStream(true)
                .start()
            listProc.waitFor(3, TimeUnit.SECONDS)
            val serials = listProc.inputStream.bufferedReader().readLines()
                .map { it.trim() }
                .filter { it.endsWith("\tdevice") }
                .map { it.substringBefore("\t").trim() }
                .filter { it.isNotEmpty() }

            for (serial in serials) {
                for (port in listOf("tcp:3000", "tcp:3001")) {
                    val revProc = ProcessBuilder(adbFile.absolutePath, "-s", serial, "reverse", port, port)
                        .redirectErrorStream(true)
                        .start()
                    revProc.waitFor(2, TimeUnit.SECONDS)
                }
            }
        } catch (_: Exception) {
            // Non-fatal: continue build even if adb is unavailable
        }
    }
}

tasks.matching { it.name == "preDebugBuild" }.configureEach {
    dependsOn(setupDevAdbReverse)
}
