package com.glassmusic.app.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateListOf
import com.glassmusic.app.data.MockData
import com.glassmusic.app.data.Track

/** Состояние плеера. Пока заглушка: реальное воспроизведение добавим вместе с сервером. */
class PlayerState {
    var current by mutableStateOf<Track?>(null)
        private set
    var isPlaying by mutableStateOf(false)
        private set

    val liked = mutableStateListOf<Int>()

    fun play(track: Track) {
        current = track
        isPlaying = true
    }

    fun toggle() {
        if (current != null) isPlaying = !isPlaying
    }

    fun next() {
        val list = MockData.tracks
        val i = list.indexOfFirst { it.id == current?.id }
        play(list[(i + 1).mod(list.size)])
    }

    fun toggleLike(track: Track) {
        if (!liked.remove(track.id)) liked.add(track.id)
    }
}
