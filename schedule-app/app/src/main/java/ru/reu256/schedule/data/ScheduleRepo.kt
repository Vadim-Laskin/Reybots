package ru.reu256.schedule.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import ru.reu256.schedule.BuildConfig
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Сервер не принял сессию: она истекла или недействительна, нужно войти заново. */
class UnauthorizedException : Exception("Сессия закончилась, войди заново")

/**
 * Расписание берётся с сервера (`/.netlify/functions/app-schedule`, нужен токен из входа через бота),
 * последний удачный ответ лежит в файле на телефоне. Без сети приложение показывает именно его.
 */
class ScheduleRepo(context: Context, private val session: SessionStore) {
    private val file = File(context.filesDir, "schedule.json")

    /** Сохранённое расписание или null, если приложение ещё ни разу не загружало его. */
    fun loadCached(): Schedule? = runCatching {
        if (!file.exists()) null else Schedule.parse(file.readText())
    }.getOrNull()

    /** При выходе из аккаунта стираем сохранённое расписание. */
    fun clear() {
        file.delete()
    }

    suspend fun refresh(): Result<Schedule> = withContext(Dispatchers.IO) {
        runCatching {
            if (!AuthApi.isConfigured) error("Не задан адрес сайта (reyBaseUrl в gradle.properties)")
            val token = session.token ?: throw UnauthorizedException()
            val conn = URL(BuildConfig.BASE_URL + "/.netlify/functions/app-schedule")
                .openConnection() as HttpURLConnection
            try {
                conn.connectTimeout = 10_000
                conn.readTimeout = 15_000
                conn.setRequestProperty("Accept", "application/json")
                conn.setRequestProperty("Authorization", "Bearer $token")
                val code = conn.responseCode
                if (code == 401) throw UnauthorizedException()
                if (code != 200) error("Сервер ответил $code")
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
