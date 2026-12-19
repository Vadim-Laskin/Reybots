package ru.reu256.schedule.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.outlined.CalendarMonth
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import ru.reu256.schedule.data.AuthApi
import ru.reu256.schedule.data.SessionStore

/**
 * Вход только через Telegram-бота: приложение создаёт запрос, открывает бота по ссылке
 * t.me/<бот>?start=app_<код> и ждёт, пока человек нажмёт «Подтвердить вход в приложение».
 */
@Composable
fun LoginScreen(session: SessionStore, onLoggedIn: () -> Unit) {
    val pal = LocalPalette.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    // приложение закрыли, пока шло ожидание: продолжаем с того же запроса
    var waiting by remember { mutableStateOf(session.hasValidPending()) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("Жду подтверждения в Telegram…") }
    var error by remember { mutableStateOf<String?>(null) }

    fun openTelegram(link: String) {
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            error = "Не нашёл Telegram на телефоне. Установи его и попробуй ещё раз."
        }
    }

    fun stopWaiting(message: String?) {
        session.clearPending()
        waiting = false
        error = message
    }

    fun startLogin() {
        if (!AuthApi.isConfigured) {
            error = "Не задан адрес сайта (reyBaseUrl в gradle.properties)"
            return
        }
        error = null
        busy = true
        scope.launch {
            try {
                val secret = AuthApi.randomHex(32)
                val init = withContext(Dispatchers.IO) { AuthApi.init(AuthApi.sha256Hex(secret)) }
                session.savePending(init.code, secret, System.currentTimeMillis() + init.ttl * 1000L, init.link)
                status = "Жду подтверждения в Telegram…"
                waiting = true
                openTelegram(init.link)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = "Нет связи с сервером. Проверь интернет.\n(${e.message ?: e.javaClass.simpleName})"
            } finally {
                busy = false
            }
        }
    }

    // пока вход ждёт подтверждения, раз в 2 секунды спрашиваем сервер
    LaunchedEffect(waiting) {
        if (!waiting) return@LaunchedEffect
        while (isActive) {
            val code = session.pendingCode
            val secret = session.pendingSecret
            if (code == null || secret == null || System.currentTimeMillis() > session.pendingExp) {
                stopWaiting("Время ожидания вышло. Нажми кнопку ещё раз.")
                return@LaunchedEffect
            }
            try {
                when (val r = withContext(Dispatchers.IO) { AuthApi.poll(code, secret) }) {
                    is AuthApi.Poll.Ok -> {
                        session.saveToken(r.token, r.name)
                        session.clearPending()
                        onLoggedIn()
                        return@LaunchedEffect
                    }
                    is AuthApi.Poll.Denied -> {
                        stopWaiting(
                            if (r.reason == "not_member") "Бот не нашёл тебя в группе, вход закрыт."
                            else "Вход отменён в боте.",
                        )
                        return@LaunchedEffect
                    }
                    AuthApi.Poll.Expired -> {
                        stopWaiting("Время ожидания вышло. Нажми кнопку ещё раз.")
                        return@LaunchedEffect
                    }
                    AuthApi.Poll.Opened -> status = "Бот открыт. Нажми там «Подтвердить вход в приложение»"
                    AuthApi.Poll.Pending -> status = "Жду подтверждения в Telegram…"
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                status = "Нет связи, пробую ещё раз…"
            }
            delay(2000)
        }
    }

    Box(Modifier.fillMaxSize().background(pal.bg).systemBarsPadding().padding(24.dp)) {
        Column(
            Modifier.align(Alignment.Center).fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Icon(Icons.Outlined.CalendarMonth, null, tint = pal.accent, modifier = Modifier.size(56.dp))
            Text("Расписание РЭУ", color = pal.text, fontSize = 28.sp, fontWeight = FontWeight.ExtraBold)
            Text(
                "Чтобы открыть расписание, войди через Telegram-бота. Бот проверит, что ты в группе, и пришлёт кнопку подтверждения.",
                color = pal.muted, fontSize = 15.sp, textAlign = TextAlign.Center,
            )

            if (waiting) {
                CircularProgressIndicator(color = pal.accent, modifier = Modifier.padding(top = 8.dp))
                Text(status, color = pal.text, fontSize = 15.sp, textAlign = TextAlign.Center)
                ActionButton("Открыть бота ещё раз", filled = false) {
                    session.pendingLink?.let { openTelegram(it) }
                }
                ActionButton("Отмена", filled = false) { stopWaiting(null) }
            } else {
                ActionButton(if (busy) "Подключаюсь…" else "Авторизироваться через бота", filled = true, enabled = !busy) {
                    startLogin()
                }
            }

            if (error != null) {
                Text(error!!, color = pal.red, fontSize = 14.sp, textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable
private fun ActionButton(text: String, filled: Boolean, enabled: Boolean = true, onClick: () -> Unit) {
    val pal = LocalPalette.current
    Text(
        text,
        color = if (filled) Color.White else pal.accent,
        fontWeight = FontWeight.Bold, fontSize = 15.sp, textAlign = TextAlign.Center,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(if (filled) pal.accent.copy(alpha = if (enabled) 1f else .5f) else pal.accent.copy(alpha = .14f))
            .clickable(enabled = enabled) { onClick() }
            .padding(vertical = 14.dp),
    )
}
