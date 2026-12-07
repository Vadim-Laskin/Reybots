package com.glassmusic.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

enum class ThemeMode(val title: String) {
    SYSTEM("Системная"),
    LIGHT("Светлая"),
    DARK("Тёмная"),
}

/** Текущая тема тёмная? Нужно стеклянным компонентам. */
val LocalIsDark = staticCompositionLocalOf { true }

private val DarkScheme = darkColorScheme(
    primary = Color(0xFFB69CFF),
    onPrimary = Color(0xFF1A0B3D),
    secondary = Color(0xFF7AD7F0),
    background = Color(0xFF0B0A14),
    surface = Color(0xFF15131F),
    onBackground = Color(0xFFF2EFFA),
    onSurface = Color(0xFFF2EFFA),
)

private val LightScheme = lightColorScheme(
    primary = Color(0xFF6B4EE6),
    onPrimary = Color.White,
    secondary = Color(0xFF0E8FB0),
    background = Color(0xFFF3F1FA),
    surface = Color(0xFFFFFFFF),
    onBackground = Color(0xFF16131F),
    onSurface = Color(0xFF16131F),
)

@Composable
fun GlassMusicTheme(mode: ThemeMode, content: @Composable () -> Unit) {
    val dark = when (mode) {
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
    }
    CompositionLocalProvider(LocalIsDark provides dark) {
        MaterialTheme(
            colorScheme = if (dark) DarkScheme else LightScheme,
            content = content,
        )
    }
}
