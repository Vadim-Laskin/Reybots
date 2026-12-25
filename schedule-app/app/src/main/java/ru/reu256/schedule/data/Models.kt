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
    /** пара идёт по подгруппам (в расписании «1 подгруппа ‖ 2 подгруппа») */
    val sub: Boolean = false,
    /** админ отпустил раньше: end уже сдвинут */
    val early: Boolean = false,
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
    /** на сайте «Каникулярное время» */
    val holiday: Boolean = false,
)

/** Правка админа к паре: отмена или «отпустили раньше» (только для блока «Сейчас»). */
data class Over(val cancel: Boolean, val end: String, val sg: Int?)

data class Schedule(
    val updated: String, // «Последнее обновление» на сайте колледжа
    val fetchedAt: Long, // когда сервер забрал расписание
    val days: List<Day>,
    val stale: Boolean = false, // natk.ru недоступен, показана сохранённая копия сервера
    val over: Map<String, Map<String, List<Over>>> = emptyMap(), // дата -> номер пары -> правки
) {
    companion object {
        private fun parseOver(j: org.json.JSONObject?): Map<String, Map<String, List<Over>>> {
            if (j == null) return emptyMap()
            val out = HashMap<String, Map<String, List<Over>>>()
            for (date in j.keys()) {
                val dj = j.optJSONObject(date) ?: continue
                val byNum = HashMap<String, List<Over>>()
                for (num in dj.keys()) {
                    val arr = dj.optJSONArray(num) ?: continue
                    byNum[num] = (0 until arr.length()).mapNotNull { i ->
                        val x = arr.optJSONObject(i) ?: return@mapNotNull null
                        Over(
                            cancel = x.optString("t") == "cancel",
                            end = x.optString("end"),
                            sg = if (x.has("sg") && x.optInt("sg") > 0) x.optInt("sg") else null,
                        )
                    }
                }
                out[date] = byNum
            }
            return out
        }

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
                        sub = p.optBoolean("sub"),
                    )
                }
                Day(
                    date = d.optString("date"),
                    label = d.optString("label"),
                    weekday = d.optString("weekday"),
                    pairs = pairs,
                    empty = d.optBoolean("empty") || pairs.isEmpty(),
                    holiday = d.optBoolean("holiday"),
                )
            }
            return Schedule(
                updated = o.optString("updated"),
                fetchedAt = o.optLong("fetchedAt"),
                days = days,
                stale = o.optBoolean("stale"),
                over = parseOver(o.optJSONObject("over")),
            )
        }
    }
}

fun toMin(s: String): Int {
    val p = s.split(":")
    return (p.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (p.getOrNull(1)?.toIntOrNull() ?: 0)
}
