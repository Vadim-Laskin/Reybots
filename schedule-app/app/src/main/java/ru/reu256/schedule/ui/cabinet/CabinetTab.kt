package ru.reu256.schedule.ui.cabinet

import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.outlined.Newspaper
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Headphones
import androidx.compose.material.icons.outlined.Lightbulb
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Settings
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import ru.reu256.schedule.data.Prefs
import ru.reu256.schedule.data.Schedule
import ru.reu256.schedule.ui.LocalPalette
import ru.reu256.schedule.ui.SettingsScreen

enum class CabScreen(val icon: ImageVector, val title: String) {
    NEWS(Icons.Outlined.Newspaper, "Новости"),
    BELLS(Icons.Outlined.Notifications, "Расписание звонков"),
    SOUNDS(Icons.Outlined.Headphones, "Мои звуки"),
    IDEAS(Icons.Outlined.Lightbulb, "Улучшения"),
    HOMEWORK(Icons.Outlined.EditNote, "Домашка"),
    MATERIALS(Icons.Outlined.Folder, "Информатика"),
    BIRTHDAY(Icons.Outlined.CardGiftcard, "День рождения"),
    REGISTRY(Icons.Outlined.Shield, "Реестр"),
    SETTINGS(Icons.Outlined.Settings, "Настройки"),
}

/** Вкладка «Кабинет»: плитки разделов, как в личном кабинете в Telegram (без Мурзика, плеера и админки), плюс настройки. */
@Composable
fun CabinetTab(prefs: Prefs, schedule: Schedule?, userName: String, onLogout: () -> Unit, modifier: Modifier = Modifier) {
    var screen by remember { mutableStateOf<CabScreen?>(null) }
    BackHandler(enabled = screen != null) { screen = null }
    val back = { screen = null }

    Box(modifier.fillMaxSize()) {
        when (screen) {
            null -> CabinetHome(prefs) { screen = it }
            CabScreen.NEWS -> NewsScreen(prefs, back)
            CabScreen.BELLS -> BellsScreen(schedule, back)
            CabScreen.SOUNDS -> SoundsScreen(back)
            CabScreen.IDEAS -> IdeasScreen(back)
            CabScreen.HOMEWORK -> HomeworkScreen(schedule, back)
            CabScreen.MATERIALS -> MaterialsScreen(back)
            CabScreen.BIRTHDAY -> BirthdayScreen(back)
            CabScreen.REGISTRY -> RegistryScreen(back)
            CabScreen.SETTINGS -> ScreenFrame("Настройки", null, back) {
                SettingsScreen(prefs, userName, onLogout, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun CabinetHome(prefs: Prefs, open: (CabScreen) -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val scope = rememberCoroutineScope()
    val info = rememberRemote("info", "info")
    val d = info.data

    Column(
        Modifier.fillMaxSize().background(pal.bg).verticalScroll(rememberScrollState()).padding(16.dp).padding(bottom = LocalNavInset.current),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column {
            Text("Личный кабинет", color = pal.text, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
            val name = d?.optString("name").orEmpty()
            Text(
                when {
                    d == null -> if (info.loading) "Загрузка…" else (info.error ?: "Нет сохранённых данных")
                    d.optBoolean("blocked") -> "Кабинет доступен только участникам группы"
                    name.isNotBlank() -> "Привет, $name"
                    else -> "Привет"
                },
                color = pal.muted, fontSize = 14.sp,
            )
            if (info.offline) Text("Без сети: показано сохранённое", color = pal.amber, fontSize = 12.sp)
        }

        if (d?.optBoolean("blocked") == true) return@Column

        // уведомления об изменениях пар
        if (d != null) {
            val notif = d.optInt("notif")
            CabCard {
                Text("Уведомления об изменениях пар", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Text(
                    when (notif) {
                        1 -> "Включены: бот напишет в личку, если пару отменят или перенесут"
                        -1 -> "Выключены"
                        else -> "Бот может писать в личку, если пару отменят или перенесут"
                    },
                    color = pal.muted, fontSize = 13.sp,
                )
                if (notif == 1 && d.optBoolean("dmOff")) {
                    Text(
                        "Бот не может написать тебе: открой его в Telegram и нажми «Запустить» (/start)",
                        color = pal.red, fontSize = 12.sp,
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (notif != 1) Pill("Включить", pal.green, filled = true) {
                        scope.launch { runCatching { api.call("notif_set") { put("value", 1) } }; info.reloadNow() }
                    }
                    if (notif != -1) Pill("Выключить", pal.muted) {
                        scope.launch { runCatching { api.call("notif_set") { put("value", -1) } }; info.reloadNow() }
                    }
                }
            }
        }

        // нет даты рождения: подсказка, как в кабинете
        if (d != null && d.optString("bd").isBlank()) {
            CabCard(onClick = { open(CabScreen.BIRTHDAY) }) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Outlined.CardGiftcard, null, tint = pal.accent, modifier = Modifier.size(20.dp))
                    Text("Не указана дата рождения", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                }
                Text("Добавь её, чтобы группа могла тебя поздравить", color = pal.muted, fontSize = 13.sp)
            }
        }

        val newsTs = d?.optLong("news") ?: 0L
        CabScreen.entries.chunked(2).forEach { pair ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                pair.forEach { s ->
                    Tile(
                        s, Modifier.weight(1f),
                        badge = s == CabScreen.NEWS && newsTs > prefs.newsSeen,
                    ) { open(s) }
                }
                if (pair.size == 1) Box(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun Tile(s: CabScreen, modifier: Modifier, badge: Boolean, onClick: () -> Unit) {
    val pal = LocalPalette.current
    Column(
        modifier
            .clip(RoundedCornerShape(22.dp))
            .background(pal.card)
            .clickable { onClick() }
            .padding(vertical = 18.dp, horizontal = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(s.icon, contentDescription = null, tint = pal.accent, modifier = Modifier.size(30.dp))
        Text(s.title, color = pal.text, fontWeight = FontWeight.Bold, fontSize = 14.sp, textAlign = TextAlign.Center)
        if (badge) {
            Text(
                "НОВОЕ", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold,
                modifier = Modifier.clip(RoundedCornerShape(999.dp)).background(pal.accent).padding(horizontal = 8.dp, vertical = 2.dp),
            )
        }
    }
}
