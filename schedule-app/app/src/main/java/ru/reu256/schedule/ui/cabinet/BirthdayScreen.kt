package ru.reu256.schedule.ui.cabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import ru.reu256.schedule.data.CabinetException
import ru.reu256.schedule.data.objects
import ru.reu256.schedule.ui.LocalPalette

private val MONTHS = listOf("Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек")

/** «MM-DD» -> «DD.MM» */
private fun showBd(bd: String): String {
    val p = bd.split("-")
    return if (p.size == 2) "${p[1]}.${p[0]}" else bd
}

@Composable
fun BirthdayScreen(onBack: () -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val scope = rememberCoroutineScope()
    val info = rememberRemote("info", "info")
    val list = rememberRemote("bd_list", "bd_list")
    val mine = info.data?.optString("bd").orEmpty()

    var day by remember { mutableStateOf("") }
    var month by remember { mutableIntStateOf(-1) }
    var msg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    fun act(block: suspend () -> Unit) {
        busy = true
        msg = null
        scope.launch {
            try {
                block()
                info.reloadNow()
                list.reloadNow()
            } catch (e: CabinetException) {
                msg = if (e.offline) "Нет связи: изменить дату можно только с интернетом" else e.message
            } finally {
                busy = false
            }
        }
    }

    ScreenFrame("День рождения", "Группа сможет тебя поздравить", onBack) {
        StatusLine(list)
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                CabCard {
                    Text(
                        if (mine.isBlank()) "Твоя дата не указана" else "Твоя дата: ${showBd(mine)}",
                        color = pal.text, fontSize = 16.sp, fontWeight = FontWeight.Bold,
                    )
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        CabTextField(day, { day = it.filter(Char::isDigit).take(2) }, "День", Modifier.weight(1f), numeric = true)
                    }
                    ChipRow(MONTHS, month) { month = it }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Pill("Сохранить", pal.accent, enabled = !busy && day.isNotBlank() && month >= 0, filled = true) {
                            act { api.call("bd_set") { put("day", day.toInt()); put("month", month + 1) } }
                        }
                        if (mine.isNotBlank()) Pill("Убрать", pal.red, enabled = !busy) {
                            act { api.call("bd_clear") }
                        }
                    }
                    msg?.let { Text(it, color = pal.red, fontSize = 12.sp) }
                }
            }
            item { Text("Ближайшие дни рождения", color = pal.text, fontSize = 17.sp, fontWeight = FontWeight.Bold) }
            val bds = list.data?.optJSONArray("items").objects()
            if (bds.isEmpty() && list.data != null) item { Text("Пока никто не указал дату", color = pal.muted, fontSize = 14.sp) }
            items(bds.size) { i ->
                val b = bds[i]
                val days = b.optInt("days")
                CabCard {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(
                            b.optString("name") + if (b.optBoolean("mine")) " (ты)" else "",
                            color = pal.text, fontSize = 15.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f),
                        )
                        Text(showBd(b.optString("bd")), color = pal.accent, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    }
                    Text(
                        when (days) {
                            0 -> "Сегодня!"
                            1 -> "Завтра"
                            else -> "Через $days дн."
                        },
                        color = if (days <= 1) pal.green else pal.muted, fontSize = 12.sp,
                    )
                }
            }
        }
    }
}
