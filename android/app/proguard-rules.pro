# ProGuard rules for Trilok / Sky Navigator (Capacitor + community SQLite).

# Preserve stack traces for crash reporting.
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes EnclosingMethod
-keepattributes InnerClasses

# Capacitor core + all bridge/plugin classes reflected from JS.
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# Cordova compatibility layer (bundled by Capacitor).
-keep class org.apache.cordova.** { *; }

# Community SQLite plugin uses reflection heavily.
-keep class com.getcapacitor.community.database.sqlite.** { *; }
-keep class net.sqlcipher.** { *; }
-dontwarn net.sqlcipher.**

# App plugins (GNSS bridge).
-keep class com.skynavigator.app.** { *; }

# WebView JS interfaces.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# AndroidX / Kotlin fluff.
-dontwarn kotlin.**
-dontwarn kotlinx.**
