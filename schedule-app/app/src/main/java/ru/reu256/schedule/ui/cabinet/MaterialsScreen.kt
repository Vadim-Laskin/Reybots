package ru.reu256.schedule.ui.cabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import ru.reu256.schedule.data.CabinetException
import ru.reu256.schedule.data.objects
import ru.reu256.schedule.ui.LocalPalette

@Composable
fun MaterialsScreen(onBack: () -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val scope = rememberCoroutineScope()
    val r = rememberRemote("mat_list", "mat_list")
    var subj by remember { mutableStateOf(0) }
    var msg by remember { mutableStateOf<String?>(null) }
    var sending by remember { mutableStateOf<String?>(null) }

    val subjects = r.data?.optJSONObject("subjects")
    val keys = subjects?.keys()?.asSequence()?.toList().orEmpty()
    val all = r.data?.optJSONArray("items").objects()
    val shown = all.filter { keys.isEmpty() || it.optString("subj") == keys.getOrNull(subj) }

    ScreenFrame("Информатика", "Материалы по предметам. Файл придёт тебе в Telegram", onBack) {
        StatusLine(r)
        if (keys.isNotEmpty()) ChipRow(keys.map { subjects?.optString(it).orEmpty() }, subj) { subj = it }
        msg?.let { Text(it, color = pal.muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) }
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (shown.isEmpty() && r.data != null) item { Text("Материалов пока нет", color = pal.muted, fontSize = 14.sp) }
            items(shown, key = { it.optString("id") }) { m ->
                val id = m.optString("id")
                CabCard {
                    Text(m.optString("title"), color = pal.text, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Text(
                        "${m.optString("name")} · ${fmtSize(m.optLong("size"))} · ${fmtDate(m.optLong("ts"))}",
                        color = pal.muted, fontSize = 12.sp,
                    )
                    Pill(if (sending == id) "Отправляю…" else "Прислать в Telegram", pal.accent, enabled = sending == null, filled = true) {
                        sending = id
                        msg = null
                        scope.launch {
                            msg = try {
                                api.call("mat_get") { put("id", id) }
                                "Файл отправлен тебе в личку Telegram"
                            } catch (e: CabinetException) {
                                if (e.offline) "Нет связи: файл можно получить только с интернетом" else e.message
                            } finally {
                                sending = null
                            }
                        }
                    }
                }
            }
        }
    }
}
