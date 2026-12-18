package ru.reu256.schedule.ui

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

/** Цвета кабинета (netlify/public/cabinet/index.html, :root). */
class Palette(
    val bg: Color,
    val card: Color,
    val accent: Color,
    val red: Color,
    val green: Color,
    val text: Color,
    val muted: Color,
    val line: Color,
    val amber: Color,
    val blue: Color,
    val dark: Boolean,
)

val DarkPalette = Palette(
    bg = Color(0xFF0E1014), card = Color(0xFF1A1D26), accent = Color(0xFF8B7BFF),
    red = Color(0xFFFF5D6C), green = Color(0xFF4ADE80), text = Color(0xFFECEEF5),
    muted = Color(0xFF8B90A0), line = Color(0xFF2A2E3A), amber = Color(0xFFF5B942),
    blue = Color(0xFF4CC2FF), dark = true,
)

val LightPalette = Palette(
    bg = Color(0xFFF2F3F7), card = Color(0xFFFFFFFF), accent = Color(0xFF6C5CE7),
    red = Color(0xFFD92D40), green = Color(0xFF15803D), text = Color(0xFF14161C),
    muted = Color(0xFF6B7080), line = Color(0xFFE4E6EE), amber = Color(0xFFA16207),
    blue = Color(0xFF0369A1), dark = false,
)

val LocalPalette = staticCompositionLocalOf { DarkPalette }

@Composable
fun ReyTheme(mode: ThemeMode, content: @Composable () -> Unit) {
    val dark = when (mode) {
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
    }
    val p = if (dark) DarkPalette else LightPalette
    val scheme = if (dark) {
        darkColorScheme(
            primary = p.accent, onPrimary = Color.White, background = p.bg, surface = p.card,
            onBackground = p.text, onSurface = p.text,
        )
    } else {
        lightColorScheme(
            primary = p.accent, onPrimary = Color.White, background = p.bg, surface = p.card,
            onBackground = p.text, onSurface = p.text,
        )
    }
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = scheme, content = content)
    }
}
