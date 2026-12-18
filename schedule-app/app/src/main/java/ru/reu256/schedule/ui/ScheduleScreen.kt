package ru.reu256.schedule.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import ru.reu256.schedule.data.Day
import ru.reu256.schedule.data.Entry
import ru.reu256.schedule.data.Lesson
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val NSK: ZoneId = ZoneId.of("Asia/Novosibirsk")

fun nowNsk(): LocalDateTime = LocalDateTime.now(NSK)

fun formatFetched(ms: Long): String =
    DateTimeFormatter.ofPattern("dd.MM HH:mm").format(Instant.ofEpochMilli(ms).atZone(NSK))

/** Записи пары с учётом выбранной подгруппы (0 — все). */
private fun visibleEntries(p: Lesson, sg: Int): List<Entry> =
    if (sg == 0) p.entries else p.entries.filter { it.sg == null || it.sg == sg }

/** День, который открываем первым: сегодня, если пары ещё идут, иначе ближайший следующий. */
private fun defaultDay(days: List<Day>, now: LocalDateTime): Int {
    val today = now.toLocalDate().toString()
    val min = now.hour * 60 + now.minute
    val withPairs = days.indices.filter { !days[it].empty }
    withPairs.firstOrNull { i ->
        val d = days[i]
        d.date > today || (d.date == today && d.pairs.any { it.timeShown != null || it.endMin > min })
    }?.let { return it }
    return withPairs.lastOrNull() ?: 0
}

@Composable
fun ScheduleScreen(state: ScheduleState, subgroup: Int, modifier: Modifier = Modifier) {
    val pal = LocalPalette.current
    val schedule = state.schedule

    // «сейчас» обновляем раз в 30 секунд, чтобы «Идёт» и «Следующая» переключались сами
    var now by remember { mutableStateOf(nowNsk()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000)
            now = nowNsk()
        }
    }

    Column(modifier.fillMaxSize().background(pal.bg)) {
        Header(state)

        if (schedule == null) {
            Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
                Text(
                    text = if (state.loading) "Загружаю расписание…"
                    else "Расписания пока нет.\n${state.error ?: ""}\n\nПодключись к интернету и нажми «Обновить». После первой загрузки оно будет работать и без сети.",
                    color = pal.muted, fontSize = 15.sp, textAlign = TextAlign.Center,
                )
            }
            return@Column
        }

        var selected by remember { mutableStateOf(defaultDay(schedule.days, now)) }
        val chipsState = rememberLazyListState()
        LaunchedEffect(Unit) { chipsState.scrollToItem((selected - 1).coerceAtLeast(0)) }

        LazyRow(
            state = chipsState,
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(bottom = 12.dp),
        ) {
            items(schedule.days.indices.toList()) { i ->
                val d = schedule.days[i]
                val on = i == selected
                val isToday = d.date == now.toLocalDate().toString()
                Column(
                    Modifier
                        .clip16()
                        .background(if (on) pal.accent else pal.card)
                        .clickable { selected = i }
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        d.weekday.take(2),
                        color = if (on) Color.White else pal.text,
                        fontWeight = FontWeight.Bold, fontSize = 14.sp,
                    )
                    Text(
                        d.label,
                        color = if (on) Color.White.copy(alpha = .85f) else if (isToday) pal.accent else pal.muted,
                        fontSize = 11.sp, fontWeight = if (isToday) FontWeight.Bold else FontWeight.Normal,
                    )
                }
            }
        }

        val day = schedule.days[selected.coerceIn(0, schedule.days.lastIndex)]
        val isToday = day.date == now.toLocalDate().toString()
        val min = now.hour * 60 + now.minute

        val visible = day.pairs.map { it to visibleEntries(it, subgroup) }.filter { it.second.isNotEmpty() }
        val real = visible.filter { it.first.timeShown == null }
        val live = if (isToday) real.firstOrNull { (p, e) -> !e.all { it.cancelled } && p.startMin <= min && min < p.endMin }?.first else null
        val next = if (isToday) real.firstOrNull { (p, e) -> !e.all { it.cancelled } && p.startMin > min }?.first else null

        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item {
                Text(
                    "${day.weekday}, ${day.label}",
                    color = pal.text, fontSize = 20.sp, fontWeight = FontWeight.Bold,
                )
            }
            if (visible.isEmpty()) {
                item {
                    Text(
                        if (day.empty) "В этот день пар нет" else "Для выбранной подгруппы пар нет",
                        color = pal.muted, fontSize = 15.sp, modifier = Modifier.padding(top = 8.dp),
                    )
                }
            }
            items(visible, key = { day.date + it.first.num + it.first.start }) { (p, entries) ->
                PairCard(
                    pair = p, entries = entries,
                    badge = when {
                        p === live -> "Идёт"
                        p === next -> "Следующая"
                        else -> null
                    },
                    highlight = p === live,
                )
            }
        }
    }
}

private fun Modifier.clip16(): Modifier =
    this.then(Modifier.clip(RoundedCornerShape(16.dp)))

@Composable
private fun Header(state: ScheduleState) {
    val pal = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text("Расписание", color = pal.text, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
            val s = state.schedule
            val status = when {
                state.loading -> "Обновляю…"
                s == null -> "Нет сохранённых данных"
                state.offline -> "Без сети · сохранено ${formatFetched(s.fetchedAt)}"
                else -> "Обновлено ${formatFetched(s.fetchedAt)}"
            }
            Text(status, color = if (state.offline) pal.amber else pal.muted, fontSize = 12.sp)
        }
        Text(
            "Обновить",
            color = pal.accent, fontWeight = FontWeight.Bold, fontSize = 14.sp,
            modifier = Modifier
                .clip16()
                .background(pal.accent.copy(alpha = .14f))
                .clickable(enabled = !state.loading) { state.refresh() }
                .padding(horizontal = 14.dp, vertical = 8.dp),
        )
    }
}

@Composable
private fun PairCard(pair: Lesson, entries: List<Entry>, badge: String?, highlight: Boolean) {
    val pal = LocalPalette.current
    val tint = if (highlight) pal.green else pal.accent
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(Brush.linearGradient(listOf(tint.copy(alpha = .2f), tint.copy(alpha = .04f))))
            .background(pal.card.copy(alpha = .9f), shape)
            .border(BorderStroke(1.dp, tint.copy(alpha = if (highlight) .6f else .28f)), shape)
            .padding(16.dp),
    ) {
        Column(Modifier.width(64.dp)) {
            Text(pair.num, color = tint, fontSize = 28.sp, fontWeight = FontWeight.ExtraBold)
            if (pair.timeText.isNotBlank()) {
                Text(pair.timeText.replace("–", "\n"), color = pal.muted, fontSize = 12.sp, lineHeight = 15.sp)
            }
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (badge != null) {
                Text(
                    badge,
                    color = if (highlight) pal.green else pal.accent,
                    fontSize = 11.sp, fontWeight = FontWeight.Bold,
                )
            }
            entries.forEach { e -> EntryBlock(e) }
        }
    }
}

@Composable
private fun EntryBlock(e: Entry) {
    val pal = LocalPalette.current
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        val title = buildString {
            append(e.subject.ifBlank { "—" })
            if (e.sg != null) append(" · ${e.sg} подгруппа")
        }
        Text(
            title,
            color = if (e.cancelled) pal.red else pal.text,
            fontSize = 16.sp, fontWeight = FontWeight.Bold,
            textDecoration = if (e.cancelled) TextDecoration.LineThrough else null,
        )
        val meta = listOf(e.teacher, e.room).filter { it.isNotBlank() }.joinToString(" · ")
        if (meta.isNotBlank()) Text(meta, color = pal.muted, fontSize = 13.sp)
        if (!e.note.isNullOrBlank()) Text(e.note, color = pal.amber, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}
