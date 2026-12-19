package ru.reu256.schedule.ui

import ru.reu256.schedule.ui.cabinet.LocalNavInset
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Person
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.sp
import ru.reu256.schedule.data.CabinetApi
import ru.reu256.schedule.data.Prefs
import ru.reu256.schedule.data.ScheduleRepo
import ru.reu256.schedule.data.SessionStore
import ru.reu256.schedule.ui.cabinet.CabinetTab
import ru.reu256.schedule.ui.cabinet.LocalCabinet

/**
 * Пока человек не вошёл через бота, показывается только экран входа.
 * После входа: вкладки «Расписание» и «Кабинет» (настройки внутри кабинета). Новые разделы добавляются сюда во вкладки.
 */
@Composable
fun AppRoot(prefs: Prefs) {
    val context = LocalContext.current.applicationContext
    val session = remember { SessionStore(context) }
    val repo = remember { ScheduleRepo(context, session) }
    val cabinet = remember { CabinetApi(context, session) }
    var loggedIn by remember { mutableStateOf(session.token != null) }

    fun logout() {
        session.clearAll()
        repo.clear()
        cabinet.clearAll()
        loggedIn = false
    }
    // сервер не принял сессию: возвращаем на экран входа (вызов приходит из фонового потока)
    cabinet.onRelogin = { Handler(Looper.getMainLooper()).post { if (loggedIn) logout() } }

    if (!loggedIn) {
        LoginScreen(session) { loggedIn = true }
    } else {
        MainTabs(
            prefs = prefs,
            session = session,
            repo = repo,
            cabinet = cabinet,
            onLogout = { logout() },
        )
    }
}

@Composable
private fun MainTabs(prefs: Prefs, session: SessionStore, repo: ScheduleRepo, cabinet: CabinetApi, onLogout: () -> Unit) {
    val pal = LocalPalette.current
    val scope = rememberCoroutineScope()
    val state = remember { ScheduleState(repo, scope, onLogout) }
    var tab by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) { state.refresh() }

    Scaffold(
        containerColor = pal.bg,
    ) { inner ->
        Box(Modifier.fillMaxSize()) {
            // расписание уходит под стеклянную панель, кабинет получает отступ снизу
            if (tab == 0) {
                ScheduleScreen(state, prefs.subgroup, Modifier.padding(top = inner.calculateTopPadding()))
            } else {
                CompositionLocalProvider(LocalCabinet provides cabinet, LocalNavInset provides 92.dp) {
                    CabinetTab(
                        prefs, state.schedule, session.userName, onLogout,
                        Modifier.padding(top = inner.calculateTopPadding()),
                    )
                }
            }
            GlassNavBar(
                tabs = listOf(
                    GlassTab(Icons.Outlined.CalendarMonth, "Расписание"),
                    GlassTab(Icons.Outlined.Person, "Кабинет"),
                ),
                selected = tab,
                onSelect = { tab = it },
                modifier = Modifier.align(Alignment.BottomCenter),
            )
        }
    }
}
