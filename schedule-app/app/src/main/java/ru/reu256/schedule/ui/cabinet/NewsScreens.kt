package ru.reu256.schedule.ui.cabinet

import android.graphics.Typeface
import android.text.Html
import android.text.Spanned
import android.text.style.RelativeSizeSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.text.style.UnderlineSpan
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ru.reu256.schedule.data.Prefs
import ru.reu256.schedule.data.objects
import ru.reu256.schedule.ui.LocalPalette

private const val NEWS_IMG = "/.netlify/functions/news-img?id="

@Composable
fun NewsScreen(prefs: Prefs, onBack: () -> Unit) {
    var openId by remember { mutableStateOf<String?>(null) }
    BackHandler(enabled = openId != null) { openId = null }
    val id = openId
    if (id != null) NewsDetail(id) { openId = null } else NewsList(prefs, onBack) { openId = it }
}

@Composable
private fun NewsList(prefs: Prefs, onBack: () -> Unit, open: (String) -> Unit) {
    val pal = LocalPalette.current
    val r = rememberRemote("news_list", "news_list")
    val list = r.data?.optJSONArray("items").objects()
    // всё, что есть в списке, считаем увиденным
    LaunchedEffect(r.data) {
        val newest = list.maxOfOrNull { maxOf(it.optLong("ts"), it.optLong("upd")) } ?: 0L
        if (newest > 0) prefs.markNewsSeen(newest)
    }
    ScreenFrame("Новости", "Что нового в боте и группе", onBack) {
        StatusLine(r)
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (list.isEmpty() && r.data != null) {
                item { Text("Новостей пока нет", color = pal.muted, fontSize = 15.sp) }
            }
            items(list, key = { it.optString("id") }) { n ->
                CabCard(onClick = { open(n.optString("id")) }) {
                    val cover = n.optString("cover")
                    if (cover.isNotBlank()) {
                        RemoteImage(
                            NEWS_IMG + cover,
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)),
                        )
                    }
                    Text(n.optString("title"), color = pal.text, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    val s = n.optString("summary")
                    if (s.isNotBlank()) Text(s, color = pal.muted, fontSize = 13.sp, maxLines = 3)
                    Text(fmtDate(n.optLong("ts")), color = pal.muted, fontSize = 11.sp)
                }
            }
        }
    }
}

private sealed class Block {
    class Txt(val text: AnnotatedString) : Block()
    class Img(val id: String) : Block()
}

private fun toAnnotated(sp: Spanned): AnnotatedString = buildAnnotatedString {
    append(sp.toString().trimEnd())
    val max = length
    for (span in sp.getSpans(0, sp.length, Any::class.java)) {
        val s = sp.getSpanStart(span)
        val e = minOf(sp.getSpanEnd(span), max)
        if (s < 0 || s >= e) continue
        when (span) {
            is StyleSpan -> addStyle(
                SpanStyle(
                    fontWeight = if ((span.style and Typeface.BOLD) != 0) FontWeight.Bold else null,
                    fontStyle = if ((span.style and Typeface.ITALIC) != 0) FontStyle.Italic else null,
                ), s, e,
            )
            is UnderlineSpan -> addStyle(SpanStyle(textDecoration = TextDecoration.Underline), s, e)
            is StrikethroughSpan -> addStyle(SpanStyle(textDecoration = TextDecoration.LineThrough), s, e)
            is RelativeSizeSpan -> addStyle(SpanStyle(fontSize = (16 * span.sizeChange).sp), s, e)
        }
    }
}

/** Тело новости (безопасный HTML с сервера) режем на текст и картинки. Цвета из разметки не берём: они плохо читаются в тёмной теме. */
private fun parseBlocks(html: String): List<Block> {
    val img = Regex("<img[^>]*?src\\s*=\\s*[\"']([^\"']*)[\"'][^>]*>", RegexOption.IGNORE_CASE)
    val out = ArrayList<Block>()
    var pos = 0
    fun text(part: String) {
        if (part.isBlank()) return
        val sp = Html.fromHtml(part, Html.FROM_HTML_MODE_COMPACT)
        if (sp.toString().isNotBlank()) out += Block.Txt(toAnnotated(sp))
    }
    for (m in img.findAll(html)) {
        text(html.substring(pos, m.range.first))
        Regex("news-img\\?id=([a-f0-9]{16})").find(m.groupValues[1])?.let { out += Block.Img(it.groupValues[1]) }
        pos = m.range.last + 1
    }
    text(html.substring(pos))
    return out
}

@Composable
private fun NewsDetail(id: String, onBack: () -> Unit) {
    val pal = LocalPalette.current
    val r = rememberRemote("news_$id", "news_get") { put("id", id) }
    val d = r.data
    ScreenFrame(d?.optString("title").orEmpty().ifBlank { "Новость" }, d?.let { fmtDate(it.optLong("ts")) }, onBack) {
        StatusLine(r)
        val blocks = remember(d) { d?.let { parseBlocks(it.optString("body")) }.orEmpty() }
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp + LocalNavInset.current),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(blocks.size) { i ->
                when (val b = blocks[i]) {
                    is Block.Txt -> Text(b.text, color = pal.text, fontSize = 16.sp, lineHeight = 23.sp)
                    is Block.Img -> RemoteImage(NEWS_IMG + b.id, Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)))
                }
            }
            item { Spacer(Modifier.height(8.dp)) }
        }
    }
}
