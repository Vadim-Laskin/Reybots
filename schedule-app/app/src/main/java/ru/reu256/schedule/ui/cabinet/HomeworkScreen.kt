package ru.reu256.schedule.ui.cabinet

import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.outlined.AttachFile
import androidx.compose.material.icons.outlined.Upload
import android.content.ContentResolver
import android.graphics.Bitmap
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import ru.reu256.schedule.data.AuthApi
import ru.reu256.schedule.data.CabinetApi
import ru.reu256.schedule.data.CabinetException
import ru.reu256.schedule.data.Schedule
import ru.reu256.schedule.data.objects
import ru.reu256.schedule.ui.LocalPalette

private const val MAX_FILES = 8
private const val CHUNK = 2_400_000 // байт файла в одном запросе (после base64 ~3,2 МБ, лимит функции 6 МБ)

private class HwFile(val kind: String, val name: String, val fileId: String)
private class Pending(val uri: Uri, val name: String, val kind: String, val size: Long)

@Composable
fun HomeworkScreen(schedule: Schedule?, onBack: () -> Unit) {
    var adding by remember { mutableStateOf(false) }
    var editItem by remember { mutableStateOf<JSONObject?>(null) }
    BackHandler(enabled = adding) { adding = false; editItem = null }
    if (adding) {
        HwForm(schedule, editItem) { adding = false; editItem = null }
    } else {
        HwList(onBack, onAdd = { editItem = null; adding = true }, onEdit = { editItem = it; adding = true })
    }
}

@Composable
private fun HwList(onBack: () -> Unit, onAdd: () -> Unit, onEdit: (JSONObject) -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val scope = rememberCoroutineScope()
    val r = rememberRemote("hw_list", "hw_list")
    var tab by remember { mutableIntStateOf(0) }
    var msg by remember { mutableStateOf<String?>(null) }
    val all = r.data?.optJSONArray("items").objects()
    val shown = all.filter { (tab == 0) == !it.optBoolean("posted") }

    ScreenFrame("Домашка", "Что задали. Новую домашку бот отправит в группу перед парой", onBack) {
        StatusLine(r)
        ChipRow(listOf("Ждут отправки", "Отправлено"), tab) { tab = it }
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Pill("＋ Добавить домашку", pal.accent, filled = true) { onAdd() }
                    msg?.let { Text(it, color = pal.red, fontSize = 12.sp) }
                }
            }
            if (shown.isEmpty() && r.data != null) {
                item { Text("Пока ничего нет", color = pal.muted, fontSize = 14.sp) }
            }
            items(shown, key = { it.optString("id") }) { h ->
                val files = h.optJSONArray("files").objects()
                CabCard {
                    val sg = h.optInt("sg")
                    Text(
                        h.optString("subject") + if (sg > 0) " · $sg подгруппа" else "",
                        color = pal.text, fontSize = 16.sp, fontWeight = FontWeight.Bold,
                    )
                    val t = h.optString("text")
                    if (t.isNotBlank()) Text(t, color = pal.text, fontSize = 14.sp)
                    files.forEach { f ->
                        val fid = f.optString("file_id")
                        if (f.optString("kind") == "photo" && fid.isNotBlank()) HwPhoto(fid)
                        else Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Outlined.AttachFile, null, tint = pal.muted, modifier = Modifier.size(14.dp))
                            Text(f.optString("name").ifBlank { f.optString("kind") }, color = pal.muted, fontSize = 12.sp)
                        }
                    }
                    val status = when {
                        h.optBoolean("posted") -> "Отправлено в группу" + h.optString("date").takeIf { it.isNotBlank() }?.let { " ($it)" }.orEmpty()
                        h.optString("expected").isNotBlank() -> "Уйдёт в группу перед парой ${h.optString("expected")}"
                        else -> "Ждёт ближайшую пару"
                    }
                    Text(status, color = pal.accent, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    val sender = h.optString("sender")
                    Text(
                        fmtDate(h.optLong("ts")) + if (sender.isNotBlank()) " · $sender" else "",
                        color = pal.muted, fontSize = 11.sp,
                    )
                    if (h.optBoolean("mine") && !h.optBoolean("posted")) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Pill("Изменить", pal.accent) { onEdit(h) }
                            Pill("Удалить", pal.red) {
                                scope.launch {
                                    try {
                                        api.call("hw_del") { put("id", h.optString("id")) }
                                        r.reloadNow()
                                    } catch (e: CabinetException) {
                                        msg = if (e.offline) "Нет связи" else e.message
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HwPhoto(fileId: String) {
    val api = LocalCabinet.current
    val bmp by produceState<Bitmap?>(null, fileId) {
        value = api.imageCall("hw_$fileId", "hw_img") { put("file_id", fileId) }
    }
    val b = bmp
    if (b != null) {
        Image(
            b.asImageBitmap(), null,
            Modifier.fillMaxWidth().heightIn(max = 260.dp).clip(RoundedCornerShape(12.dp)),
            contentScale = ContentScale.Fit,
        )
    }
}

private fun describe(cr: ContentResolver, uri: Uri): Pending {
    var name = "file"
    var size = 0L
    cr.query(uri, null, null, null, null)?.use { c ->
        if (c.moveToFirst()) {
            val n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (n >= 0) name = c.getString(n) ?: name
            val s = c.getColumnIndex(OpenableColumns.SIZE)
            if (s >= 0 && !c.isNull(s)) size = c.getLong(s)
        }
    }
    val mime = cr.getType(uri).orEmpty()
    val kind = when {
        mime.startsWith("image/") -> "photo"
        mime.startsWith("video/") -> "video"
        else -> "document"
    }
    return Pending(uri, name, kind, size)
}

/** Файл уходит на сервер кусками (лимит размера запроса), сервер отправляет его боту и возвращает file_id. */
private suspend fun uploadHw(api: CabinetApi, cr: ContentResolver, f: Pending): HwFile {
    val bytes = withContext(Dispatchers.IO) { cr.openInputStream(f.uri)?.use { it.readBytes() } }
        ?: throw CabinetException("Не удалось открыть «${f.name}»")
    if (bytes.isEmpty()) throw CabinetException("Файл «${f.name}» пустой")
    if (bytes.size > 14_000_000) throw CabinetException("Файл «${f.name}» больше 14 МБ")
    val n = ((bytes.size + CHUNK - 1) / CHUNK).coerceAtLeast(1)
    val chunk = (bytes.size + n - 1) / n
    val uid = AuthApi.randomHex(8)
    var last: JSONObject? = null
    for (i in 0 until n) {
        val part = bytes.copyOfRange(i * chunk, minOf(bytes.size, (i + 1) * chunk))
        last = api.call("hw_file") {
            put("uid", uid); put("i", i); put("n", n)
            put("kind", f.kind); put("name", f.name)
            put("data", Base64.encodeToString(part, Base64.NO_WRAP))
        }
    }
    val j = last ?: throw CabinetException("Не удалось загрузить файл")
    val fid = j.optString("file_id")
    if (fid.isBlank()) throw CabinetException("Сервер не принял файл «${f.name}»")
    return HwFile(j.optString("kind", f.kind), j.optString("name", f.name), fid)
}

@Composable
private fun HwForm(schedule: Schedule?, edit: JSONObject?, onClose: () -> Unit) {
    val pal = LocalPalette.current
    val api = LocalCabinet.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    val entries = remember(schedule) { schedule?.days.orEmpty().flatMap { it.pairs }.flatMap { it.entries } }
    val subjects = remember(entries) { entries.map { it.subject.trim() }.filter { it.isNotBlank() }.distinct().sorted() }
    val sgSubjects = remember(entries) { entries.filter { it.sg != null }.map { it.subject.trim() }.toSet() }

    var subject by remember { mutableStateOf(edit?.optString("subject").orEmpty()) }
    var sg by remember { mutableIntStateOf(edit?.optInt("sg") ?: 0) }
    var text by remember { mutableStateOf(edit?.optString("text").orEmpty()) }
    val kept = remember {
        mutableStateListOf<HwFile>().apply {
            edit?.optJSONArray("files").objects().forEach { add(HwFile(it.optString("kind"), it.optString("name"), it.optString("file_id"))) }
        }
    }
    val pending = remember { mutableStateListOf<Pending>() }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        uris.forEach { if (kept.size + pending.size < MAX_FILES) pending.add(describe(ctx.contentResolver, it)) }
    }

    fun save() {
        if (subject.isBlank()) { err = "Выбери предмет"; return }
        if (subject in sgSubjects && sg == 0) { err = "Выбери подгруппу"; return }
        if (text.isBlank() && kept.isEmpty() && pending.isEmpty()) { err = "Добавь текст, фото, видео или файл"; return }
        busy = true
        err = null
        scope.launch {
            try {
                val uploaded = pending.toList().map { uploadHw(api, ctx.contentResolver, it) }
                val files = kept.toList() + uploaded
                val arr = JSONArray()
                files.forEach { arr.put(JSONObject().put("file_id", it.fileId).put("kind", it.kind).put("name", it.name)) }
                api.call(if (edit == null) "hw_add" else "hw_edit") {
                    if (edit != null) put("id", edit.optString("id"))
                    put("subject", subject); put("sg", if (subject in sgSubjects) sg else 0)
                    put("text", text.trim()); put("files", arr); put("nfiles", files.size)
                }
                onClose()
            } catch (e: CancellationException) {
                throw e
            } catch (e: CabinetException) {
                err = if (e.offline) "Нет связи: домашку можно отправить только с интернетом" else e.message
            } catch (e: Exception) {
                err = "Не удалось прочитать файл"
            } finally {
                busy = false
            }
        }
    }

    ScreenFrame(if (edit == null) "Новая домашка" else "Изменить домашку", null, onClose) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            CabCard {
                Text("Предмет", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                if (subjects.isEmpty()) {
                    Text(
                        "Список предметов берётся из расписания, а оно ещё не загружено. Открой вкладку «Расписание» с интернетом.",
                        color = pal.muted, fontSize = 13.sp,
                    )
                }
                subjects.forEach { s ->
                    val on = s == subject
                    Text(
                        s,
                        color = if (on) pal.accent else pal.text,
                        fontWeight = if (on) FontWeight.Bold else FontWeight.Normal, fontSize = 14.sp,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (on) pal.accent.copy(alpha = .14f) else pal.line.copy(alpha = .35f))
                            .clickable { subject = s }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                    )
                }
            }
            if (subject in sgSubjects) {
                CabCard {
                    Text("Подгруппа", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Pill("1 подгруппа", pal.accent, filled = sg == 1) { sg = 1 }
                        Pill("2 подгруппа", pal.accent, filled = sg == 2) { sg = 2 }
                    }
                }
            }
            CabCard {
                Text("Что задали", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                CabTextField(text, { text = it }, "Текст задания", minLines = 4, maxLen = 900)
                Text("${text.length}/900", color = pal.muted, fontSize = 12.sp)
            }
            CabCard {
                Text("Файлы (до $MAX_FILES, каждый до 14 МБ)", color = pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                kept.toList().forEach { f ->
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Outlined.AttachFile, null, tint = pal.muted, modifier = Modifier.size(16.dp))
                            Text(f.name.ifBlank { f.kind }, color = pal.text, fontSize = 13.sp)
                        }
                        Pill("Убрать", pal.red) { kept.remove(f) }
                    }
                }
                pending.toList().forEach { f ->
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Outlined.Upload, null, tint = pal.accent, modifier = Modifier.size(16.dp))
                            Text(f.name + if (f.size > 0) " · ${fmtSize(f.size)}" else "", color = pal.text, fontSize = 13.sp)
                        }
                        Pill("Убрать", pal.red) { pending.remove(f) }
                    }
                }
                if (kept.size + pending.size < MAX_FILES) Pill("＋ Прикрепить файл", pal.accent) { picker.launch("*/*") }
            }
            err?.let { Text(it, color = pal.red, fontSize = 13.sp) }
            Pill(if (busy) "Сохраняю…" else "Сохранить", pal.accent, enabled = !busy, filled = true) { save() }
        }
    }
}
