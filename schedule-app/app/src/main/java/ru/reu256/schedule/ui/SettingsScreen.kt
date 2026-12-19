package ru.reu256.schedule.ui

import ru.reu256.schedule.ui.cabinet.LocalNavInset
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ru.reu256.schedule.data.Prefs

@Composable
fun SettingsScreen(prefs: Prefs, userName: String, onLogout: () -> Unit, modifier: Modifier = Modifier) {
    val pal = LocalPalette.current
    Column(
        modifier.background(pal.bg).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp).padding(bottom = LocalNavInset.current),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Section("Тема") {
            Choices(
                items = ThemeMode.entries.map { it.title },
                selected = prefs.themeMode.ordinal,
                onSelect = { prefs.updateTheme(ThemeMode.entries[it]) },
            )
        }

        Section("Подгруппа") {
            Choices(
                items = listOf("Все", "1", "2"),
                selected = prefs.subgroup,
                onSelect = { prefs.updateSubgroup(it) },
            )
            Text(
                "Если выбрана подгруппа, в расписании скрываются пары другой подгруппы. «Все» показывает всё как на сайте.",
                color = pal.muted, fontSize = 12.sp,
            )
        }

        Section("Аккаунт") {
            Text(
                if (userName.isNotBlank()) "Ты вошёл как $userName" else "Ты вошёл через Telegram-бота",
                color = pal.text, fontSize = 14.sp,
            )
            Text(
                "Выйти",
                color = pal.red, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                modifier = Modifier
                    .clip(RoundedCornerShape(16.dp))
                    .background(pal.red.copy(alpha = .14f))
                    .clickable { onLogout() }
                    .padding(horizontal = 16.dp, vertical = 10.dp),
            )
            Text(
                "После выхода сохранённое расписание удаляется с телефона, для нового входа понадобится интернет.",
                color = pal.muted, fontSize = 12.sp,
            )
        }

        Section("Офлайн") {
            Text(
                "Последнее загруженное расписание хранится на телефоне и открывается без интернета. Свежее подгружается при запуске и по кнопке «Обновить».",
                color = pal.muted, fontSize = 13.sp,
            )
        }
    }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    val pal = LocalPalette.current
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(pal.card).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(title, color = pal.text, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        content()
    }
}

@Composable
private fun Choices(items: List<String>, selected: Int, onSelect: (Int) -> Unit) {
    val pal = LocalPalette.current
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items.forEachIndexed { i, title ->
            val on = i == selected
            Text(
                title,
                color = if (on) Color.White else pal.muted,
                fontWeight = FontWeight.Bold, fontSize = 13.sp,
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(if (on) pal.accent else pal.line)
                    .clickable { onSelect(i) }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
            )
        }
    }
}
