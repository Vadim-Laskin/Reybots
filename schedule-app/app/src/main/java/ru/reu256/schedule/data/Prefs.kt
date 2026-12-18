package ru.reu256.schedule.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import ru.reu256.schedule.ui.ThemeMode

/** Настройки приложения. Хранятся на телефоне. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("rey_schedule", Context.MODE_PRIVATE)

    var themeMode by mutableStateOf(
        runCatching { ThemeMode.valueOf(sp.getString("theme", "SYSTEM")!!) }.getOrDefault(ThemeMode.SYSTEM),
    )
        private set

    /** 0 — показывать все подгруппы, 1 или 2 — только свою */
    var subgroup by mutableIntStateOf(sp.getInt("sg", 0))
        private set

    fun updateTheme(v: ThemeMode) {
        themeMode = v
        sp.edit().putString("theme", v.name).apply()
    }

    fun updateSubgroup(v: Int) {
        subgroup = v
        sp.edit().putInt("sg", v).apply()
    }
}
