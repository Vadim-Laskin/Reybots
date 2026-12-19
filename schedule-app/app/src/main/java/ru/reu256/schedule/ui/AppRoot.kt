package ru.reu256.schedule.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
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
 * После входа: вкладки «Расписание» и «Настройки». Новые разделы добавляются сюда во вкладки.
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
        bottomBar = {
            NavigationBar(containerColor = pal.card) {
                val colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = pal.accent,
                    selectedTextColor = pal.accent,
                    unselectedIconColor = pal.muted,
                    unselectedTextColor = pal.muted,
                    indicatorColor = pal.accent.copy(alpha = .16f),
                )
                NavigationBarItem(
                    selected = tab == 0, onClick = { tab = 0 }, colors = colors,
                    icon = { Text("📅", fontSize = 20.sp) }, label = { Text("Расписание") },
                )
                NavigationBarItem(
                    selected = tab == 1, onClick = { tab = 1 }, colors = colors,
                    icon = { Text("👤", fontSize = 20.sp) }, label = { Text("Кабинет") },
                )
                NavigationBarItem(
                    selected = tab == 2, onClick = { tab = 2 }, colors = colors,
                    icon = { Text("⚙️", fontSize = 20.sp) }, label = { Text("Настройки") },
                )
            }
        },
    ) { inner ->
        val m = Modifier.padding(inner)
        when (tab) {
            0 -> ScheduleScreen(state, prefs.subgroup, m)
            1 -> CompositionLocalProvider(LocalCabinet provides cabinet) { CabinetTab(prefs, state.schedule, m) }
            else -> SettingsScreen(prefs, session.userName, onLogout, m)
        }
    }
}
