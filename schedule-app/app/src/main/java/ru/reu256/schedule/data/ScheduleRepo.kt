package ru.reu256.schedule.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import ru.reu256.schedule.BuildConfig
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Расписание берётся с сервера (`/.netlify/functions/schedule-data`), последний удачный ответ
 * лежит в файле на телефоне. Без сети приложение показывает именно его.
 */
class ScheduleRepo(context: Context) {
    private val file = File(context.filesDir, "schedule.json")

    /** Сохранённое расписание или null, если приложение ещё ни разу не загружало его. */
    fun loadCached(): Schedule? = runCatching {
        if (!file.exists()) null else Schedule.parse(file.readText())
    }.getOrNull()

    suspend fun refresh(): Result<Schedule> = withContext(Dispatchers.IO) {
        runCatching {
            if (BuildConfig.BASE_URL.isBlank() || BuildConfig.BASE_URL.contains("YOUR-SITE")) {
                error("Не задан адрес сайта (reyBaseUrl в gradle.properties)")
            }
            val conn = URL(BuildConfig.BASE_URL + "/.netlify/functions/schedule-data")
                .openConnection() as HttpURLConnection
            try {
                conn.connectTimeout = 10_000
                conn.readTimeout = 15_000
                conn.setRequestProperty("Accept", "application/json")
                if (conn.responseCode != 200) error("Сервер ответил ${conn.responseCode}")
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val parsed = Schedule.parse(body) // сначала проверяем, потом сохраняем
                if (parsed.days.isEmpty()) error("В расписании нет дней")
                val tmp = File(file.parentFile, "schedule.json.tmp")
                tmp.writeText(body)
                tmp.renameTo(file)
                parsed
            } finally {
                conn.disconnect()
            }
        }
    }
}
