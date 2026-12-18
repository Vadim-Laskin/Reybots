package ru.reu256.schedule.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import ru.reu256.schedule.data.Schedule
import ru.reu256.schedule.data.ScheduleRepo
import ru.reu256.schedule.data.UnauthorizedException

/**
 * Что сейчас на экране. При запуске сразу показываем сохранённое расписание (оно работает без сети),
 * а свежее подгружаем в фоне. Если сети нет, остаётся сохранённое, а сверху видна пометка.
 * Если сервер не принял сессию, вызывается [onUnauthorized] и приложение возвращает на экран входа.
 */
class ScheduleState(
    private val repo: ScheduleRepo,
    private val scope: CoroutineScope,
    private val onUnauthorized: () -> Unit,
) {
    var schedule by mutableStateOf<Schedule?>(repo.loadCached())
        private set
    var loading by mutableStateOf(false)
        private set
    var offline by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)
        private set

    fun refresh() {
        if (loading) return
        loading = true
        scope.launch {
            repo.refresh()
                .onSuccess {
                    schedule = it
                    offline = false
                    error = null
                }
                .onFailure {
                    if (it is UnauthorizedException) {
                        onUnauthorized()
                    } else {
                        offline = true
                        error = it.message
                    }
                }
            loading = false
        }
    }
}
