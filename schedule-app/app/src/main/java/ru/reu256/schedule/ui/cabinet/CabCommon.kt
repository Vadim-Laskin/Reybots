package ru.reu256.schedule.ui.cabinet

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import org.json.JSONObject
import ru.reu256.schedule.data.CabinetApi
import ru.reu256.schedule.data.CabinetException
import ru.reu256.schedule.ui.LocalPalette
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

val LocalCabinet = staticCompositionLocalOf<CabinetApi> { error("CabinetApi не передан") }

private val NSK = ZoneId.of("Asia/Novosibirsk")

fun fmtDate(ms: Long): String =
    DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm").format(Instant.ofEpochMilli(ms).atZone(NSK))

fun fmtSize(b: Long): String = when {
    b >= 1024 * 1024 -> "%.1f МБ".format(b / 1024.0 / 1024.0)
    b >= 1024 -> "${b / 1024} КБ"
    else -> "$b Б"
}

/**
 * Данные раздела: сначала показывается сохранённый ответ (работает без интернета), затем подгружается свежий.
 * Если связи нет, остаётся сохранённое и поднимается флаг [offline].
 */
class Remote(
    private val api: CabinetApi,
    private val scope: CoroutineScope,
    private val key: String,
    private val action: String,
    private val build: JSONObject.() -> Unit,
) {
    var data by mutableStateOf(api.cached(key))
        private set
    var loading by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    var offline by mutableStateOf(false)
        private set

    fun reload() {
        if (loading) return
        loading = true
        scope.launch {
            try {
                data = api.cachedCall(key, action, build)
                error = null
                offline = false
            } catch (e: CabinetException) {
                if (e.offline) offline = true else error = e.message
            } finally {
                loading = false
            }
        }
    }

    /** Заменяет данные после изменения (например, после добавления идеи) и запоминает их. */
    fun reloadNow() {
        loading = false
        reload()
    }
}

@Composable
fun rememberRemote(key: String, action: String, build: JSONObject.() -> Unit = {}): Remote {
    val api = LocalCabinet.current
    val scope = rememberCoroutineScope()
    val r = remember(key) { Remote(api, scope, key, action, build) }
    LaunchedEffect(key) { r.reload() }
    return r
}

/** Рамка раздела: кнопка «Назад», заголовок, подзаголовок. */
@Composable
fun ScreenFrame(
    title: String,
    subtitle: String? = null,
    onBack: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    val pal = LocalPalette.current
    Column(Modifier.fillMaxSize().background(pal.bg)) {
        Text(
            "‹ Назад",
            color = pal.accent, fontWeight = FontWeight.Bold, fontSize = 15.sp,
            modifier = Modifier
                .padding(start = 8.dp, top = 12.dp)
                .clip(RoundedCornerShape(12.dp))
                .clickable { onBack() }
                .padding(horizontal = 10.dp, vertical = 6.dp),
        )
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 10.dp)) {
            Text(title, color = pal.text, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
            if (subtitle != null) Text(subtitle, color = pal.muted, fontSize = 13.sp)
        }
        content()
    }
}

@Composable
fun StatusLine(r: Remote) {
    val pal = LocalPalette.current
    val text = when {
        r.loading && r.data == null -> "Загружаю…"
        r.error != null -> r.error
        r.offline -> "Без сети: показано сохранённое"
        else -> null
    } ?: return
    Text(
        text,
        color = if (r.error != null) pal.red else if (r.offline) pal.amber else pal.muted,
        fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp).padding(bottom = 8.dp),
    )
}

@Composable
fun CabCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val pal = LocalPalette.current
    val base = modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(pal.card)
    Column(
        (if (onClick != null) base.clickable { onClick() } else base).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        content = content,
    )
}

@Composable
fun Pill(text: String, tint: Color, enabled: Boolean = true, filled: Boolean = false, onClick: () -> Unit) {
    val pal = LocalPalette.current
    Text(
        text,
        color = if (filled) Color.White else tint.copy(alpha = if (enabled) 1f else .5f),
        fontWeight = FontWeight.Bold, fontSize = 13.sp,
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(if (filled) tint.copy(alpha = if (enabled) 1f else .5f) else tint.copy(alpha = .14f))
            .clickable(enabled = enabled) { onClick() }
            .padding(horizontal = 14.dp, vertical = 8.dp),
    )
}

@Composable
fun ChipRow(items: List<String>, selected: Int, onSelect: (Int) -> Unit) {
    val pal = LocalPalette.current
    LazyRow(
        contentPadding = PaddingValues(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.padding(bottom = 10.dp),
    ) {
        itemsIndexed(items) { i, t ->
            val on = i == selected
            Text(
                t,
                color = if (on) Color.White else pal.muted,
                fontWeight = FontWeight.Bold, fontSize = 13.sp,
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(if (on) pal.accent else pal.card)
                    .clickable { onSelect(i) }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
            )
        }
    }
}

/** Картинка с сайта по пути (кэшируется на диске). Пока грузится, пусто. */
@Composable
fun RemoteImage(path: String, modifier: Modifier = Modifier, contentScale: ContentScale = ContentScale.FillWidth) {
    val api = LocalCabinet.current
    val bmp by produceState<Bitmap?>(null, path) { value = api.imageGet(path) }
    val b = bmp
    if (b != null) {
        Image(b.asImageBitmap(), contentDescription = null, modifier = modifier, contentScale = contentScale)
    }
}

@Composable
fun SmallRow(content: @Composable () -> Unit) {
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) { content() }
}

@Composable
fun CabTextField(
    value: String,
    onChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    minLines: Int = 1,
    maxLen: Int = Int.MAX_VALUE,
    numeric: Boolean = false,
) {
    val pal = LocalPalette.current
    androidx.compose.material3.OutlinedTextField(
        value = value,
        onValueChange = { if (it.length <= maxLen) onChange(it) },
        placeholder = { Text(placeholder, fontSize = 14.sp) },
        minLines = minLines,
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
            keyboardType = if (numeric) androidx.compose.ui.text.input.KeyboardType.Number else androidx.compose.ui.text.input.KeyboardType.Text,
        ),
        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
            focusedTextColor = pal.text, unfocusedTextColor = pal.text,
            focusedBorderColor = pal.accent, unfocusedBorderColor = pal.line,
            cursorColor = pal.accent,
            focusedPlaceholderColor = pal.muted, unfocusedPlaceholderColor = pal.muted,
        ),
    )
}

/** Высота плавающей навигации: нижний отступ для прокручиваемых списков, чтобы контент уходил под стекло, а не обрезался. */
val LocalNavInset = androidx.compose.runtime.compositionLocalOf { androidx.compose.ui.unit.Dp(0f) }
