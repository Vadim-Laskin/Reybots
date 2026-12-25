package ru.reu256.schedule.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.ui.geometry.Offset
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Spacer
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.launch
import java.time.DayOfWeek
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
import ru.reu256.schedule.data.Over
import ru.reu256.schedule.data.Schedule
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val NSK: ZoneId = ZoneId.of("Asia/Novosibirsk")
private val REMOTE = Regex("дистанц", RegexOption.IGNORE_CASE)
private val ALL_REMOTE = Regex("^Дистанционные технологии", RegexOption.IGNORE_CASE)

fun nowNsk(): LocalDateTime = LocalDateTime.now(NSK)

fun formatFetched(ms: Long): String =
    DateTimeFormatter.ofPattern("dd.MM HH:mm").format(Instant.ofEpochMilli(ms).atZone(NSK))

private fun hm(m: Int) = "%02d:%02d".format(m / 60, m % 60)
private fun fmtMin(m: Int) = if (m < 60) "$m мин" else "${m / 60} ч" + if (m % 60 != 0) " ${m % 60} мин" else ""

/** Записи пары с учётом выбранной подгруппы (0 — все). Отменённые остаются: в Telegram они тоже видны. */
private fun visibleEntries(p: Lesson, sg: Int): List<Entry> =
    if (sg == 0) p.entries else p.entries.filter { it.sg == null || it.sg == sg }

/** Записи, которые реально идут: без отмен и без дистанционных (как в блоке «Что сейчас» кабинета). */
private fun activeEntries(p: Lesson, sg: Int): List<Entry> =
    visibleEntries(p, sg).filter { !it.cancelled && !REMOTE.containsMatchIn(it.room) }

/** Все пары дня дистанционно (отменённые не считаем): для студентов это выходной. */
private fun isAllRemote(d: Day): Boolean {
    val es = d.pairs.flatMap { it.entries }.filter { !it.cancelled }
    return es.isNotEmpty() && es.all { ALL_REMOTE.containsMatchIn(it.room) }
}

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

/* ---------- блок «Сейчас» (та же логика, что в кабинете) ---------- */

private class NowInfo(
    val title: String,
    val entries: List<Entry>,
    val extra: String,
    val pct: Int?,
    val live: Boolean,
    val isBreak: Boolean,
    val early: String?,
)

/** Правки админа: отмена пары или «отпустили раньше». */
private fun applyOver(list: List<Lesson>, over: Map<String, List<Over>>?, sg: Int): List<Lesson> {
    if (over == null) return list
    return list.mapNotNull { p ->
        val all = over[p.num].orEmpty()
        val o = all.firstOrNull { it.sg != null && it.sg == sg } ?: all.firstOrNull { it.sg == null }
        when {
            o == null -> p
            o.cancel -> null
            o.end.isBlank() || toMinSafe(o.end) <= p.startMin -> null
            toMinSafe(o.end) < p.endMin -> p.copy(end = o.end, early = true)
            else -> p
        }
    }
}

private fun toMinSafe(s: String) = ru.reu256.schedule.data.toMin(s)

private fun computeNow(day: Day?, schedule: Schedule, sg: Int, now: LocalDateTime): NowInfo {
    val min = now.hour * 60 + now.minute
    val base = day?.pairs.orEmpty().filter { it.timeShown == null && activeEntries(it, sg).isNotEmpty() }
    val list = applyOver(base, schedule.over[now.toLocalDate().toString()], sg)
    val live = list.firstOrNull { it.startMin <= min && min < it.endMin }
    val next = list.firstOrNull { it.startMin > min }

    var title: String
    var pair: Lesson? = null
    var extra = ""
    var pct: Int? = null
    var isBreak = false
    if (live != null) {
        val s = live.startMin
        val e = live.endMin
        title = "Идёт ${live.num}-я пара"
        pair = live
        extra = "Осталось ${e - min} мин (до ${live.end})"
        pct = ((min - s) * 100.0 / (e - s)).toInt()
        // пара в 100 минут: 45 + перерыв 10 + 45
        if (e - s == 100) {
            val b1 = s + 45
            val b2 = s + 55
            if (min < b1) {
                extra = "Первая половина, до перерыва ${b1 - min} мин\nПара до ${live.end}"
            } else if (min < b2) {
                title = "Перерыв"
                extra = "Ещё ${b2 - min} мин, вторая половина в ${hm(b2)}\nПара до ${live.end}"
                isBreak = true
            } else {
                extra = "Вторая половина, осталось ${e - min} мин (до ${live.end})"
            }
        }
    } else if (next != null) {
        val prev = list.lastOrNull { it.endMin <= min }
        if (prev != null) {
            val gap = next.startMin - prev.endMin
            title = if (gap > 40) "Окно между парами" else "Перерыв"
            extra = if (gap > 40) "${next.num}-я пара в ${next.start}, через ${fmtMin(next.startMin - min)}"
            else "Перерыв $gap мин: ещё ${next.startMin - min} мин, ${next.num}-я пара в ${next.start}"
            isBreak = true
        } else {
            title = "Следующая: ${next.num}-я пара"
            extra = "Начало в ${next.start}, через ${fmtMin(next.startMin - min)}"
        }
        pair = next
    } else {
        title = if (list.isNotEmpty()) "На сегодня всё" else if (day?.holiday == true) "Сегодня каникулы" else "Сегодня занятий нет"
    }
    val shown = pair
    return NowInfo(
        title = title,
        entries = if (shown != null) activeEntries(shown, sg) else emptyList(),
        extra = extra,
        pct = pct,
        live = live != null && !isBreak,
        isBreak = isBreak,
        early = if (shown != null && shown.early) "Отпустили раньше: пара до ${shown.end}" else null,
    )
}

/* ---------- экран ---------- */

/** Одна строка общего списка: заголовок дня, блок «Сейчас», пара, перерыв. */
private sealed class Cell(val key: String, val di: Int) {
    class Head(di: Int, val day: Day, val prefix: String?, val allRemote: Boolean) : Cell("h$di", di)
    class Now(di: Int, val info: NowInfo, val stale: Boolean) : Cell("n$di", di)
    class Empty(di: Int, val day: Day, val filtered: Boolean) : Cell("e$di", di)
    class Les(di: Int, k: Int, val lesson: Lesson, val entries: List<Entry>, val live: Boolean) : Cell("l$di-$k", di)
    class Brk(di: Int, k: Int, val from: Int, val to: Int, val active: Boolean, val left: Int) : Cell("b$di-$k", di)
}

/** «Пн», «Сб» и т.д. по дате (на сайте день написан полностью, а обрезка до 2 букв давала «Су», «По»). */
private fun shortWeekday(d: Day): String =
    when (runCatching { LocalDate.parse(d.date).dayOfWeek }.getOrNull()) {
        DayOfWeek.MONDAY -> "Пн"
        DayOfWeek.TUESDAY -> "Вт"
        DayOfWeek.WEDNESDAY -> "Ср"
        DayOfWeek.THURSDAY -> "Чт"
        DayOfWeek.FRIDAY -> "Пт"
        DayOfWeek.SATURDAY -> "Сб"
        DayOfWeek.SUNDAY -> "Вс"
        else -> d.weekday.take(2)
    }

/** «18 декабря» -> «18 дек» для компактных кнопок. */
private fun shortDate(label: String): String {
    val p = label.trim().split(" ")
    return if (p.size >= 2) "${p[0]} ${p[1].take(3)}" else label
}

private fun buildCells(schedule: Schedule, sg: Int, now: LocalDateTime): List<Cell> {
    val today = now.toLocalDate()
    val min = now.hour * 60 + now.minute
    val out = ArrayList<Cell>()
    schedule.days.forEachIndexed { di, day ->
        val dayDate = runCatching { LocalDate.parse(day.date) }.getOrNull()
        val isToday = dayDate == today
        val prefix = when (dayDate) {
            today -> "Сегодня"
            today.plusDays(1) -> "Завтра"
            else -> null
        }
        out += Cell.Head(di, day, prefix, isAllRemote(day))
        if (isToday) out += Cell.Now(di, computeNow(day, schedule, sg, now), schedule.stale)

        val visible = day.pairs.map { it to visibleEntries(it, sg) }.filter { it.second.isNotEmpty() }
        if (visible.isEmpty()) out += Cell.Empty(di, day, filtered = !day.empty)

        var prev: Lesson? = null
        visible.forEachIndexed { k, (p, entries) ->
            if (p.timeShown == null) {
                val pr = prev
                if (pr != null && p.startMin > pr.endMin) {
                    out += Cell.Brk(
                        di, k, pr.endMin, p.startMin,
                        active = isToday && min >= pr.endMin && min < p.startMin,
                        left = p.startMin - min,
                    )
                }
                prev = p
            }
            val live = isToday && p.timeShown == null && p.startMin <= min && min < p.endMin &&
                !entries.all { it.cancelled }
            out += Cell.Les(di, k, p, entries, live)
        }
    }
    return out
}

@Composable
fun ScheduleScreen(state: ScheduleState, subgroup: Int, modifier: Modifier = Modifier) {
    val pal = LocalPalette.current
    val schedule = state.schedule

    // «сейчас» обновляем раз в 30 секунд, чтобы «Идёт», перерывы и «Следующая» переключались сами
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

        val cells = remember(schedule, subgroup, now) { buildCells(schedule, subgroup, now) }
        val dayStart = remember(cells) {
            IntArray(schedule.days.size) { di -> cells.indexOfFirst { it is Cell.Head && it.di == di }.coerceAtLeast(0) }
        }
        val scope = rememberCoroutineScope()
        val listState = rememberLazyListState(
            initialFirstVisibleItemIndex = dayStart.getOrElse(defaultDay(schedule.days, now)) { 0 },
        )
        val chipsState = rememberLazyListState()
        val cellsNow = rememberUpdatedState(cells)
        // день, который сейчас у верхнего края списка: его кнопка подсвечена
        val current by remember { derivedStateOf { cellsNow.value.getOrNull(listState.firstVisibleItemIndex)?.di ?: 0 } }
        LaunchedEffect(current) { chipsState.animateScrollToItem((current - 1).coerceAtLeast(0)) }

        // кнопки дней: быстрый переход к дню в общем списке
        LazyRow(
            state = chipsState,
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(bottom = 12.dp),
        ) {
            items(schedule.days.indices.toList()) { i ->
                val d = schedule.days[i]
                val on = i == current
                val isToday = d.date == now.toLocalDate().toString()
                Column(
                    Modifier
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (on) pal.accent else pal.card)
                        .clickable { scope.launch { listState.animateScrollToItem(dayStart[i]) } }
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        shortWeekday(d),
                        color = if (on) Color.White else if (d.empty) pal.muted else pal.text,
                        fontWeight = FontWeight.Bold, fontSize = 14.sp,
                    )
                    Text(
                        shortDate(d.label),
                        color = if (on) Color.White.copy(alpha = .85f) else if (isToday) pal.accent else pal.muted,
                        fontSize = 11.sp, fontWeight = if (isToday) FontWeight.Bold else FontWeight.Normal,
                    )
                }
            }
        }

        // всё расписание одним списком, дни идут друг за другом
        LazyColumn(
            state = listState,
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            items(cells, key = { it.key }) { c ->
                when (c) {
                    is Cell.Head -> DayHead(c)
                    is Cell.Now -> NowCard(c.info, c.stale)
                    is Cell.Empty -> if (c.day.holiday) HolidayCard(c.day.date) else EmptyDay(c.filtered)
                    is Cell.Les -> PairCard(c.lesson, c.entries, c.live, null)
                    is Cell.Brk -> BreakRow(c.from, c.to, c.active, c.left)
                }
            }
            item {
                Column(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                    Text(
                        "natk.ru" + if (schedule.updated.isNotBlank()) " · на сайте обновлено ${schedule.updated}" else "",
                        color = pal.muted, fontSize = 11.sp, textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    // запас внизу, чтобы кнопка последнего дня могла поднять его к верхнему краю
                    Spacer(Modifier.height(280.dp))
                }
            }
        }
    }
}

@Composable
private fun DayHead(c: Cell.Head) {
    val pal = LocalPalette.current
    Column(Modifier.padding(top = if (c.di > 0) 14.dp else 0.dp)) {
        if (c.prefix != null) Text(c.prefix, color = pal.accent, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        Text(
            "${c.day.weekday}, ${c.day.label}",
            color = pal.text, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold,
        )
        if (c.allRemote) {
            Text("Выходной (все пары дистанционно)", color = pal.green, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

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
                .clip(RoundedCornerShape(16.dp))
                .background(pal.accent.copy(alpha = .14f))
                .clickable(enabled = !state.loading) { state.refresh() }
                .padding(horizontal = 14.dp, vertical = 8.dp),
        )
    }
}

@Composable
private fun NowCard(info: NowInfo, stale: Boolean) {
    val pal = LocalPalette.current
    val tint = when {
        info.isBreak -> pal.amber
        info.live -> pal.green
        else -> pal.accent
    }
    val shape = RoundedCornerShape(20.dp)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(Brush.linearGradient(listOf(tint.copy(alpha = .22f), tint.copy(alpha = .05f))))
            .background(pal.card.copy(alpha = .9f), shape)
            .border(BorderStroke(1.dp, tint.copy(alpha = .5f)), shape)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(info.title, color = tint, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
        info.entries.forEach { e ->
            Text(
                (if (e.sg != null) "${e.sg} подгр. · " else "") + e.subject,
                color = pal.text, fontSize = 15.sp, fontWeight = FontWeight.Bold,
            )
            val meta = listOf(e.teacher, e.room).filter { it.isNotBlank() }.joinToString(" · ")
            if (meta.isNotBlank()) Text(meta, color = pal.muted, fontSize = 13.sp)
        }
        if (info.extra.isNotBlank()) Text(info.extra, color = pal.text, fontSize = 13.sp)
        if (info.early != null) Text(info.early, color = pal.amber, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        if (info.pct != null) ProgressBar(info.pct, tint)
        if (stale) Text("Сайт natk.ru недоступен, данные могут быть устаревшими", color = pal.muted, fontSize = 12.sp)
    }
}

@Composable
private fun ProgressBar(pct: Int, color: Color) {
    val pal = LocalPalette.current
    Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(pal.line)) {
        Box(Modifier.fillMaxWidth(pct.coerceIn(0, 100) / 100f).fillMaxHeight().background(color))
    }
}

@Composable
private fun EmptyDay(filtered: Boolean) {
    val pal = LocalPalette.current
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(pal.card).padding(vertical = 28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            if (filtered) "Для твоей подгруппы пар нет" else "Занятий нет",
            color = pal.green, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold,
        )
        Text("Можно отдыхать", color = pal.muted, fontSize = 15.sp)
    }
}

/** Каникулы. С 20 декабря по 15 января — новогодняя карточка с ёлкой и падающим снегом. */
@Composable
private fun HolidayCard(date: String) {
    val pal = LocalPalette.current
    val md = date.drop(5)
    val newYear = md >= "12-20" || md <= "01-15"
    val shape = RoundedCornerShape(24.dp)

    if (!newYear) {
        Column(
            Modifier.fillMaxWidth().clip(shape).background(pal.card).padding(vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text("Каникулы", color = pal.green, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
            Text("Можно отдыхать", color = pal.muted, fontSize = 15.sp)
        }
        return
    }

    val fall by rememberInfiniteTransition(label = "snow").animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(9000, easing = LinearEasing)),
        label = "fall",
    )
    Box(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(Brush.linearGradient(listOf(Color(0xFF14532D), Color(0xFF14233A), Color(0xFF7F1D2D)))),
    ) {
        Canvas(Modifier.matchParentSize()) {
            for (i in 0 until 40) {
                val x = (i * 137 % 101) / 101f * size.width
                val y = ((i * 89 % 97) / 97f + fall * (1 + i % 2)) % 1f * size.height
                drawCircle(Color.White.copy(alpha = .55f), radius = (1 + i % 3).dp.toPx(), center = Offset(x, y))
            }
        }
        Column(
            Modifier.fillMaxWidth().padding(vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text("\uD83C\uDF84", fontSize = 56.sp)
            Text(
                if (md >= "12-20") "С наступающим!" else "С Новым годом!",
                color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold,
            )
            Text("Новогодние каникулы", color = Color.White.copy(alpha = .85f), fontSize = 15.sp)
        }
    }
}

/** Перерыв или окно между парами. */
@Composable
private fun BreakRow(from: Int, to: Int, active: Boolean, left: Int) {
    val pal = LocalPalette.current
    val gap = to - from
    val label = if (gap > 40) "Окно ${fmtMin(gap)}" else "Перерыв $gap мин"
    val tint = if (active) pal.amber else pal.muted
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(Modifier.weight(1f).height(1.dp).background(pal.line))
        Text(
            "$label · ${hm(from)}–${hm(to)}" + if (active) " · ещё $left мин" else "",
            color = tint, fontSize = 12.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
            modifier = if (active) Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(pal.amber.copy(alpha = .14f))
                .padding(horizontal = 10.dp, vertical = 4.dp) else Modifier,
        )
        Box(Modifier.weight(1f).height(1.dp).background(pal.line))
    }
}

/** Карточка пары как в Telegram: номер и время слева, предмет, преподаватель, аудитория, примечание. */
@Composable
private fun PairCard(pair: Lesson, entries: List<Entry>, live: Boolean, nowMin: Int?) {
    val pal = LocalPalette.current
    val allCancelled = entries.all { it.cancelled }
    val tint = when {
        allCancelled -> pal.red
        live -> pal.green
        else -> pal.accent
    }
    val shape = RoundedCornerShape(22.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .clip(shape)
            .background(Brush.linearGradient(listOf(tint.copy(alpha = .2f), tint.copy(alpha = .04f))))
            .background(pal.card.copy(alpha = .9f), shape)
            .border(BorderStroke(1.dp, tint.copy(alpha = if (live) .6f else .28f)), shape),
    ) {
        Box(Modifier.width(6.dp).fillMaxHeight().padding(vertical = 14.dp).clip(RoundedCornerShape(3.dp)).background(tint))
        Row(Modifier.padding(16.dp)) {
            Column(Modifier.width(72.dp)) {
                Text(pair.num, color = tint, fontSize = 34.sp, fontWeight = FontWeight.ExtraBold)
                if (pair.timeText.isNotBlank()) {
                    Text(pair.timeText.replace("–", "\n"), color = pal.muted, fontSize = 12.sp, lineHeight = 15.sp)
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (live) Text("Идёт сейчас", color = pal.green, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                entries.forEach { e -> EntryBlock(e, pair) }
                splitHint(pair)?.let { Text(it, color = pal.muted, fontSize = 11.sp) }
            }
        }
    }
}

/** Пара в 100 минут: 45 минут, перерыв 10 минут, ещё 45 минут. */
private fun splitHint(p: Lesson): String? {
    if (p.timeShown != null || p.endMin - p.startMin != 100) return null
    return "до ${hm(p.startMin + 45)} · перерыв 10 мин · с ${hm(p.startMin + 55)}"
}

@Composable
private fun EntryBlock(e: Entry, pair: Lesson) {
    val pal = LocalPalette.current
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        val label = when {
            e.sg != null -> "${e.sg} подгруппа"
            pair.sub -> "по подгруппам"
            else -> null
        }
        if (label != null) Text(label, color = pal.accent, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Text(
            e.subject.ifBlank { "—" },
            color = if (e.cancelled) pal.red else pal.text,
            fontSize = 16.sp, fontWeight = FontWeight.Bold,
            textDecoration = if (e.cancelled) TextDecoration.LineThrough else null,
        )
        if (e.teacher.isNotBlank()) Text(e.teacher, color = pal.muted, fontSize = 13.sp)
        if (e.room.isNotBlank()) Text(e.room, color = pal.text, fontSize = 13.sp)
        if (!e.note.isNullOrBlank()) Text(e.note, color = pal.accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    }
}
