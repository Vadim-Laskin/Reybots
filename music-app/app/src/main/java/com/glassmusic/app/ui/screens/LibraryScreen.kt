package com.glassmusic.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.glassmusic.app.data.MockData
import com.glassmusic.app.data.Playlist
import com.glassmusic.app.ui.PlayerState
import com.glassmusic.app.ui.components.GlassCard
import com.glassmusic.app.ui.components.SectionTitle
import com.glassmusic.app.ui.components.TrackRow

@Composable
fun LibraryScreen(player: PlayerState, bottomPadding: Dp) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val playlists = remember { mutableStateListOf<Playlist>().apply { addAll(MockData.playlists) } }
    var showCreate by remember { mutableStateOf(false) }
    var openedId by rememberSaveable { mutableStateOf<Int?>(null) }

    val opened = playlists.firstOrNull { it.id == openedId }

    LazyColumn(contentPadding = PaddingValues(top = 16.dp, bottom = bottomPadding)) {
        item {
            TabRow(
                selectedTabIndex = tab,
                containerColor = Color.Transparent,
                modifier = Modifier.padding(horizontal = 16.dp),
            ) {
                Tab(selected = tab == 0, onClick = { tab = 0; openedId = null }, text = { Text("Лайки") })
                Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Плейлисты") })
            }
        }

        if (tab == 0) {
            val likedTracks = MockData.tracks.filter { it.id in player.liked }
            if (likedTracks.isEmpty()) {
                item {
                    Text(
                        "Пока пусто. Нажми на сердечко у трека.",
                        modifier = Modifier.padding(20.dp),
                    )
                }
            }
            items(likedTracks) { t ->
                TrackRow(t, true, { player.play(t) }, { player.toggleLike(t) })
            }
        } else if (opened != null) {
            item {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        opened.name,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { openedId = null }) { Text("Назад") }
                }
            }
            items(MockData.tracks.filter { it.id in opened.trackIds }) { t ->
                TrackRow(t, t.id in player.liked, { player.play(t) }, { player.toggleLike(t) })
            }
        } else {
            item {
                GlassCard(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clickable { showCreate = true }
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Icon(Icons.Rounded.Add, null)
                        Text("Создать плейлист", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            items(playlists) { p ->
                GlassCard(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clickable { openedId = p.id }
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Icon(Icons.Rounded.Menu, null)
                        Column {
                            Text(p.name, fontWeight = FontWeight.SemiBold)
                            Text(
                                "${p.trackIds.size} треков",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                            )
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        var name by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showCreate = false },
            title = { Text("Новый плейлист") },
            text = {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    singleLine = true,
                    placeholder = { Text("Название") },
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (name.isNotBlank()) {
                        val id = (playlists.maxOfOrNull { it.id } ?: 0) + 1
                        playlists.add(Playlist(id, name.trim(), emptyList()))
                    }
                    showCreate = false
                }) { Text("Создать") }
            },
            dismissButton = { TextButton(onClick = { showCreate = false }) { Text("Отмена") } },
        )
    }
}
