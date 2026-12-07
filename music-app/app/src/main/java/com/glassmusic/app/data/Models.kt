package com.glassmusic.app.data

import androidx.compose.ui.graphics.Color

data class Track(
    val id: Int,
    val title: String,
    val artist: String,
    val genre: String,
    val color: Color,
)

data class Playlist(
    val id: Int,
    val name: String,
    val trackIds: List<Int>,
)

/** Тестовые данные. Позже заменятся ответами нашего сервера. */
object MockData {
    val genres = listOf("Поп", "Рэп", "Рок", "Электроника", "Инди", "Классика", "Джаз", "Фонк")

    val tracks = listOf(
        Track(1, "Ночной город", "Артист 1", "Поп", Color(0xFF7C5CFF)),
        Track(2, "Холодный свет", "Артист 2", "Электроника", Color(0xFF00B7D6)),
        Track(3, "Первый снег", "Артист 3", "Инди", Color(0xFFFF6FA5)),
        Track(4, "Скорость", "Артист 4", "Рэп", Color(0xFFFF8A3D)),
        Track(5, "Эхо", "Артист 5", "Рок", Color(0xFF3DDC97)),
        Track(6, "Полночь", "Артист 6", "Джаз", Color(0xFFE5B83A)),
        Track(7, "Разгон", "Артист 7", "Фонк", Color(0xFFE5484D)),
        Track(8, "Тишина", "Артист 8", "Классика", Color(0xFF5B8DEF)),
    )

    val playlists = listOf(
        Playlist(1, "Для дороги", listOf(1, 4, 7)),
        Playlist(2, "Вечер", listOf(2, 3, 6)),
    )
}
