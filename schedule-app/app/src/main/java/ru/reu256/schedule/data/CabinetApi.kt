package ru.reu256.schedule.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import ru.reu256.schedule.BuildConfig
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Ошибка запроса к кабинету: [relogin] — сессия недействительна, [offline] — нет связи. */
class CabinetException(message: String, val relogin: Boolean = false, val offline: Boolean = false) : Exception(message)

fun JSONArray?.objects(): List<JSONObject> =
    if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

/**
 * Запросы к `/.netlify/functions/cabinet`: то же, что делает страница кабинета в Telegram, только вместо
 * Telegram initData в теле уходит сессия из входа через бота (`session`). Последние удачные ответы хранятся
 * в файлах, чтобы разделы открывались без интернета.
 */
class CabinetApi(context: Context, private val session: SessionStore) {
    /** Вызывается, когда сервер не принял сессию: приложение возвращает на экран входа. */
    var onRelogin: () -> Unit = {}

    private val dir = File(context.filesDir, "cabinet").apply { mkdirs() }
    private val imgDir = File(context.cacheDir, "cab_img").apply { mkdirs() }

    suspend fun call(action: String, build: JSONObject.() -> Unit = {}): JSONObject = withContext(Dispatchers.IO) {
        if (!AuthApi.isConfigured) throw CabinetException("Не задан адрес сайта (reyBaseUrl в gradle.properties)")
        val token = session.token ?: throw CabinetException("Нужно войти заново", relogin = true)
        val body = JSONObject().put("action", action).put("session", token).apply(build)
        val conn = URL(BuildConfig.BASE_URL + "/.netlify/functions/cabinet").openConnection() as HttpURLConnection
        val code: Int
        val text: String
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 10_000
            conn.readTimeout = 60_000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            code = conn.responseCode
            text = (if (code < 400) conn.inputStream else conn.errorStream)
                ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
        } catch (e: IOException) {
            throw CabinetException("Нет связи с сервером", offline = true)
        } finally {
            conn.disconnect()
        }
        val json = runCatching { JSONObject(text) }.getOrNull()
        if (code == 401) {
            onRelogin()
            throw CabinetException("Сессия закончилась, войди заново", relogin = true)
        }
        if (code >= 400) {
            val msg = json?.optString("error").orEmpty()
            throw CabinetException(msg.ifBlank { "Ошибка сервера ($code)" })
        }
        json ?: throw CabinetException("Пустой ответ сервера")
    }

    /* ---------- кэш ответов для офлайна ---------- */

    private fun cacheFile(key: String) = File(dir, key.replace(Regex("[^A-Za-z0-9_-]"), "_") + ".json")

    fun cached(key: String): JSONObject? = runCatching {
        val f = cacheFile(key)
        if (f.exists()) JSONObject(f.readText()) else null
    }.getOrNull()

    /** Запрос, результат которого запоминается под [key]. */
    suspend fun cachedCall(key: String, action: String, build: JSONObject.() -> Unit = {}): JSONObject {
        val j = call(action, build)
        runCatching { cacheFile(key).writeText(j.toString()) }
        return j
    }

    /** Выход из аккаунта: стираем всё сохранённое. */
    fun clearAll() {
        dir.deleteRecursively()
        imgDir.deleteRecursively()
        dir.mkdirs()
        imgDir.mkdirs()
    }

    /* ---------- картинки ---------- */

    private fun imgFile(key: String): File {
        val h = MessageDigest.getInstance("SHA-256").digest(key.toByteArray()).joinToString("") { "%02x".format(it) }
        return File(imgDir, h)
    }

    private fun decode(bytes: ByteArray, maxSide: Int = 1600): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (bounds.outWidth / sample > maxSide || bounds.outHeight / sample > maxSide) sample *= 2
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
    }

    /** Открытая картинка сайта (картинки новостей, стикеры): GET [path], кэш на диске. */
    suspend fun imageGet(path: String): Bitmap? = withContext(Dispatchers.IO) {
        val f = imgFile("GET $path")
        runCatching { if (f.exists()) decode(f.readBytes())?.let { return@withContext it } }
        runCatching {
            val c = URL(BuildConfig.BASE_URL + path).openConnection() as HttpURLConnection
            try {
                c.connectTimeout = 10_000
                c.readTimeout = 30_000
                if (c.responseCode != 200) return@withContext null
                val bytes = c.inputStream.use { it.readBytes() }
                f.writeBytes(bytes)
                decode(bytes)
            } finally {
                c.disconnect()
            }
        }.getOrNull()
    }

    /** Картинка, которую сервер отдаёт по запросу с сессией (`hw_img`: base64 в поле data). */
    suspend fun imageCall(cacheKey: String, action: String, build: JSONObject.() -> Unit): Bitmap? =
        withContext(Dispatchers.IO) {
            val f = imgFile("POST $cacheKey")
            runCatching { if (f.exists()) decode(f.readBytes())?.let { return@withContext it } }
            runCatching {
                val j = call(action, build)
                val bytes = Base64.decode(j.optString("data"), Base64.DEFAULT)
                f.writeBytes(bytes)
                decode(bytes)
            }.getOrNull()
        }
}
