package com.glassmusic.app.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.glassmusic.app.ui.theme.ThemeMode

/** Настройки профиля. Хранятся на телефоне, UI обновляется сам. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("glass_music", Context.MODE_PRIVATE)

    var themeMode by mutableStateOf(
        runCatching { ThemeMode.valueOf(sp.getString("theme", "SYSTEM")!!) }.getOrDefault(ThemeMode.SYSTEM),
    )
        private set

    var blur by mutableFloatStateOf(sp.getFloat("blur", 24f))
        private set

    var highQuality by mutableStateOf(sp.getBoolean("hq", true))
        private set

    var name by mutableStateOf(sp.getString("name", "Пользователь")!!)
        private set

    var about by mutableStateOf(sp.getString("about", "")!!)
        private set

    fun updateTheme(v: ThemeMode) {
        themeMode = v
        sp.edit().putString("theme", v.name).apply()
    }

    fun updateBlur(v: Float) {
        blur = v
        sp.edit().putFloat("blur", v).apply()
    }

    fun updateQuality(v: Boolean) {
        highQuality = v
        sp.edit().putBoolean("hq", v).apply()
    }

    fun updateProfile(newName: String, newAbout: String) {
        name = newName.ifBlank { "Пользователь" }
        about = newAbout
        sp.edit().putString("name", name).putString("about", about).apply()
    }
}
