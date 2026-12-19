package ru.reu256.schedule.ui.cabinet

import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.material.icons.outlined.MusicNote
import android.content.ContentResolver
import android.media.MediaPlayer
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import ru.reu256.schedule.data.CabinetException
import ru.reu256.schedule.data.objects
import ru.reu256.schedule.ui.LocalPalette
import java.io.File

private const val MAX_SOUND = 4 * 1024 * 1024
private const val STICKER = "/.netlify/functions/sticker-img?f="

/** Проигрыватель одного звука: новый звук останавливает предыдущий. */
private class SoundPlayer {
    private var mp: MediaPlayer? = null
    fun play(file: File) {
        stop()
        val p = MediaPlayer()
        try {
            p.setDataSource(file.path)
            p.setOnCompletionListener { it.release(); if (mp === it) mp = null }
            p.prepare()
            p.start()
            mp = p
        } catch (e: Exception) {
            p.release()
            throw CabinetException("Не удалось проиграть звук")
        }
    }
    fun stop() {
        mp?.release()
        mp = null
    }
}

@Composable
fun SoundsScreen(onBack: () -> Unit) {
    var adding by remember { mutableStateOf(false) }
    BackHandler(enabled = adding) { adding = false }
    if (adding) SoundAdd { adding = false } else SoundList(onBack) { adding = true }
}

@Composable
private fun SoundList(onBack: () -> Unit, onAdd: () -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val r = rememberRemote("sounds", "list")
    val player = remember { SoundPlayer() }
    DisposableEffect(Unit) { onDispose { player.stop() } }
    var msg by remember { mutableStateOf<String?>(null) }
    var busyId by remember { mutableStateOf<String?>(null) }
    val list = r.data?.optJSONArray("items").objects()

    fun play(id: String) {
        busyId = id
        msg = null
        scope.launch {
            try {
                val j = api.call("audio") { put("id", id) }
                val bytes = Base64.decode(j.optString("data"), Base64.DEFAULT)
                val f = File(ctx.cacheDir, "snd_${id.replace(Regex("[^A-Za-z0-9_-]"), "_")}.bin")
                withContext(Dispatchers.IO) { f.writeBytes(bytes) }
                player.play(f)
            } catch (e: CancellationException) {
                throw e
            } catch (e: CabinetException) {
                msg = if (e.offline) "Нет связи: звук можно проиграть только с интернетом" else e.message
            } finally {
                busyId = null
            }
        }
    }

    ScreenFrame("Мои звуки", "Нажми на стикер, чтобы услышать звук", onBack) {
        StatusLine(r)
        Row(Modifier.padding(horizontal = 16.dp).padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Pill("＋ Добавить звук", pal.accent, filled = true) { onAdd() }
            msg?.let { Text(it, color = pal.red, fontSize = 12.sp) }
        }
        if (list.isEmpty() && r.data != null) {
            Text("Звуков пока нет", color = pal.muted, fontSize = 14.sp, modifier = Modifier.padding(horizontal = 16.dp))
        }
        LazyVerticalGrid(
            GridCells.Fixed(3),
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(list, key = { it.optString("id") }) { s ->
                val id = s.optString("id")
                Column(
                    Modifier
                        .clip(RoundedCornerShape(18.dp))
                        .background(pal.card)
                        .clickable(enabled = busyId == null) { play(id) }
                        .padding(8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Box(Modifier.fillMaxWidth().aspectRatio(1f), contentAlignment = Alignment.Center) {
                        val thumb = s.optString("thumb")
                        if (thumb.isNotBlank()) RemoteImage(STICKER + thumb, Modifier.fillMaxWidth(), ContentScale.Fit)
                        else Icon(Icons.Outlined.MusicNote, null, tint = pal.accent, modifier = Modifier.size(36.dp))
                        if (busyId == id) Text("…", color = pal.accent, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                    }
                    Text(s.optString("ownerName"), color = pal.muted, fontSize = 11.sp, maxLines = 1)
                    if (s.optBoolean("mine")) {
                        Text(
                            "Удалить", color = pal.red, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clickable {
                                scope.launch {
                                    try {
                                        api.call("delete") { put("id", id) }
                                        r.reloadNow()
                                    } catch (e: CabinetException) {
                                        msg = if (e.offline) "Нет связи" else e.message
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }
    }
}

private fun fileInfo(cr: ContentResolver, uri: Uri): Pair<String, Long> {
    var name = "sound.mp3"
    var size = 0L
    cr.query(uri, null, null, null, null)?.use { c ->
        if (c.moveToFirst()) {
            val n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (n >= 0) name = c.getString(n) ?: name
            val s = c.getColumnIndex(OpenableColumns.SIZE)
            if (s >= 0 && !c.isNull(s)) size = c.getLong(s)
        }
    }
    return name to size
}

/** Добавление звука: набор стикеров → стикер → аудиофайл (до 4 МБ). */
@Composable
private fun SoundAdd(onClose: () -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var pack by remember { mutableStateOf("") }
    var stickers by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    var chosen by remember { mutableStateOf<JSONObject?>(null) }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var note by remember { mutableStateOf<String?>(null) }

    fun find() {
        busy = true; err = null; note = null
        scope.launch {
            try {
                val j = api.call("pack") { put("name", pack.trim()) }
                stickers = j.optJSONArray("stickers").objects()
                chosen = null
                if (stickers.isEmpty()) err = "В наборе нет стикеров"
            } catch (e: CabinetException) {
                err = if (e.offline) "Нет связи" else e.message
            } finally {
                busy = false
            }
        }
    }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val st = chosen
        if (uri == null || st == null) return@rememberLauncherForActivityResult
        busy = true; err = null; note = null
        scope.launch {
            try {
                val (name, size) = fileInfo(ctx.contentResolver, uri)
                if (size > MAX_SOUND) throw CabinetException("Файл больше 4 МБ")
                val bytes = withContext(Dispatchers.IO) { ctx.contentResolver.openInputStream(uri)?.use { it.readBytes() } }
                    ?: throw CabinetException("Не удалось открыть файл")
                if (bytes.isEmpty() || bytes.size > MAX_SOUND) throw CabinetException("Файл пустой или больше 4 МБ")
                val mime = ctx.contentResolver.getType(uri) ?: "audio/mpeg"
                api.call("upload") {
                    put("id", st.optString("uid"))
                    put("audio", Base64.encodeToString(bytes, Base64.NO_WRAP))
                    put("filename", name); put("mime", mime)
                    put("emoji", st.optString("emoji")); put("set", st.optString("set")); put("thumb", st.optString("thumb"))
                }
                onClose()
            } catch (e: CancellationException) {
                throw e
            } catch (e: CabinetException) {
                err = if (e.offline) "Нет связи: звук можно загрузить только с интернетом" else e.message
            } catch (e: Exception) {
                err = "Не удалось прочитать файл"
            } finally {
                busy = false
            }
        }
    }

    ScreenFrame("Новый звук", "Выбери стикер и аудиофайл к нему", onClose) {
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                CabCard {
                    Text("1. Набор стикеров", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    CabTextField(pack, { pack = it }, "Ссылка t.me/addstickers/… или название набора")
                    Pill(if (busy) "Ищу…" else "Найти набор", pal.accent, enabled = !busy && pack.isNotBlank(), filled = true) { find() }
                }
            }
            if (stickers.isNotEmpty()) {
                item {
                    CabCard {
                        Text("2. Стикер", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        stickers.chunked(5).forEach { row ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                row.forEach { s ->
                                    val on = chosen?.optString("uid") == s.optString("uid")
                                    Box(
                                        Modifier
                                            .weight(1f)
                                            .aspectRatio(1f)
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(if (on) pal.accent.copy(alpha = .25f) else pal.line.copy(alpha = .3f))
                                            .clickable { chosen = s }
                                            .padding(4.dp),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        RemoteImage(STICKER + s.optString("thumb"), Modifier.fillMaxWidth(), ContentScale.Fit)
                                    }
                                }
                                repeat(5 - row.size) { Box(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
            }
            if (chosen != null) {
                item {
                    CabCard {
                        Text("3. Аудиофайл", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text("mp3, ogg, m4a и другие, до 4 МБ", color = pal.muted, fontSize = 12.sp)
                        Pill(if (busy) "Загружаю…" else "Выбрать файл и добавить", pal.accent, enabled = !busy, filled = true) {
                            picker.launch("audio/*")
                        }
                    }
                }
            }
            item {
                Column {
                    err?.let { Text(it, color = pal.red, fontSize = 13.sp) }
                    note?.let { Text(it, color = pal.muted, fontSize = 13.sp) }
                }
            }
        }
    }
}
