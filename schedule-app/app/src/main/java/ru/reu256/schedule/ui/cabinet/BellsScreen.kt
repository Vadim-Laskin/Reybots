package ru.reu256.schedule.ui.cabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ru.reu256.schedule.data.Lesson
import ru.reu256.schedule.data.Schedule
import ru.reu256.schedule.ui.LocalPalette

private fun hm(m: Int) = "%02d:%02d".format(m / 60, m % 60)

/** Расписание звонков берётся из загруженного расписания (как в кабинете), поэтому работает и без сети. */
@Composable
fun BellsScreen(schedule: Schedule?, onBack: () -> Unit) {
    val pal = LocalPalette.current
    val bells: List<Lesson> = remember(schedule) {
        schedule?.days.orEmpty().flatMap { it.pairs }
            .filter { it.timeShown == null && it.num.toIntOrNull() != null }
            .groupBy { it.num }.values.map { it.first() }
            .sortedBy { it.num.toInt() }
    }
    ScreenFrame("Расписание звонков", "Время пар по данным расписания на сайте", onBack) {
        if (bells.isEmpty()) {
            Text(
                "Расписание ещё не загружено. Открой вкладку «Расписание» с интернетом.",
                color = pal.muted, fontSize = 15.sp, modifier = Modifier.padding16(),
            )
            return@ScreenFrame
        }
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(bells.size) { i ->
              val p = bells[i]
              // в одном элементе списка несколько блоков накладываются друг на друга, поэтому оборачиваем в Column
              Column {
                CabCard {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        Text(p.num, color = pal.accent, fontSize = 30.sp, fontWeight = FontWeight.ExtraBold)
                        Column {
                            Text("${p.start}–${p.end}", color = pal.text, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                            if (p.endMin - p.startMin == 100) {
                                Text(
                                    "до ${hm(p.startMin + 45)} · перерыв 10 мин · с ${hm(p.startMin + 55)}",
                                    color = pal.muted, fontSize = 12.sp,
                                )
                            }
                        }
                    }
                }
                val next = bells.getOrNull(i + 1)
                if (next != null && next.startMin > p.endMin) {
                    Text(
                        "Перерыв ${next.startMin - p.endMin} мин",
                        color = pal.muted, fontSize = 12.sp, modifier = Modifier.padding(start = 6.dp, top = 6.dp),
                    )
                }
              }
            }
        }
    }
}

private fun Modifier.padding16(): Modifier = this.then(Modifier.padding(horizontal = 16.dp))
