package ru.reu256.schedule.ui.cabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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

private val SQUIRES = listOf("Рома", "Начын", "Стёпа")

@Composable
fun RegistryScreen(onBack: () -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val scope = rememberCoroutineScope()
    val r = rememberRemote("registry", "registry")
    var msg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val d = r.data
    val people = d?.optJSONArray("people").objects()
    val pairs = d?.optJSONObject("pairs")
    val me = d?.optString("me").orEmpty()
    fun uname(name: String): String {
        val p = people.firstOrNull { it.optString("name") == name } ?: return ""
        val u = p.optString("username")
        return if (u.isNotBlank()) "@$u" else if (p.optBoolean("pinned")) "без юзернейма" else "ещё не найден"
    }

    ScreenFrame("Реестр", "Рыцари и оруженосцы", onBack) {
        StatusLine(r)
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp).padding(bottom = LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (pairs != null) {
                CabCard {
                    Text("Пары", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    pairs.keys().asSequence().toList().forEach { knight ->
                        val squire = pairs.optString(knight)
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("$knight  →  $squire", color = pal.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        }
                        Text("${uname(knight)} · ${uname(squire)}", color = pal.muted, fontSize = 12.sp)
                    }
                }
            }
            if (me.isNotBlank() && pairs != null) {
                CabCard {
                    Text("Ты рыцарь $me", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text("Твой оруженосец: ${pairs.optString(me)}. Можно выбрать другого: если он уже у другого рыцаря, вы поменяетесь.", color = pal.muted, fontSize = 13.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        SQUIRES.forEach { s ->
                            Pill(s, pal.accent, enabled = !busy && s != pairs.optString(me), filled = s == pairs.optString(me)) {
                                busy = true
                                msg = null
                                scope.launch {
                                    try {
                                        api.call("registry_set") { put("squire", s) }
                                        r.reloadNow()
                                    } catch (e: CabinetException) {
                                        msg = if (e.offline) "Нет связи" else e.message
                                    } finally {
                                        busy = false
                                    }
                                }
                            }
                        }
                    }
                    msg?.let { Text(it, color = pal.red, fontSize = 12.sp) }
                }
            }
            if (people.isNotEmpty()) {
                CabCard {
                    Text("Юзернеймы", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    people.forEach { p ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(p.optString("name"), color = pal.text, fontSize = 14.sp)
                            Text(uname(p.optString("name")), color = pal.muted, fontSize = 14.sp)
                        }
                    }
                    Text("Актуальные юзернеймы берутся по закреплённым ID, даже если человек их поменял", color = pal.muted, fontSize = 11.sp)
                }
            }
        }
    }
}
