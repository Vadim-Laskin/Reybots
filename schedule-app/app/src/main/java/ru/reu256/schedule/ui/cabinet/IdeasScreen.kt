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

private val STATUS = linkedMapOf(
    "review" to "На проверке",
    "planned" to "Принято",
    "dev" to "Разрабатывается",
    "done" to "Разработано",
    "rejected" to "Отказано",
)

@Composable
fun IdeasScreen(onBack: () -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val scope = rememberCoroutineScope()
    val r = rememberRemote("ideas", "ideas")
    var text by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }
    var filter by remember { mutableIntStateOf(0) }

    val all = r.data?.optJSONArray("items").objects()
    val keys = listOf<String?>(null) + STATUS.keys
    val shown = all.filter { filter == 0 || it.optString("status") == keys[filter] }

    ScreenFrame("Улучшения", "Предложи, что добавить в бота, и следи за статусом", onBack) {
        StatusLine(r)
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                CabCard(Modifier.padding(horizontal = 16.dp)) {
                    CabTextField(text, { text = it }, "Что добавить в бота?", minLines = 3, maxLen = 300)
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("${text.length}/300", color = pal.muted, fontSize = 12.sp)
                        Pill(if (sending) "Отправляю…" else "Отправить", pal.accent, enabled = !sending && text.isNotBlank(), filled = true) {
                            sending = true
                            msg = null
                            scope.launch {
                                try {
                                    api.call("idea_add") { put("text", text) }
                                    text = ""
                                    r.reloadNow()
                                } catch (e: CabinetException) {
                                    msg = if (e.offline) "Нет связи: идею нельзя отправить без интернета" else e.message
                                } finally {
                                    sending = false
                                }
                            }
                        }
                    }
                    msg?.let { Text(it, color = pal.red, fontSize = 12.sp) }
                }
            }
            item {
                ChipRow(listOf("Все") + STATUS.values, filter) { filter = it }
            }
            if (shown.isEmpty() && r.data != null) {
                item { Text("Пока ничего нет", color = pal.muted, fontSize = 14.sp, modifier = Modifier.padding(horizontal = 16.dp)) }
            }
            items(shown, key = { it.optString("id") }) { i ->
                val st = i.optString("status")
                val tint = when (st) {
                    "done" -> pal.green
                    "rejected" -> pal.red
                    "dev" -> pal.blue
                    "planned" -> pal.accent
                    else -> pal.amber
                }
                CabCard(Modifier.padding(horizontal = 16.dp)) {
                    Text(STATUS[st] ?: st, color = tint, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text(i.optString("text"), color = pal.text, fontSize = 15.sp)
                    val c = i.optString("comment")
                    if (c.isNotBlank()) Text("Комментарий: $c", color = pal.muted, fontSize = 13.sp)
                    Text(
                        "${i.optString("author")} · ${fmtDate(i.optLong("ts"))}" + if (i.optBoolean("mine")) " · моя" else "",
                        color = pal.muted, fontSize = 11.sp,
                    )
                    if (i.optBoolean("mine") && st == "review") {
                        Pill("Удалить", pal.red) {
                            scope.launch {
                                try {
                                    api.call("idea_del") { put("id", i.optString("id")) }
                                    r.reloadNow()
                                } catch (e: CabinetException) {
                                    msg = e.message
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
