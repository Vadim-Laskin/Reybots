package ru.reu256.schedule.data

import org.json.JSONObject

/** Одна запись внутри пары (у подгрупп их может быть несколько). */
data class Entry(
    val subject: String,
    val teacher: String,
    val room: String,
    val cancelled: Boolean,
    val note: String?,
    val sg: Int?,
)

data class Lesson(
    val num: String,
    val start: String,
    val end: String,
    val entries: List<Entry>,
    /** null — обычная пара; иначе (экзамен, консультация) как показывать время */
    val timeShown: String?,
) {
    val timeText: String get() = timeShown ?: "$start–$end"
    val allCancelled: Boolean get() = entries.isNotEmpty() && entries.all { it.cancelled }
    val startMin: Int get() = toMin(start)
    val endMin: Int get() = toMin(end)
}

data class Day(
    val date: String, // 2026-12-18
    val label: String, // 18 декабря
    val weekday: String, // Пятница
    val pairs: List<Lesson>,
    val empty: Boolean,
)

data class Schedule(
    val updated: String, // «Последнее обновление» на сайте колледжа
    val fetchedAt: Long, // когда сервер забрал расписание
    val days: List<Day>,
) {
    companion object {
        fun parse(text: String): Schedule {
            val o = JSONObject(text)
            val daysJson = o.optJSONArray("days") ?: throw IllegalArgumentException("нет days")
            val days = (0 until daysJson.length()).map { i ->
                val d = daysJson.getJSONObject(i)
                val pj = d.optJSONArray("pairs")
                val pairs = if (pj == null) emptyList() else (0 until pj.length()).map { k ->
                    val p = pj.getJSONObject(k)
                    val ej = p.optJSONArray("entries")
                    val entries = if (ej == null) emptyList() else (0 until ej.length()).map { n ->
                        val e = ej.getJSONObject(n)
                        Entry(
                            subject = e.optString("subject"),
                            teacher = e.optString("teacher"),
                            room = e.optString("room"),
                            cancelled = e.optBoolean("cancelled"),
                            note = if (e.has("note")) e.optString("note") else null,
                            sg = if (e.has("sg")) e.optInt("sg") else null,
                        )
                    }
                    Lesson(
                        num = p.optString("num"),
                        start = p.optString("start", "00:00"),
                        end = p.optString("end", "23:59"),
                        entries = entries,
                        timeShown = if (p.has("timeShown")) p.optString("timeShown") else null,
                    )
                }
                Day(
                    date = d.optString("date"),
                    label = d.optString("label"),
                    weekday = d.optString("weekday"),
                    pairs = pairs,
                    empty = d.optBoolean("empty") || pairs.isEmpty(),
                )
            }
            return Schedule(
                updated = o.optString("updated"),
                fetchedAt = o.optLong("fetchedAt"),
                days = days,
            )
        }
    }
}

fun toMin(s: String): Int {
    val p = s.split(":")
    return (p.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (p.getOrNull(1)?.toIntOrNull() ?: 0)
}
